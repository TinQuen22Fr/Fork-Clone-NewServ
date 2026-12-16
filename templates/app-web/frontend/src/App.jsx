import { useEffect, useState } from "react";

export default function App() {
  const [status, setStatus] = useState("Vérification…");

  useEffect(() => {
    fetch("/api/health")
      .then((response) => {
        if (!response.ok) throw new Error("API indisponible");
        return response.json();
      })
      .then((data) => {
        setStatus(data.status === "ok" ? "API opérationnelle" : "API indisponible");
      })
      .catch(() => setStatus("API indisponible"));
  }, []);

  return (
    <main className="min-h-screen bg-slate-950 p-8 text-slate-100">
      <div className="mx-auto max-w-2xl rounded-xl border border-slate-700 bg-slate-900 p-8 shadow-xl">
        <h1 className="text-3xl font-bold">Application Web</h1>
        <p className="mt-3 text-slate-300">Le gabarit FastAPI + React est prêt.</p>
        <p className="mt-6 rounded-lg bg-slate-800 p-4" role="status">
          {status}
        </p>
      </div>
    </main>
  );
}
