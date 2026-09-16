"use client";

import { useState } from "react";
import { api } from "@/lib/api";

export type SnapshotItem = {
  id: number;
  regulation_id: number;
  academic_year: string;
  entity_type: string;
  target_level: number;
  attained_level: number;
  details?: Record<string, number> | null;
  created_at?: string;
};

export function AttainmentTrendChart({
  regulationId,
  snapshots,
  onRefresh,
}: {
  regulationId: number;
  snapshots: SnapshotItem[];
  onRefresh: () => void;
}) {
  const [filterType, setFilterType] = useState<string>("PO");
  const [academicYearInput, setAcademicYearInput] = useState("2025-2026");
  const [capturing, setCapturing] = useState(false);
  const [message, setMessage] = useState("");

  const filtered = snapshots.filter((s) => s.entity_type === filterType);

  const handleCaptureSnapshot = async () => {
    if (!academicYearInput.trim()) return;
    setCapturing(true);
    setMessage("");
    try {
      await api.createAttainmentSnapshot(regulationId, academicYearInput);
      setMessage(`✓ Attainment snapshot for "${academicYearInput}" frozen successfully!`);
      onRefresh();
    } catch (err: any) {
      setMessage(`⚠️ Failed to capture snapshot: ${err.message}`);
    } finally {
      setCapturing(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header & Capture Controls */}
      <div className="glass-panel p-6 rounded-3xl border border-slate-800 shadow-xl flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h2 className="text-base font-extrabold text-white flex items-center gap-2">
            <span>📈</span> Continuous Improvement YoY Trend Analytics
          </h2>
          <p className="text-xs text-slate-400 mt-1">
            Persisted batch-wise attainment snapshots comparing Target vs. Attained metrics across graduating cohorts.
          </p>
        </div>

        {/* Freeze Snapshot Form */}
        <div className="flex items-center gap-2.5 bg-slate-950 p-2 rounded-2xl border border-slate-800">
          <input
            type="text"
            value={academicYearInput}
            onChange={(e) => setAcademicYearInput(e.target.value)}
            placeholder="e.g. 2025-2026"
            className="px-3 py-1.5 bg-slate-900 border border-slate-800 rounded-xl text-xs text-white font-mono w-32 focus:outline-none focus:border-emerald-500"
          />
          <button
            onClick={handleCaptureSnapshot}
            disabled={capturing || !academicYearInput.trim()}
            className="px-4 py-1.5 bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs rounded-xl transition-all shadow-md disabled:opacity-50 flex items-center gap-1.5 cursor-pointer"
          >
            <span>📸</span> {capturing ? "Freezing..." : "Freeze Snapshot"}
          </button>
        </div>
      </div>

      {message && (
        <div className="p-3.5 rounded-2xl bg-slate-900 border border-slate-800 text-xs font-semibold text-emerald-300">
          {message}
        </div>
      )}

      {/* Filter Tabs */}
      <div className="flex items-center gap-2 border-b border-slate-800 pb-2">
        {["PO", "PSO", "PEO"].map((type) => (
          <button
            key={type}
            onClick={() => setFilterType(type)}
            className={`px-4 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer ${
              filterType === type
                ? "bg-emerald-500/20 text-emerald-300 border border-emerald-500/30 shadow-md"
                : "bg-slate-900 text-slate-400 hover:text-white border border-slate-800"
            }`}
          >
            {type} YoY Trends
          </button>
        ))}
      </div>

      {/* Trend Visualizer */}
      {filtered.length === 0 ? (
        <div className="glass-panel p-10 rounded-3xl border border-slate-800 text-center text-slate-500 text-xs italic">
          No frozen snapshots recorded for {filterType} yet. Use the "Freeze Snapshot" tool above to capture batch records.
        </div>
      ) : (
        <div className="glass-panel p-6 rounded-3xl border border-slate-800 shadow-xl space-y-6">
          <h3 className="text-xs font-extrabold uppercase tracking-wider text-slate-400">
            Batch-wise Target vs Attained Performance ({filterType})
          </h3>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
            {filtered.map((s) => {
              const target = s.target_level || 2.0;
              const attained = s.attained_level || 0.0;
              const pct = Math.min(100, Math.max(0, (attained / 3.0) * 100));
              const targetPct = Math.min(100, Math.max(0, (target / 3.0) * 100));
              const isMet = attained >= target;

              return (
                <div
                  key={s.id}
                  className="p-5 rounded-2xl bg-slate-950 border border-slate-850 space-y-4 shadow-md"
                >
                  <div className="flex items-center justify-between">
                    <span className="px-2.5 py-1 rounded-lg bg-emerald-500/10 border border-emerald-500/20 text-emerald-300 font-mono font-bold text-xs">
                      Cohort {s.academic_year}
                    </span>
                    <span
                      className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase border ${
                        isMet
                          ? "bg-emerald-500/15 text-emerald-300 border-emerald-500/30"
                          : "bg-rose-500/15 text-rose-300 border-rose-500/30"
                      }`}
                    >
                      {isMet ? "Target Met 🟢" : "Gap Detected 🔴"}
                    </span>
                  </div>

                  <div className="space-y-3">
                    {/* Attained Bar */}
                    <div>
                      <div className="flex justify-between text-[11px] font-bold mb-1">
                        <span className="text-slate-400">Attained Level:</span>
                        <span className={isMet ? "text-emerald-400 font-mono" : "text-rose-400 font-mono"}>
                          {attained.toFixed(2)} / 3.00
                        </span>
                      </div>
                      <div className="w-full bg-slate-900 rounded-full h-2.5 overflow-hidden border border-slate-800">
                        <div
                          className={`h-full rounded-full ${isMet ? "bg-emerald-500" : "bg-rose-500"}`}
                          style={{ width: `${pct}%` }}
                        ></div>
                      </div>
                    </div>

                    {/* Target Threshold Bar */}
                    <div>
                      <div className="flex justify-between text-[11px] font-bold mb-1">
                        <span className="text-slate-400">Target Level:</span>
                        <span className="text-slate-300 font-mono">{target.toFixed(2)} / 3.00</span>
                      </div>
                      <div className="w-full bg-slate-900 rounded-full h-1.5 overflow-hidden border border-slate-800">
                        <div
                          className="h-full rounded-full bg-blue-500/60"
                          style={{ width: `${targetPct}%` }}
                        ></div>
                      </div>
                    </div>
                  </div>

                  {/* Details Breakdown */}
                  {s.details && (
                    <div className="pt-3 border-t border-slate-900 flex flex-wrap gap-1.5">
                      {Object.entries(s.details).map(([code, lvl]) => (
                        <span
                          key={code}
                          className="px-2 py-0.5 rounded bg-slate-900 border border-slate-800 text-[10px] font-mono text-slate-300"
                        >
                          {code}: {typeof lvl === "number" ? lvl.toFixed(2) : "—"}
                        </span>
                      ))}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
