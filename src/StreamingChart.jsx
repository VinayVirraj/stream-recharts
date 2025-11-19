import { useEffect, useRef, useState } from "react";
import {
  LineChart,
  Line,
  XAxis,
  YAxis,
  Tooltip,
  Legend,
  CartesianGrid,
  ResponsiveContainer,
} from "recharts";

function StreamingChart() {
  const dataRef = useRef({
    rows: [],
    index: 0,
  });
  const intervalRef = useRef(null);

  const [data, setData] = useState([]);          // points currently visible
  const [lastAnomaly, setLastAnomaly] = useState(null);
  const [anomalies, setAnomalies] = useState([]); // list for the table

  // ---- Load CSV once -------------------------------------------------------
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

  // ---- Streaming logic using setInterval ----------------------------------
  useEffect(() => {
    const WINDOW_POINTS = 30; // roughly last 30 seconds (1 row per second)
    const REFRESH_MS = 1000;

    intervalRef.current = setInterval(() => {
      const { rows } = dataRef.current;
      let { index } = dataRef.current;

      if (!rows.length || index >= rows.length) return;

      const row = rows[index];
      const xTime = new Date(row.datetime);
      const timeMs = xTime.getTime();

      const point = {
        timeMs,
        datetime: row.datetime,
        sensor_A: row.sensor_A,
        sensor_B: row.sensor_B,
        sensor_A_anomaly: row.sensor_A_anomaly,
        sensor_B_anomaly: row.sensor_B_anomaly,
      };

      // Update chart data (streaming window)
      setData((prev) => {
        const next = [...prev, point];
        if (next.length > WINDOW_POINTS) next.shift();
        return next;
      });

      // Handle anomalies: banner + table
      if (row.sensor_A_anomaly || row.sensor_B_anomaly) {
        const anomaly = {
          timeMs,
          datetime: row.datetime,
          sensorA: row.sensor_A_anomaly ? row.sensor_A : null,
          sensorB: row.sensor_B_anomaly ? row.sensor_B : null,
        };

        setLastAnomaly(anomaly);
        setAnomalies((prev) => {
          const next = [...prev, anomaly];
          if (next.length > 20) next.shift();
          return next;
        });
      }

      dataRef.current.index = index + 1;
    }, REFRESH_MS);

    return () => {
      if (intervalRef.current) clearInterval(intervalRef.current);
    };
  }, []);

  // ---- Custom dots to highlight anomalies ---------------------------------
  const renderSensorADot = (props) => {
    const { cx, cy, payload } = props;
    if (!payload.sensor_A_anomaly) return null;
    return <circle cx={cx} cy={cy} r={5} fill="#F56565" stroke="none" />;
  };

  const renderSensorBDot = (props) => {
    const { cx, cy, payload } = props;
    if (!payload.sensor_B_anomaly) return null;
    return <circle cx={cx} cy={cy} r={5} fill="#F6AD55" stroke="none" />;
  };

  return (
    <div className="p-4 space-y-4">
      {/* Latest anomaly banner */}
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
        Streaming Line Chart with Anomalies (Recharts)
      </h2>

      <div className="w-full h-96">
        <ResponsiveContainer width="100%" height="100%">
          <LineChart
            data={data}
            margin={{ top: 20, right: 30, left: 0, bottom: 5 }}
          >
            <CartesianGrid strokeDasharray="3 3" />
            <XAxis
              dataKey="timeMs"
              type="number"
              domain={["dataMin", "dataMax"]}
              tickFormatter={(timeMs) =>
                new Date(timeMs).toLocaleTimeString()
              }
            />
            <YAxis />
            <Tooltip
              labelFormatter={(timeMs) =>
                new Date(timeMs).toLocaleTimeString()
              }
              formatter={(value, name) =>
                typeof value === "number"
                  ? [value.toFixed(2), name]
                  : [value, name]
              }
            />
            <Legend />

            <Line
              type="monotone"
              dataKey="sensor_A"
              name="Sensor A"
              stroke="#4FD1C5"
              dot={renderSensorADot}
              isAnimationActive={false}
            />
            <Line
              type="monotone"
              dataKey="sensor_B"
              name="Sensor B"
              stroke="#4299E1"
              dot={renderSensorBDot}
              isAnimationActive={false}
            />
          </LineChart>
        </ResponsiveContainer>
      </div>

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
