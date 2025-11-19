import StreamingChart from "./StreamingChart";

function App() {
  return (
    <div className="min-h-screen bg-base-200 flex items-center justify-center">
      <div className="w-full max-w-5xl">
        <div className="card bg-base-100 shadow-xl">
          <div className="card-body">
            <h1 className="card-title text-2xl mb-2">
              Sensor Monitoring Dashboard
            </h1>
            <p className="mb-4 text-sm opacity-80">
              Live streaming of Sensor A and Sensor B with anomaly highlights
              and non-blocking alerts.
            </p>
            <StreamingChart />
          </div>
        </div>
      </div>
    </div>
  );
}

export default App;
