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
}: {
  action: CQIAction;
  onDecision: (id: number, status: "approved" | "rejected",
               edits: { diagnosis: string; action: string }) => void;
}) {
  const [diagnosis, setDiagnosis] = useState(action.diagnosis);
  const [text, setText] = useState(action.action);
  const decided = action.status !== "draft";
  return (
    <div className="border rounded-md p-4 mb-4">
      <div className="flex items-center justify-between mb-2">
        <span className="font-semibold">
          {action.target_kind.toUpperCase()} <span>{action.target_code}</span>
        </span>
        <span className="text-sm text-muted-foreground">
          {action.observed_level.toFixed(2)} / target {action.target_level.toFixed(2)}
          {action.provider ? ` · ${action.provider}` : ""}
        </span>
      </div>
      {decided ? (
        <div className="mb-2">
          <span className="uppercase text-xs font-medium border rounded px-2 py-1">
            {action.status}
          </span>
        </div>
      ) : null}
      <label className="block text-xs mb-1">Diagnosis</label>
      <textarea className="w-full border rounded p-2 mb-2 text-sm" rows={2}
        value={diagnosis} disabled={decided}
        onChange={(e) => setDiagnosis(e.target.value)} />
      <label className="block text-xs mb-1">Action</label>
      <textarea className="w-full border rounded p-2 mb-2 text-sm" rows={2}
        value={text} disabled={decided}
        onChange={(e) => setText(e.target.value)} />
      {decided ? null : (
        <div className="flex gap-2">
          <button className="border rounded px-3 py-1 text-sm"
            onClick={() => onDecision(action.id, "approved", { diagnosis, action: text })}>
            Approve
          </button>
          <button className="border rounded px-3 py-1 text-sm"
            onClick={() => onDecision(action.id, "rejected", { diagnosis, action: text })}>
            Reject
          </button>
        </div>
      )}
    </div>
  );
}
