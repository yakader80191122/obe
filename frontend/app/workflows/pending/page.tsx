"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { api } from "@/lib/api";
import { AuthGuard } from "@/components/AuthGuard";

type PendingItem = {
  workflow_id: number;
  entity_type: string;
  entity_id: number;
  current_state: string;
  entity_title: string | null;
  submitted_by_id: number | null;
};

export default function PendingWorkflowsPage() {
  const [items, setItems] = useState<PendingItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [actionLoading, setActionLoading] = useState<number | null>(null);

  const loadPending = async () => {
    setLoading(true);
    try {
      const data = await api.listPendingWorkflows();
      setItems(data);
    } catch (e: any) {
      setError(e.message || "Failed to load pending workflows");
    } finally {
      setLoading(false);
    }
  };

  const handleQuickApprove = async (item: PendingItem) => {
    setActionLoading(item.workflow_id);
    try {
      const action =
        item.current_state === "submitted"
          ? "approve_hod"
          : "approve_bos";
      await api.transitionWorkflow(item.entity_type, item.entity_id, action, "Quick approved via inbox");
      await loadPending();
    } catch (e: any) {
      alert("Failed to approve: " + (e.message || "Unknown error"));
    } finally {
      setActionLoading(null);
    }
  };

  useEffect(() => {
    loadPending();
  }, []);

  return (
    <AuthGuard>
      <div className="p-6 max-w-5xl mx-auto space-y-6">
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-xl font-bold text-slate-800">Pending Approvals Inbox</h1>
            <p className="text-xs text-slate-500">
              Curriculum & outcome change proposals awaiting your review and governance tier approval.
            </p>
          </div>
          <button
            onClick={loadPending}
            className="px-3 py-1.5 bg-slate-100 hover:bg-slate-200 text-xs text-slate-700 rounded-lg transition"
          >
            Refresh
          </button>
        </div>

        {error && (
          <div className="p-3 bg-[#DC3545]/10 border border-[#DC3545]/30 text-[#DC3545] text-xs rounded-xl">
            {error}
          </div>
        )}

        {loading ? (
          <div className="p-8 text-center text-slate-500 text-xs">Loading pending items...</div>
        ) : items.length === 0 ? (
          <div className="bg-slate-50 border border-slate-200 rounded-xl p-8 text-center space-y-2">
            <p className="text-sm text-slate-700 font-medium">All caught up!</p>
            <p className="text-xs text-slate-500">
              There are no pending curriculum proposals requiring your role approval at this time.
            </p>
          </div>
        ) : (
          <div className="bg-slate-50 border border-slate-200 rounded-xl overflow-hidden divide-y divide-slate-200">
            {items.map((item) => {
              const targetUrl =
                item.entity_type === "course"
                  ? `/courses/${item.entity_id}/matrix`
                  : item.entity_type === "student"
                  ? `/students`
                  : `/regulations/${item.entity_id}/outcomes`;

              return (
                <div
                  key={item.workflow_id}
                  className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4 hover:bg-slate-100 transition"
                >
                  <div className="space-y-1">
                    <div className="flex items-center gap-2">
                      <span className="text-xs font-bold text-[#423A8E] uppercase tracking-wider">
                        {item.entity_type}
                      </span>
                      <span className="text-sm font-semibold text-slate-800">
                        {item.entity_title || `#${item.entity_id}`}
                      </span>
                    </div>
                    <p className="text-xs text-slate-500">
                      Awaiting approval at stage:{" "}
                      <span className="text-amber-700 font-medium uppercase">
                        {item.current_state.replace("_", " ")}
                      </span>
                    </p>
                  </div>

                  <div className="flex items-center gap-2">
                    <button
                      onClick={() => handleQuickApprove(item)}
                      disabled={actionLoading === item.workflow_id}
                      className="px-3.5 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold rounded-lg transition disabled:opacity-50"
                    >
                      {actionLoading === item.workflow_id ? "Approving..." : "✓ Quick Approve"}
                    </button>
                    <Link
                      href={targetUrl}
                      className="px-3.5 py-1.5 bg-[#423A8E] hover:bg-[#352e75] text-white text-xs font-medium rounded-lg text-center transition"
                    >
                      Review & Decide →
                    </Link>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </AuthGuard>
  );
}
