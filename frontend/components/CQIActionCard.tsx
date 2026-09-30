"use client";
import { useState } from "react";

export type CQIAction = {
  id: number;
  regulation_id: number;
  term: string;
  target_kind: "co" | "po" | "pso";
  target_id: number;
  target_code: string;
  course_id: number | null;
  observed_level: number;
  target_level: number;
  diagnosis: string;
  action: string;
  status: "draft" | "approved" | "rejected" | "effective" | "ineffective";
  provider: string | null;
  approved_by: number | null;
};

export function CQIActionCard({
  action,
  onDecision,
  onEscalateToBoS,
}: {
  action: CQIAction;
  onDecision: (id: number, status: "approved" | "rejected",
               edits: { diagnosis: string; action: string }) => void;
  onEscalateToBoS?: (action: CQIAction) => void;
}) {
  const [diagnosis, setDiagnosis] = useState(action.diagnosis);
  const [text, setText] = useState(action.action);
  const decided = action.status !== "draft";

  const statusBadge = {
    draft: "bg-amber-500/15 text-amber-300 border-amber-500/30",
    approved: "bg-emerald-500/15 text-emerald-300 border-emerald-500/30",
    rejected: "bg-rose-500/15 text-rose-300 border-rose-500/30",
    effective: "bg-blue-500/15 text-blue-300 border-blue-500/30",
    ineffective: "bg-slate-800 text-slate-400 border-slate-700",
  }[action.status] || "bg-slate-800 text-slate-300 border-slate-700";

  return (
    <div className="glass-card rounded-2xl p-6 border border-slate-800 space-y-4 mb-4">
      {/* Header Info */}
      <div className="flex items-center justify-between border-b border-slate-800 pb-3">
        <div className="flex items-center gap-3">
          <span className="px-2.5 py-1 rounded-lg bg-purple-500/15 text-purple-300 border border-purple-500/30 font-mono font-bold text-xs">
            {action.target_kind.toUpperCase()}: {action.target_code}
          </span>
          <span className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider border ${statusBadge}`}>
            {action.status}
          </span>
        </div>

        <div className="flex items-center gap-3">
          <div className="text-xs text-slate-400 font-mono">
            Level L{action.observed_level.toFixed(2)} / Target L{action.target_level.toFixed(2)}
            {action.provider && <span className="ml-2 text-purple-400">({action.provider})</span>}
          </div>

          {onEscalateToBoS && (
            <button
              onClick={() => onEscalateToBoS(action)}
              className="px-3 py-1 rounded-xl text-[11px] font-bold bg-purple-600/20 text-purple-300 hover:bg-purple-600/30 border border-purple-500/30 transition-all flex items-center gap-1"
              title="Escalate to Board of Studies (BoS) Curriculum Revision Log"
            >
              <span>📋</span> Escalate to BoS
            </button>
          )}
        </div>
      </div>

      {/* Editable Diagnosis Prose */}
      <div>
        <label className="block text-xs font-semibold text-slate-300 mb-1.5">Root Cause Diagnosis</label>
        <textarea
          className="w-full rounded-xl bg-slate-900/80 border border-slate-700/80 p-3 text-xs text-slate-200 placeholder-slate-500 focus:outline-none focus:border-purple-500 transition-all disabled:opacity-75"
          rows={2}
          value={diagnosis}
          disabled={decided}
          onChange={(e) => setDiagnosis(e.target.value)}
        />
      </div>

      {/* Editable Action Prose */}
      <div>
        <label className="block text-xs font-semibold text-slate-300 mb-1.5">Proposed Remedial Action</label>
        <textarea
          className="w-full rounded-xl bg-slate-900/80 border border-slate-700/80 p-3 text-xs text-slate-200 placeholder-slate-500 focus:outline-none focus:border-purple-500 transition-all disabled:opacity-75"
          rows={3}
          value={text}
          disabled={decided}
          onChange={(e) => setText(e.target.value)}
        />
      </div>

      {/* 1-Click Interactive Decision Buttons */}
      {!decided && (
        <div className="flex items-center gap-3 pt-2">
          <button
            onClick={() => onDecision(action.id, "approved", { diagnosis, action: text })}
            className="flex-1 py-2.5 rounded-xl font-semibold text-xs bg-gradient-to-r from-emerald-600 to-teal-600 text-white hover:opacity-95 shadow-md shadow-emerald-600/20 active:scale-95 transition-all flex items-center justify-center gap-1.5"
          >
            ✓ 1-Click Approve
          </button>

          <button
            onClick={() => onDecision(action.id, "rejected", { diagnosis, action: text })}
            className="px-5 py-2.5 rounded-xl font-semibold text-xs bg-slate-800 hover:bg-rose-500/20 text-rose-300 border border-rose-500/30 active:scale-95 transition-all flex items-center justify-center gap-1.5"
          >
            ✕ Reject
          </button>
        </div>
      )}
    </div>
  );
}

