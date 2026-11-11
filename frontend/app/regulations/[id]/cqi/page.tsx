"use client";
import { use, useCallback, useEffect, useState } from "react";
import { CQIActionCard, type CQIAction } from "@/components/CQIActionCard";
import { api } from "@/lib/api";

export default function CqiPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const regId = Number(id);
  const [term, setTerm] = useState("2024-ODD");
  const [actions, setActions] = useState<CQIAction[]>([]);
  const [filter, setFilter] = useState<string>("all");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(true);

  const fetchActions = useCallback((): Promise<CQIAction[]> => api.listCqiActions(regId), [regId]);

  useEffect(() => {
    let active = true;
    fetchActions()
      .then((d) => { if (active) setActions(d); })
      .catch((e) => { if (active) setError(String(e)); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [fetchActions]);

  const runAnalysis = async () => {
    setBusy(true);
    setError(null);
    try {
      await api.runCqi(regId, term);
      setActions(await fetchActions());
    } catch (e) {
      setError(String(e));
    } finally {
      setBusy(false);
    }
  };

  const decide = async (
    actionId: number, status: "approved" | "rejected",
    edits: { diagnosis: string; action: string },
  ) => {
    await api.patchCqiAction(actionId, { ...edits, status });
    setActions(await fetchActions());
  };

  const filteredActions = actions.filter((a) => {
    if (filter === "all") return true;
    return a.status.toLowerCase() === filter.toLowerCase();
  });

  return (
    <main className="p-6 md:p-10 max-w-5xl mx-auto space-y-6">
      <div className="glass-panel p-6 rounded-3xl border border-slate-200 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold text-[#1e2432]">Interactive CQI Approval Center</h1>
          <p className="text-xs text-slate-500">Review, tweak, approve, or reject AI-generated continuous quality improvement recommendations</p>
        </div>

        <div className="flex items-center gap-3">
          <input
            className="w-32 px-3 py-2 rounded-xl bg-slate-50 border border-slate-300 text-xs text-[#1e2432] focus:border-[#423A8E] font-mono"
            value={term}
            onChange={(e) => setTerm(e.target.value)}
            aria-label="term"
          />
          <button
            className="px-5 py-2.5 rounded-xl text-xs font-semibold bg-gradient-to-r from-purple-600 to-indigo-600 text-white hover:opacity-95 shadow-md shadow-purple-600/30 disabled:opacity-50"
            onClick={runAnalysis}
            disabled={busy}
          >
            {busy ? "Running AI Gap Analysis..." : "✨ Run AI Gap Analysis"}
          </button>
        </div>
      </div>

      {error && (
        <div className="p-4 rounded-2xl bg-[#DC3545]/10 border border-[#DC3545]/30 text-[#DC3545] text-sm font-medium">
          Error: {error}
        </div>
      )}

      {/* Filter Tabs */}
      <div className="flex items-center gap-2 bg-slate-50 p-1.5 rounded-2xl border border-slate-200 w-fit">
        {["all", "draft", "approved", "rejected"].map((tab) => (
          <button
            key={tab}
            onClick={() => setFilter(tab)}
            className={`px-4 py-1.5 rounded-xl text-xs font-bold capitalize transition-all ${
              filter === tab
                ? "bg-[#423A8E] text-white shadow-md"
                : "text-slate-500 hover:text-[#1e2432]"
            }`}
          >
            {tab} ({tab === "all" ? actions.length : actions.filter(a => a.status.toLowerCase() === tab).length})
          </button>
        ))}
      </div>

      {loading ? (
        <div className="text-center py-12 text-slate-500 text-sm glass-panel rounded-3xl">Loading CQI Actions...</div>
      ) : filteredActions.length === 0 ? (
        <div className="text-center py-12 text-slate-500 text-sm glass-panel rounded-3xl">
          No {filter !== "all" ? filter : ""} CQI actions found. Click "Run AI Gap Analysis" to generate recommendations for gaps below target level.
        </div>
      ) : (
        <div className="space-y-4">
          {filteredActions.map((action) => (
            <CQIActionCard key={action.id} action={action} onDecision={decide} />
          ))}
        </div>
      )}
    </main>
  );
}
