"use client";

import { useEffect, useState } from "react";
import { CQIActionCard, type CQIAction } from "@/components/CQIActionCard";
import { api } from "@/lib/api";

type Regulation = { id: number; code: string; year: number };

export default function GeneralCqiPage() {
  const [regulations, setRegulations] = useState<Regulation[]>([]);
  const [selectedRegId, setSelectedRegId] = useState<number | null>(null);
  const [term, setTerm] = useState("2026-ODD");
  const [actions, setActions] = useState<CQIAction[]>([]);
  const [filter, setFilter] = useState<string>("all");
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    loadData();
  }, []);

  async function loadData() {
    setLoading(true);
    try {
      const rList = await api.listRegulations().catch(() => []);
      setRegulations(rList);
      if (rList.length > 0) {
        setSelectedRegId(rList[0].id);
        fetchCqiActions(rList[0].id);
      }
    } finally {
      setLoading(false);
    }
  }

  async function fetchCqiActions(regId: number) {
    try {
      const list = await api.listCqiActions(regId).catch(() => []);
      setActions(list);
    } catch (e) {
      setError(String(e));
    }
  }

  function handleRegChange(regId: number) {
    setSelectedRegId(regId);
    fetchCqiActions(regId);
  }

  const runAnalysis = async () => {
    if (!selectedRegId) return;
    setBusy(true);
    setError(null);
    try {
      await api.runCqi(selectedRegId, term);
      await fetchCqiActions(selectedRegId);
    } catch (e) {
      setError(String(e));
    } finally {
      setBusy(false);
    }
  };

  const decide = async (
    actionId: number,
    status: "approved" | "rejected",
    edits: { diagnosis: string; action: string }
  ) => {
    if (!selectedRegId) return;
    await api.patchCqiAction(actionId, { ...edits, status });
    await fetchCqiActions(selectedRegId);
  };

  const filteredActions = actions.filter((a) => {
    if (filter === "all") return true;
    return a.status.toLowerCase() === filter.toLowerCase();
  });

  return (
    <div className="min-h-screen bg-[#090d16] text-slate-100 p-6 md:p-10 relative overflow-hidden space-y-8">
      {/* Ambient Glow */}
      <div className="glow-effect top-10 left-1/3 !bg-[radial-gradient(circle,rgba(236,72,153,0.18)_0%,rgba(0,0,0,0)_70%)]"></div>

      <div className="max-w-6xl mx-auto space-y-6 relative z-10">
        {/* Top Header */}
        <header className="glass-panel p-6 rounded-3xl border border-slate-800 flex flex-col md:flex-row md:items-center justify-between gap-4 shadow-2xl">
          <div className="flex items-center gap-4">
            <div className="h-12 w-12 rounded-2xl bg-gradient-to-tr from-purple-600 via-pink-600 to-rose-600 flex items-center justify-center font-bold text-2xl text-white shadow-lg shadow-pink-600/30">
              ⚡
            </div>
            <div>
              <h1 className="text-2xl font-extrabold text-white tracking-tight">AI CQI Action Center</h1>
              <p className="text-xs text-slate-400 mt-0.5">
                Automated Continuous Quality Improvement Diagnostics & IQAC Approval Workflow
              </p>
            </div>
          </div>

          {regulations.length > 0 && (
            <div className="flex flex-wrap items-center gap-3">
              <select
                value={selectedRegId || ""}
                onChange={(e) => handleRegChange(Number(e.target.value))}
                className="bg-slate-900 border border-slate-800 rounded-xl px-3 py-2 text-xs font-bold text-purple-300 focus:outline-none focus:border-purple-500"
              >
                {regulations.map((r) => (
                  <option key={r.id} value={r.id}>
                    Regulation {r.code} ({r.year})
                  </option>
                ))}
              </select>

              <select
                value={term}
                onChange={(e) => setTerm(e.target.value)}
                className="bg-slate-900 border border-slate-800 rounded-xl px-3 py-2 text-xs text-white font-mono"
              >
                <option value="2026-ODD">2026 - ODD Term</option>
                <option value="2026-EVEN">2026 - EVEN Term</option>
              </select>

              <button
                onClick={runAnalysis}
                disabled={busy}
                className="px-4 py-2 rounded-xl text-xs font-bold bg-gradient-to-r from-purple-600 to-pink-600 text-white shadow-lg shadow-purple-600/30 hover:opacity-95 transition-all disabled:opacity-50 flex items-center gap-1.5"
              >
                <span>⚡</span>
                <span>{busy ? "Analyzing Attainment..." : "Run AI CQI Engine"}</span>
              </button>
            </div>
          )}
        </header>

        {error && (
          <div className="p-4 rounded-2xl bg-rose-500/10 border border-rose-500/30 text-rose-300 text-xs font-bold">
            {error}
          </div>
        )}

        {/* Filter Controls */}
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2 bg-slate-900/80 p-1.5 rounded-2xl border border-slate-800 text-xs font-bold">
            {["all", "proposed", "approved", "rejected"].map((f) => (
              <button
                key={f}
                onClick={() => setFilter(f)}
                className={`px-3 py-1.5 rounded-xl capitalize transition-all ${
                  filter === f
                    ? "bg-purple-600 text-white shadow-md"
                    : "text-slate-400 hover:text-white"
                }`}
              >
                {f}
              </button>
            ))}
          </div>
        </div>

        {/* CQI Action Cards List */}
        {loading ? (
          <div className="space-y-4">
            {[1, 2].map((i) => (
              <div key={i} className="h-40 glass-card rounded-3xl animate-pulse"></div>
            ))}
          </div>
        ) : filteredActions.length === 0 ? (
          <div className="glass-panel p-8 rounded-3xl border border-slate-800 text-center space-y-4 max-w-lg mx-auto">
            <div className="w-16 h-16 rounded-2xl bg-purple-500/10 border border-purple-500/30 flex items-center justify-center text-3xl mx-auto">
              🤖
            </div>
            <h3 className="text-lg font-bold text-white">No CQI Action Plans Generated Yet</h3>
            <p className="text-xs text-slate-400">
              Click "Run AI CQI Engine" above to analyze low-performing Course Outcomes and generate remedial action recommendations.
            </p>
            <button
              onClick={runAnalysis}
              disabled={busy}
              className="px-5 py-2.5 rounded-xl text-xs font-bold bg-purple-600 text-white shadow-md"
            >
              {busy ? "Running Analysis..." : "⚡ Run AI CQI Engine"}
            </button>
          </div>
        ) : (
          <div className="space-y-4">
            {filteredActions.map((action) => (
              <CQIActionCard key={action.id} action={action} onDecision={decide} />
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
