"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { api } from "@/lib/api";

interface AuditEntry {
  id: number;
  college_id: number | null;
  college_name: string;
  actor_email: string;
  action: string;
  entity_type: string;
  entity_id: string | null;
  severity: string;
  details: string | null;
  created_at: string | null;
}

interface NotificationEntry {
  id: number;
  channel: string;
  recipient: string;
  subject: string;
  delivery_status: string;
  provider_message: string | null;
  created_at: string | null;
}

export default function AuditPage() {
  const [logs, setLogs] = useState<AuditEntry[]>([]);
  const [notifications, setNotifications] = useState<NotificationEntry[]>([]);
  const [backupStatus, setBackupStatus] = useState<any>(null);
  const [filterSeverity, setFilterSeverity] = useState<string>("");
  const [searchTerm, setSearchTerm] = useState<string>("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [testRecipient, setTestRecipient] = useState("");
  const [sendingTest, setSendingTest] = useState(false);
  const [toast, setToast] = useState("");

  async function loadAll(sev = filterSeverity) {
    setLoading(true);
    setError("");
    try {
      const [auditRows, notifRows, bkup] = await Promise.all([
        api.listAuditLogs(sev || undefined),
        api.listNotificationLogs().catch(() => []),
        api.getBackupStatus ? api.getBackupStatus().catch(() => null) : Promise.resolve(null),
      ]);
      setLogs(Array.isArray(auditRows) ? auditRows : []);
      setNotifications(Array.isArray(notifRows) ? notifRows : []);
      setBackupStatus(bkup);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Failed to load audit logs (Super Admin access required).");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadAll();
  }, [filterSeverity]);

  async function handleSendTestNotification(e: React.FormEvent) {
    e.preventDefault();
    if (!testRecipient.trim()) return;
    setSendingTest(true);
    setToast("");
    setError("");
    try {
      const res = await api.sendTestNotification({ recipient: testRecipient.trim() });
      setToast(`Notification recorded (${res.delivery_status}): ${res.provider_message || res.recipient}`);
      setTestRecipient("");
      await loadAll();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Failed to dispatch test notification.");
    } finally {
      setSendingTest(false);
    }
  }

  function handleExportCsv() {
    const header = ["ID", "Timestamp", "Actor", "Action", "Entity", "Tenant", "Severity", "Details"];
    const rows = filteredLogs.map((l) => [
      l.id,
      l.created_at || "",
      l.actor_email,
      l.action,
      `${l.entity_type}${l.entity_id ? `:${l.entity_id}` : ""}`,
      l.college_name,
      l.severity,
      (l.details || "").replaceAll('"', '""'),
    ]);
    const csv = [header, ...rows].map((r) => r.map((v) => `"${v}"`).join(",")).join("\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "campuspulse-audit-logs.csv";
    a.click();
    URL.revokeObjectURL(url);
  }

  const filteredLogs = logs.filter((l) => {
    if (!searchTerm.trim()) return true;
    const q = searchTerm.toLowerCase();
    return (
      l.action.toLowerCase().includes(q) ||
      l.actor_email.toLowerCase().includes(q) ||
      l.college_name.toLowerCase().includes(q) ||
      (l.details || "").toLowerCase().includes(q)
    );
  });

  const severityCount = (sev: string) => logs.filter((l) => l.severity === sev).length;

  return (
    <div className="min-h-screen bg-[#f4f6fa] text-[#1e2432] p-6 md:p-10 relative overflow-hidden">
      <div className="max-w-7xl mx-auto space-y-6 relative z-10">
        <div className="flex items-center gap-3">
          <Link
            href="/colleges"
            className="text-xs font-semibold text-[#423A8E] hover:underline flex items-center gap-1"
          >
            ← Back to Command Center
          </Link>
        </div>

        <header className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-slate-200 pb-6">
          <div>
            <h1 className="text-3xl font-extrabold tracking-tight text-[#1e2432]">
              🔒 Live Security Audit Trail &amp; Outbox
            </h1>
            <p className="text-sm text-slate-500 mt-1">
              Real-time authentication events, tenant provisioning logs, notification delivery, and database health.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleExportCsv}
              className="px-4 py-2 rounded-xl text-xs font-bold bg-[#423A8E] text-white shadow-sm hover:bg-[#352e75]"
            >
              ⬇️ Export Audit CSV
            </button>
          </div>
        </header>

        {toast && (
          <div className="p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-bold">
            ✓ {toast}
          </div>
        )}
        {error && (
          <div className="p-3.5 rounded-xl bg-red-50 border border-red-200 text-red-700 text-xs font-semibold">
            {error}
          </div>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
          <div className="glass-card p-5 rounded-2xl border border-slate-200">
            <p className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider">Captured Events</p>
            <h3 className="text-2xl font-extrabold text-[#198754] mt-1">{logs.length}</h3>
            <p className="text-[10px] text-slate-500 mt-1">Persisted in audit_logs table</p>
          </div>
          <div className="glass-card p-5 rounded-2xl border border-slate-200">
            <p className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider">Security Alerts</p>
            <h3 className="text-2xl font-extrabold text-[#DC3545] mt-1">{severityCount("SECURITY")}</h3>
            <p className="text-[10px] text-slate-500 mt-1">Failed logins &amp; password resets</p>
          </div>
          <div className="glass-card p-5 rounded-2xl border border-slate-200">
            <p className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider">Notifications Outbox</p>
            <h3 className="text-2xl font-extrabold text-[#0D6EFD] mt-1">{notifications.length}</h3>
            <p className="text-[10px] text-slate-500 mt-1">Emails &amp; billing alerts recorded</p>
          </div>
          <div className="glass-card p-5 rounded-2xl border border-slate-200">
            <p className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider">Database Engine</p>
            <h3 className="text-lg font-extrabold text-[#423A8E] mt-1 uppercase">
              {backupStatus?.database_dialect || "postgresql"}
            </h3>
            <p className="text-[10px] text-slate-500 mt-1">
              {backupStatus?.smtp_configured ? "SMTP Connected" : "SMTP Outbox Mode"}
            </p>
          </div>
        </div>

        {/* Audit Events Table */}
        <div className="glass-panel p-6 md:p-8 rounded-3xl border border-slate-200 space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-200 pb-4">
            <div>
              <h2 className="text-lg font-bold text-[#1e2432]">Audit Event Ledger</h2>
              <p className="text-xs text-slate-500">Live records emitted across login, provisioning, and billing endpoints</p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <input
                type="text"
                placeholder="Filter action, actor, tenant..."
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                className="px-3 py-1.5 rounded-xl bg-slate-50 border border-slate-300 text-xs"
              />
              <select
                value={filterSeverity}
                onChange={(e) => setFilterSeverity(e.target.value)}
                className="px-3 py-1.5 rounded-xl bg-slate-50 border border-slate-300 text-xs font-bold"
              >
                <option value="">All Severities</option>
                <option value="INFO">INFO</option>
                <option value="SECURITY">SECURITY</option>
                <option value="WARNING">WARNING</option>
              </select>
            </div>
          </div>

          {loading ? (
            <div className="text-center py-8 text-xs text-slate-500">Loading audit events...</div>
          ) : filteredLogs.length === 0 ? (
            <div className="text-center py-8 text-xs text-slate-500">No matching audit events recorded yet.</div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-200 text-slate-500 uppercase tracking-wider">
                    <th className="py-3 px-3">Timestamp</th>
                    <th className="py-3 px-3">Actor</th>
                    <th className="py-3 px-3">Action</th>
                    <th className="py-3 px-3">Tenant</th>
                    <th className="py-3 px-3">Details</th>
                    <th className="py-3 px-3">Severity</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {filteredLogs.map((l) => (
                    <tr key={l.id} className="hover:bg-slate-50">
                      <td className="py-3 px-3 font-mono text-[11px] text-slate-500">
                        {l.created_at ? new Date(l.created_at).toLocaleString() : "-"}
                      </td>
                      <td className="py-3 px-3 font-semibold">{l.actor_email}</td>
                      <td className="py-3 px-3 font-mono font-bold text-[#423A8E]">{l.action}</td>
                      <td className="py-3 px-3">{l.college_name}</td>
                      <td className="py-3 px-3 text-slate-600">{l.details || "-"}</td>
                      <td className="py-3 px-3">
                        <span
                          className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase ${
                            l.severity === "SECURITY"
                              ? "bg-red-50 text-red-700 border border-red-200"
                              : l.severity === "WARNING"
                                ? "bg-amber-50 text-amber-800 border border-amber-200"
                                : "bg-emerald-50 text-emerald-700 border border-emerald-200"
                          }`}
                        >
                          {l.severity}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>

        {/* Notifications Test & Outbox Ledger */}
        <div className="glass-panel p-6 md:p-8 rounded-3xl border border-slate-200 space-y-5">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-slate-200 pb-4">
            <div>
              <h2 className="text-lg font-bold text-[#1e2432]">📧 Notifications &amp; Email Dispatch Outbox</h2>
              <p className="text-xs text-slate-500">
                Tracks password reset links, subscription notices, and SMTP test dispatches.
              </p>
            </div>
            <form onSubmit={handleSendTestNotification} className="flex items-center gap-2">
              <input
                type="email"
                required
                placeholder="admin@college.edu"
                value={testRecipient}
                onChange={(e) => setTestRecipient(e.target.value)}
                className="px-3 py-2 rounded-xl bg-slate-50 border border-slate-300 text-xs"
              />
              <button
                type="submit"
                disabled={sendingTest}
                className="px-4 py-2 rounded-xl text-xs font-bold bg-[#198754] text-white hover:bg-[#157347] disabled:opacity-60"
              >
                {sendingTest ? "Sending..." : "Send Test Email"}
              </button>
            </form>
          </div>

          {notifications.length === 0 ? (
            <p className="text-xs text-slate-500 py-4">No notifications recorded yet.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-200 text-slate-500 uppercase tracking-wider">
                    <th className="py-2.5 px-3">Recipient</th>
                    <th className="py-2.5 px-3">Subject</th>
                    <th className="py-2.5 px-3">Channel</th>
                    <th className="py-2.5 px-3">Status</th>
                    <th className="py-2.5 px-3">Gateway Notes</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {notifications.map((n) => (
                    <tr key={n.id}>
                      <td className="py-2.5 px-3 font-semibold">{n.recipient}</td>
                      <td className="py-2.5 px-3">{n.subject}</td>
                      <td className="py-2.5 px-3 font-mono">{n.channel}</td>
                      <td className="py-2.5 px-3">
                        <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-indigo-50 text-[#423A8E] border border-indigo-200">
                          {n.delivery_status}
                        </span>
                      </td>
                      <td className="py-2.5 px-3 text-slate-500">{n.provider_message || "-"}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
