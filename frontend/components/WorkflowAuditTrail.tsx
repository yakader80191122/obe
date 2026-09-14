"use client";

export type AuditLog = {
  id: number;
  workflow_id: number;
  from_state: string;
  to_state: string;
  action: string;
  performed_by_id: number;
  performed_by_email: string;
  performed_by_role: string;
  comments: string | null;
  created_at: string;
};

export function WorkflowAuditTrail({ logs }: { logs: AuditLog[] }) {
  if (!logs || logs.length === 0) {
    return (
      <div className="bg-slate-900/60 border border-slate-800 rounded-xl p-4 text-center text-slate-500 text-xs">
        No audit log history yet. Workflow is in initial state.
      </div>
    );
  }

  const formatRole = (r: string) => {
    return r
      .split("_")
      .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
      .join(" ");
  };

  const actionBadge = (action: string) => {
    switch (action) {
      case "submit":
        return "bg-blue-500/10 text-blue-400 border-blue-500/20";
      case "approve_mc":
      case "approve_hod":
      case "approve_bos":
        return "bg-emerald-500/10 text-emerald-400 border-emerald-500/20";
      case "reject":
        return "bg-rose-500/10 text-rose-400 border-rose-500/20";
      case "request_changes":
        return "bg-amber-500/10 text-amber-400 border-amber-500/20";
      default:
        return "bg-slate-800 text-slate-400 border-slate-700";
    }
  };

  return (
    <div className="bg-slate-900 border border-slate-800 rounded-xl p-4 sm:p-6">
      <h4 className="text-sm font-semibold text-slate-300 mb-4 flex items-center justify-between">
        <span>Governance Audit Trail</span>
        <span className="text-xs font-normal text-slate-500">
          {logs.length} record{logs.length === 1 ? "" : "s"}
        </span>
      </h4>

      <div className="relative border-l border-slate-800 ml-3 space-y-6">
        {logs.map((log) => {
          const dateStr = new Date(log.created_at).toLocaleString();
          return (
            <div key={log.id} className="relative pl-6">
              {/* Bullet circle */}
              <div className="absolute -left-1.5 top-1.5 w-3 h-3 rounded-full bg-slate-700 border-2 border-slate-900" />

              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-1 mb-1">
                <div className="flex items-center gap-2">
                  <span
                    className={`text-[11px] px-2 py-0.5 rounded border uppercase tracking-wider font-semibold ${actionBadge(
                      log.action
                    )}`}
                  >
                    {log.action.replace("_", " ")}
                  </span>
                  <span className="text-xs text-slate-300 font-medium">
                    {log.from_state} → {log.to_state}
                  </span>
                </div>
                <span className="text-[11px] text-slate-500">{dateStr}</span>
              </div>

              <div className="text-xs text-slate-400 mt-1">
                <span className="text-slate-300 font-medium">{log.performed_by_email}</span>{" "}
                <span className="text-slate-500">({formatRole(log.performed_by_role)})</span>
              </div>

              {log.comments && (
                <div className="mt-2 text-xs bg-slate-950/80 border border-slate-800/80 rounded-lg p-2.5 text-slate-300 italic">
                  &ldquo;{log.comments}&rdquo;
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
