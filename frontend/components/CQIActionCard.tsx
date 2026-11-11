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
    draft: "bg-amber-500/15 text-amber-700 border-amber-500/30",
    approved: "bg-[#198754]/10 text-[#198754] border-[#198754]/30",
    rejected: "bg-[#DC3545]/10 text-[#DC3545] border-[#DC3545]/30",
    effective: "bg-[#0D6EFD]/10 text-[#0D6EFD] border-blue-500/30",
    ineffective: "bg-slate-100 text-slate-500 border-slate-300",
  }[action.status] || "bg-slate-100 text-slate-700 border-slate-300";

  return (
    <div className="glass-card rounded-2xl p-6 border border-slate-200 space-y-4 mb-4">
      {/* Header Info */}
      <div className="flex items-center justify-between border-b border-slate-200 pb-3">
        <div className="flex items-center gap-3">
          <span className="px-2.5 py-1 rounded-lg bg-[#423A8E]/10 text-[#423A8E] border border-[#423A8E]/30 font-mono font-bold text-xs">
            {action.target_kind.toUpperCase()}: {action.target_code}
          </span>
          <span className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider border ${statusBadge}`}>
            {action.status}
          </span>
        </div>

        <div className="flex items-center gap-3">
          <div className="text-xs text-slate-500 font-mono">
            Level L{action.observed_level.toFixed(2)} / Target L{action.target_level.toFixed(2)}
            {action.provider && <span className="ml-2 text-[#423A8E]">({action.provider})</span>}
          </div>

          {onEscalateToBoS && (
            <button
              onClick={() => onEscalateToBoS(action)}
              className="px-3 py-1 rounded-xl text-[11px] font-bold bg-[#423A8E]/10 text-[#423A8E] hover:bg-[#423A8E]/20 border border-[#423A8E]/30 transition-all flex items-center gap-1"
              title="Escalate to Board of Studies (BoS) Curriculum Revision Log"
            >
              <span>📋</span> Escalate to BoS
            </button>
          )}
        </div>
      </div>

      {/* Editable Diagnosis Prose */}
      <div>
        <label className="block text-xs font-semibold text-slate-700 mb-1.5">Root Cause Diagnosis</label>
        <textarea
          className="w-full rounded-xl bg-slate-50 border border-slate-300 p-3 text-xs text-slate-800 placeholder-slate-400 focus:outline-none focus:border-[#423A8E] transition-all disabled:opacity-75"
          rows={2}
          value={diagnosis}
          disabled={decided}
          onChange={(e) => setDiagnosis(e.target.value)}
        />
      </div>

      {/* Editable Action Prose */}
      <div>
        <label className="block text-xs font-semibold text-slate-700 mb-1.5">Proposed Remedial Action</label>
        <textarea
          className="w-full rounded-xl bg-slate-50 border border-slate-300 p-3 text-xs text-slate-800 placeholder-slate-400 focus:outline-none focus:border-[#423A8E] transition-all disabled:opacity-75"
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
            className="px-5 py-2.5 rounded-xl font-semibold text-xs bg-slate-100 hover:bg-[#DC3545]/10 text-[#DC3545] border border-[#DC3545]/30 active:scale-95 transition-all flex items-center justify-center gap-1.5"
          >
            ✕ Reject
          </button>
        </div>
      )}
    </div>
  );
}

