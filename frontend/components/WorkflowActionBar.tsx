"use client";

import { useState } from "react";
import { api } from "@/lib/api";

type Props = {
  entityType: string;
  entityId: number;
  currentState: string;
  userRole: string | null;
  onTransitionSuccess: () => void;
};

export function WorkflowActionBar({
  entityType,
  entityId,
  currentState,
  userRole,
  onTransitionSuccess,
}: Props) {
  const [modalAction, setModalAction] = useState<string | null>(null);
  const [comments, setComments] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!userRole) return null;

  const role = userRole.toLowerCase();

  // Helper checking allowed actions
  const canSubmit = currentState === "draft";
  const canApproveMC = currentState === "submitted" && ["module_coordinator", "iqac", "super_admin"].includes(role);
  const canApproveHOD = currentState === "module_coordinator" && ["hod", "iqac", "super_admin"].includes(role);
  const canApproveBOS = currentState === "hod_approved" && ["bos", "iqac", "super_admin"].includes(role);

  const canReject =
    (currentState === "submitted" && ["module_coordinator", "iqac", "super_admin"].includes(role)) ||
    (currentState === "module_coordinator" && ["hod", "iqac", "super_admin"].includes(role)) ||
    (currentState === "hod_approved" && ["bos", "iqac", "super_admin"].includes(role));

  const canReopen = currentState === "bos_approved" && ["bos", "iqac", "super_admin"].includes(role);

  const handleExecuteTransition = async () => {
    if (!modalAction) return;
    setLoading(true);
    setError(null);

    try {
      await api.transitionWorkflow(entityType, entityId, modalAction, comments);
      setModalAction(null);
      setComments("");
      onTransitionSuccess();
    } catch (e: any) {
      setError(e.message || "Failed to execute workflow transition");
    } finally {
      setLoading(false);
    }
  };

  const actionTitles: Record<string, string> = {
    submit: "Submit Proposal for Module Review",
    approve_mc: "Approve Proposal as Module Coordinator",
    approve_hod: "Approve Proposal as Head of Department (HOD)",
    approve_bos: "Grant Final Approval as Board of Studies (BoS)",
    reject: "Reject Proposal (Return to Draft)",
    request_changes: "Request Changes (Return to Draft)",
  };

  return (
    <div className="bg-slate-900 border border-slate-800 rounded-xl p-4 mb-6 flex flex-wrap items-center justify-between gap-4">
      <div>
        <h4 className="text-xs font-semibold text-slate-400 uppercase tracking-wider">
          Governance Actions
        </h4>
        <p className="text-xs text-slate-500">
          Current State: <span className="text-indigo-400 font-semibold uppercase">{currentState.replace("_", " ")}</span>
        </p>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        {canSubmit && (
          <button
            onClick={() => setModalAction("submit")}
            className="px-3.5 py-1.5 bg-indigo-600 hover:bg-indigo-500 text-white rounded-lg text-xs font-medium transition"
          >
            Submit for Review
          </button>
        )}

        {canApproveMC && (
          <button
            onClick={() => setModalAction("approve_mc")}
            className="px-3.5 py-1.5 bg-emerald-600 hover:bg-emerald-500 text-white rounded-lg text-xs font-medium transition"
          >
            Approve (MC Tier)
          </button>
        )}

        {canApproveHOD && (
          <button
            onClick={() => setModalAction("approve_hod")}
            className="px-3.5 py-1.5 bg-emerald-600 hover:bg-emerald-500 text-white rounded-lg text-xs font-medium transition"
          >
            Approve (HOD Tier)
          </button>
        )}

        {canApproveBOS && (
          <button
            onClick={() => setModalAction("approve_bos")}
            className="px-3.5 py-1.5 bg-emerald-600 hover:bg-emerald-500 text-white rounded-lg text-xs font-medium transition"
          >
            Approve (BoS Tier)
          </button>
        )}

        {canReject && (
          <>
            <button
              onClick={() => setModalAction("request_changes")}
              className="px-3.5 py-1.5 bg-amber-600/20 hover:bg-amber-600/30 text-amber-300 border border-amber-500/30 rounded-lg text-xs font-medium transition"
            >
              Request Changes
            </button>
            <button
              onClick={() => setModalAction("reject")}
              className="px-3.5 py-1.5 bg-rose-600/20 hover:bg-rose-600/30 text-rose-300 border border-rose-500/30 rounded-lg text-xs font-medium transition"
            >
              Reject
            </button>
          </>
        )}

        {canReopen && (
          <button
            onClick={() => setModalAction("request_changes")}
            className="px-3.5 py-1.5 bg-amber-600/20 hover:bg-amber-600/30 text-amber-300 border border-amber-500/30 rounded-lg text-xs font-medium transition"
          >
            Reopen Curriculum for Revisions
          </button>
        )}
      </div>

      {/* Confirmation & Comments Modal */}
      {modalAction && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 p-4">
          <div className="bg-slate-900 border border-slate-800 rounded-xl p-6 w-full max-w-md shadow-2xl">
            <h3 className="text-base font-semibold text-slate-100 mb-2">
              {actionTitles[modalAction] || "Confirm Action"}
            </h3>
            <p className="text-xs text-slate-400 mb-4">
              Enter comments or feedback justification for the audit trail.
              {["reject", "request_changes"].includes(modalAction) && (
                <span className="text-rose-400 block mt-1 font-medium">
                  * Comments are mandatory for rejections and change requests.
                </span>
              )}
            </p>

            {error && (
              <div className="mb-4 text-xs text-rose-400 bg-rose-500/10 border border-rose-500/20 p-2.5 rounded-lg">
                {error}
              </div>
            )}

            <textarea
              rows={3}
              value={comments}
              onChange={(e) => setComments(e.target.value)}
              placeholder="Provide comments or rationale..."
              className="w-full bg-slate-950 border border-slate-800 rounded-lg p-2.5 text-xs text-slate-200 focus:outline-none focus:border-indigo-500 mb-4"
            />

            <div className="flex items-center justify-end gap-2">
              <button
                disabled={loading}
                onClick={() => {
                  setModalAction(null);
                  setError(null);
                }}
                className="px-3.5 py-1.5 bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs rounded-lg transition"
              >
                Cancel
              </button>
              <button
                disabled={loading}
                onClick={handleExecuteTransition}
                className="px-3.5 py-1.5 bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-medium rounded-lg transition"
              >
                {loading ? "Saving..." : "Confirm Transition"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
