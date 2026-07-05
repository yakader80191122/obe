"use client";
import { use, useCallback, useEffect, useState } from "react";
import { CQIActionCard, type CQIAction } from "@/components/CQIActionCard";
import { api } from "@/lib/api";

export default function CqiPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const regId = Number(id);
  const [term, setTerm] = useState("2024-ODD");
  const [actions, setActions] = useState<CQIAction[]>([]);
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

  return (
    <main className="p-8 max-w-2xl">
      <h1 className="text-xl font-semibold mb-4">CQI — Gap Analysis</h1>
      <div className="flex items-center gap-2 mb-4">
        <input className="border rounded px-2 py-1 text-sm" value={term}
          onChange={(e) => setTerm(e.target.value)} aria-label="term" />
        <button className="border rounded px-3 py-1 text-sm" onClick={runAnalysis} disabled={busy}>
          {busy ? "Running…" : "Run gap analysis"}
        </button>
      </div>
      {error ? <p className="text-red-600 mb-4">Error: {error}</p> : null}
      {loading ? (
        <p className="text-muted-foreground">Loading…</p>
      ) : actions.length === 0 ? (
        <p className="text-muted-foreground">No CQI actions yet. Run gap analysis to draft some.</p>
      ) : (
        actions.map((a) => <CQIActionCard key={a.id} action={a} onDecision={decide} />)
      )}
    </main>
  );
}
