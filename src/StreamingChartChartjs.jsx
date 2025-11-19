import { useEffect, useRef, useState } from "react";
import {
  Chart,
  LineController,
  LineElement,
  PointElement,
  LinearScale,
  TimeScale,
  Tooltip,
  Legend,
  Filler,
} from "chart.js";
import "chartjs-adapter-luxon";

// Register Chart.js components
Chart.register(
  LineController,
  LineElement,
  PointElement,
  LinearScale,
  TimeScale,
  Tooltip,
  Legend,
  Filler
);

function StreamingChart() {
  const canvasRef = useRef(null);
  const chartRef = useRef(null);
  const dataRef = useRef({
    rows: [],
    index: 0,
  });
  const intervalRef = useRef(null);

  // Latest anomaly for the banner
  const [lastAnomaly, setLastAnomaly] = useState(null);
  // History of anomalies (simple list)
  const [anomalies, setAnomalies] = useState([]);

  // Load CSV once
  useEffect(() => {
    async function loadCsv() {
      try {
        const res = await fetch("/streaming_data_with_anomalies.csv");
        const text = await res.text();

        const lines = text.trim().split(/\r?\n/);

        const rows = lines.slice(1).map((line) => {
          const [
            datetime,
            sensor_A,
            sensor_B,
            Sensor_A_Anomaly,
            Sensor_B_Anomaly,
          ] = line.split(",");

          const toBool = (v) => v && v.trim().toLowerCase() === "true";

          return {
            datetime: datetime.trim(), // "YYYY-MM-DD HH:mm:ss"
            sensor_A: parseFloat(sensor_A),
            sensor_B: parseFloat(sensor_B),
            sensor_A_anomaly: toBool(Sensor_A_Anomaly),
            sensor_B_anomaly: toBool(Sensor_B_Anomaly),
          };
        });

        console.log("First 5 rows:", rows.slice(0, 5));
        dataRef.current.rows = rows;
        dataRef.current.index = 0;
      } catch (err) {
        console.error("Error loading CSV:", err);
      }
    }

    loadCsv();
  }, []);

  // Init chart + streaming behavior
  useEffect(() => {
    if (!canvasRef.current) return;

    const ctx = canvasRef.current.getContext("2d");

    const chart = new Chart(ctx, {
      type: "line",
      data: {
        datasets: [
          // Normal Sensor A line
          {
            label: "Sensor A",
            borderColor: "rgba(75, 192, 192, 1)",
            borderWidth: 2,
            tension: 0.2,
            pointRadius: 0,
            fill: false,
            data: [],
          },
          // Normal Sensor B line
          {
            label: "Sensor B",
            borderColor: "rgba(54, 162, 235, 1)",
            borderWidth: 2,
            tension: 0.2,
            pointRadius: 0,
            fill: false,
            data: [],
          },
          // Sensor A anomalies (red dots)
          {
            label: "Sensor A Anomaly",
            borderColor: "rgba(255, 99, 132, 1)",
            backgroundColor: "rgba(255, 99, 132, 1)",
            showLine: false,
            pointRadius: 5,
            pointHoverRadius: 6,
            data: [],
          },
          // Sensor B anomalies (orange dots)
          {
            label: "Sensor B Anomaly",
            borderColor: "rgba(255, 159, 64, 1)",
            backgroundColor: "rgba(255, 159, 64, 1)",
            showLine: false,
            pointRadius: 5,
            pointHoverRadius: 6,
            data: [],
          },
        ],
      },
      options: {
        responsive: true,
        animation: false,
        interaction: {
          mode: "nearest",
          intersect: false,
        },
        scales: {
          x: {
            type: "time",
            time: {
              parser: "yyyy-LL-dd HH:mm:ss", // luxon format for CSV
              unit: "second",
              displayFormats: {
                second: "HH:mm:ss",
              },
            },
          },
          y: {
            type: "linear",
            beginAtZero: false,
          },
        },
        plugins: {
          legend: {
            display: true,
          },
          tooltip: {
            enabled: true,
          },
        },
      },
    });

    chartRef.current = chart;

    const WINDOW_MS = 30_000; // show last 30s of CSV time
    const REFRESH_MS = 1000;

    intervalRef.current = setInterval(() => {
      const chart = chartRef.current;
      const { rows } = dataRef.current;
      let { index } = dataRef.current;

      if (!chart || !rows.length || index >= rows.length) return;

      const row = rows[index];
      const xTime = new Date(row.datetime);

      // Normal lines
      chart.data.datasets[0].data.push({ x: xTime, y: row.sensor_A });
      chart.data.datasets[1].data.push({ x: xTime, y: row.sensor_B });

      // Anomaly dots + logging
      let anomalyThisTick = null;

      if (row.sensor_A_anomaly) {
        chart.data.datasets[2].data.push({ x: xTime, y: row.sensor_A });
        anomalyThisTick = anomalyThisTick || {};
        anomalyThisTick.sensorA = row.sensor_A;
      }

      if (row.sensor_B_anomaly) {
        chart.data.datasets[3].data.push({ x: xTime, y: row.sensor_B });
        anomalyThisTick = anomalyThisTick || {};
        anomalyThisTick.sensorB = row.sensor_B;
      }

      if (anomalyThisTick) {
        const anomaly = {
          timeMs: xTime.getTime(),
          datetime: row.datetime,
          sensorA: anomalyThisTick.sensorA ?? null,
          sensorB: anomalyThisTick.sensorB ?? null,
        };

        // update banner
        setLastAnomaly(anomaly);

        // append to list (keep last 20)
        setAnomalies((prev) => {
          const next = [...prev, anomaly];
          if (next.length > 20) next.shift();
          return next;
        });
      }

      // Always follow newest point (simple streaming)
      const lastTime = xTime.getTime();
      chart.options.scales.x.min = lastTime - WINDOW_MS;
      chart.options.scales.x.max = lastTime;

      chart.update("none");
      dataRef.current.index = index + 1;
    }, REFRESH_MS);

    return () => {
      chart.destroy();
      if (intervalRef.current) clearInterval(intervalRef.current);
    };
  }, []);

  return (
    <div className="p-4 space-y-4">
      {/* Latest anomaly banner (simple text) */}
      {lastAnomaly && (
        <div className="alert alert-warning">
          <span>
            ⚠ Anomaly detected at{" "}
            {new Date(lastAnomaly.timeMs).toLocaleTimeString()}{" "}
            {lastAnomaly.sensorA !== null && (
              <>| Sensor A: {lastAnomaly.sensorA.toFixed(2)} </>
            )}
            {lastAnomaly.sensorB !== null && (
              <>| Sensor B: {lastAnomaly.sensorB.toFixed(2)} </>
            )}
          </span>
        </div>
      )}

      <h2 className="text-xl font-bold">
        Streaming Line Chart with Anomalies
      </h2>
      <canvas ref={canvasRef} />

      {/* Simple anomaly log */}
      {anomalies.length > 0 && (
        <div className="mt-6">
          <h3 className="text-lg font-semibold mb-2">Recent Anomalies</h3>
          <div className="overflow-x-auto">
            <table className="table table-zebra table-sm">
              <thead>
                <tr>
                  <th>#</th>
                  <th>Time</th>
                  <th>Sensor A</th>
                  <th>Sensor B</th>
                </tr>
              </thead>
              <tbody>
                {anomalies.map((a, idx) => (
                  <tr key={a.timeMs + idx}>
                    <td>{idx + 1}</td>
                    <td>{a.datetime}</td>
                    <td>
                      {a.sensorA !== null ? a.sensorA.toFixed(3) : "-"}
                    </td>
                    <td>
                      {a.sensorB !== null ? a.sensorB.toFixed(3) : "-"}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}

export default StreamingChart;
