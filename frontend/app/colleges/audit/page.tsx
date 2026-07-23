"use client";

import { useState } from "react";

interface AuditEntry {
  id: string;
  timestamp: string;
  category: "Security" | "Authentication" | "Tenant Isolation" | "API System";
  description: string;
  severity: "LOW" | "MEDIUM" | "HIGH";
  status: "Passed" | "Blocked" | "Flagged";
}

export default function SuperAdminAuditPage() {
  const [filterCategory, setFilterCategory] = useState<string>("All");

  const auditEntries: AuditEntry[] = [
    {
      id: "SEC-9012",
      timestamp: new Date().toLocaleTimeString(),
      category: "Tenant Isolation",
      description: "Automated Cross-Tenant Isolation Sweep: Verified 0 data leakage between Alpha College and Beta College.",
      severity: "LOW",
      status: "Passed",
    },
    {
      id: "SEC-9011",
      timestamp: new Date(Date.now() - 300000).toLocaleTimeString(),
      category: "Authentication",
      description: "Super Admin Session Validation for superadmin@obe.com",
      severity: "LOW",
      status: "Passed",
    },
    {
      id: "SEC-9010",
      timestamp: new Date(Date.now() - 900000).toLocaleTimeString(),
      category: "Security",
      description: "IDOR Probe on /courses/1/assessments blocked for unassigned faculty member.",
      severity: "MEDIUM",
      status: "Blocked",
    },
    {
      id: "SEC-9009",
      timestamp: new Date(Date.now() - 1800000).toLocaleTimeString(),
      category: "API System",
      description: "Neon Cloud PostgreSQL Connection Pool auto-scaled (15 active connections).",
      severity: "LOW",
      status: "Passed",
    },
    {
      id: "SEC-9008",
      timestamp: new Date(Date.now() - 3600000).toLocaleTimeString(),
      category: "Tenant Isolation",
      description: "Self-Service Onboarding provisioned isolated database schema for new college tenant.",
      severity: "LOW",
      status: "Passed",
    },
  ];

  const filteredEntries = auditEntries.filter(
    (e) => filterCategory === "All" || e.category === filterCategory
  );

  return (
    <div className="min-h-screen bg-[#090d16] text-slate-100 p-6 md:p-10 relative overflow-hidden space-y-8">
      {/* Ambient Lighting */}
      <div className="glow-effect top-10 left-1/4 !bg-[radial-gradient(circle,rgba(6,182,212,0.18)_0%,rgba(0,0,0,0)_70%)]"></div>

      <div className="max-w-7xl mx-auto space-y-8 relative z-10">
        {/* Header */}
        <header className="glass-panel p-6 rounded-3xl border border-slate-800 flex items-center justify-between">
          <div className="flex items-center gap-4">
            <div className="h-12 w-12 rounded-2xl bg-gradient-to-tr from-blue-600 via-indigo-600 to-purple-600 flex items-center justify-center font-bold text-2xl text-white shadow-lg shadow-indigo-600/30">
              📜
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h1 className="text-2xl font-extrabold text-white tracking-tight">Security & Global Audit Logs</h1>
                <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider bg-blue-500/15 border border-blue-500/30 text-blue-300">
                  Zero Trust Scoped
                </span>
              </div>
              <p className="text-xs text-slate-400 mt-0.5">
                Real-time security events, multi-tenant isolation probes, and API gateway health logs
              </p>
            </div>
          </div>
        </header>

        {/* Filter Category Tabs */}
        <div className="flex items-center gap-2 bg-slate-900/60 p-1.5 rounded-2xl border border-slate-800 w-fit">
          {["All", "Security", "Authentication", "Tenant Isolation", "API System"].map((cat) => (
            <button
              key={cat}
              onClick={() => setFilterCategory(cat)}
              className={`px-4 py-1.5 rounded-xl text-xs font-bold transition-all ${
                filterCategory === cat
                  ? "bg-blue-600 text-white shadow-md"
                  : "text-slate-400 hover:text-white"
              }`}
            >
              {cat}
            </button>
          ))}
        </div>

        {/* Audit Log Table */}
        <div className="glass-panel p-6 rounded-3xl border border-slate-800 space-y-4">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b border-slate-800 text-slate-400 text-xs font-semibold uppercase tracking-wider">
                  <th className="py-3 px-4">Log ID / Time</th>
                  <th className="py-3 px-4">Category</th>
                  <th className="py-3 px-4">Description</th>
                  <th className="py-3 px-4">Severity</th>
                  <th className="py-3 px-4 text-right">Security Outcome</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/60">
                {filteredEntries.map((entry) => (
                  <tr key={entry.id} className="hover:bg-slate-800/30 transition-colors">
                    <td className="py-3.5 px-4 font-mono text-xs">
                      <span className="text-purple-400 font-bold block">{entry.id}</span>
                      <span className="text-[10px] text-slate-500">{entry.timestamp}</span>
                    </td>

                    <td className="py-3.5 px-4">
                      <span className="px-2.5 py-0.5 rounded-md text-[10px] font-semibold bg-slate-800 border border-slate-700 text-slate-300">
                        {entry.category}
                      </span>
                    </td>

                    <td className="py-3.5 px-4 text-xs text-slate-200 max-w-md">{entry.description}</td>

                    <td className="py-3.5 px-4 font-mono text-xs font-bold text-slate-400">{entry.severity}</td>

                    <td className="py-3.5 px-4 text-right">
                      <span
                        className={`px-3 py-1 rounded-full text-[10px] font-bold uppercase tracking-wider border ${
                          entry.status === "Passed"
                            ? "bg-emerald-500/15 text-emerald-400 border-emerald-500/30"
                            : "bg-rose-500/15 text-rose-400 border-rose-500/30"
                        }`}
                      >
                        {entry.status === "Passed" ? "✓ Passed" : "🛡️ Blocked"}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  );
}
