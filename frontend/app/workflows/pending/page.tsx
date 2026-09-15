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

  useEffect(() => {
    loadPending();
  }, []);

  return (
    <AuthGuard>
      <div className="p-6 max-w-5xl mx-auto space-y-6">
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-xl font-bold text-slate-100">Pending Approvals Inbox</h1>
            <p className="text-xs text-slate-400">
              Curriculum & outcome change proposals awaiting your review and governance tier approval.
            </p>
          </div>
          <button
            onClick={loadPending}
            className="px-3 py-1.5 bg-slate-800 hover:bg-slate-700 text-xs text-slate-300 rounded-lg transition"
          >
            Refresh
          </button>
        </div>

        {error && (
          <div className="p-3 bg-rose-500/10 border border-rose-500/20 text-rose-400 text-xs rounded-xl">
            {error}
          </div>
        )}

        {loading ? (
          <div className="p-8 text-center text-slate-500 text-xs">Loading pending items...</div>
        ) : items.length === 0 ? (
          <div className="bg-slate-900 border border-slate-800 rounded-xl p-8 text-center space-y-2">
            <p className="text-sm text-slate-300 font-medium">All caught up!</p>
            <p className="text-xs text-slate-500">
              There are no pending curriculum proposals requiring your role approval at this time.
            </p>
          </div>
        ) : (
          <div className="bg-slate-900 border border-slate-800 rounded-xl overflow-hidden divide-y divide-slate-800">
            {items.map((item) => {
              const targetUrl =
                item.entity_type === "course"
                  ? `/courses/${item.entity_id}/matrix`
                  : `/regulations/${item.entity_id}/outcomes`;

              return (
                <div
                  key={item.workflow_id}
                  className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4 hover:bg-slate-800/40 transition"
                >
                  <div className="space-y-1">
                    <div className="flex items-center gap-2">
                      <span className="text-xs font-bold text-indigo-400 uppercase tracking-wider">
                        {item.entity_type}
                      </span>
                      <span className="text-sm font-semibold text-slate-100">
                        {item.entity_title || `#${item.entity_id}`}
                      </span>
                    </div>
                    <p className="text-xs text-slate-400">
                      Awaiting approval at stage:{" "}
                      <span className="text-amber-400 font-medium uppercase">
                        {item.current_state.replace("_", " ")}
                      </span>
                    </p>
                  </div>

                  <Link
                    href={targetUrl}
                    className="px-3.5 py-1.5 bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-medium rounded-lg text-center transition"
                  >
                    Review & Decide →
                  </Link>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </AuthGuard>
  );
}
