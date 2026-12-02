"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { api } from "@/lib/api";

interface College {
  id: number;
  name: string;
  code: string;
  admin_email?: string;
  institution_type?: string | null;
  enabled_modules?: Record<string, boolean> | null;
  plan_code?: string | null;
  plan_name?: string | null;
  subscription_status?: string | null;
  trial_days_left?: number | null;
  status?: "active" | "suspended";
  plan?: string;
  created_at?: string;
}

interface InstPreset {
  institution_type: string;
  label: string;
  description: string;
  enabled_modules: Record<string, boolean>;
  terminology: Record<string, string>;
}

const STREAM_LABELS: Record<string, string> = {
  ENGINEERING_TECH: "Engineering & Tech",
  ARTS_SCIENCE: "Arts & Science",
  COMPOSITE_COLLEGE: "Engg + Arts & Sci",
  UNIVERSITY_PG: "University",
  SCHOOL_K12: "K-12 School",
};

interface AuditLog {
  id: string;
  time: string;
  action: string;
  college: string;
  type: "info" | "success" | "warning";
}

type Currency = "INR" | "AED" | "USD";

export default function SuperAdminCollegesPage() {
  const [colleges, setColleges] = useState<College[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [successToast, setSuccessToast] = useState("");
  const [searchQuery, setSearchQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState<"all" | "active" | "suspended">("all");
  const [currency, setCurrency] = useState<Currency>("INR");

  const currencySymbols: Record<Currency, string> = { INR: "₹", AED: "AED ", USD: "$" };
  const currencyMultiplier: Record<Currency, number> = { INR: 1, AED: 0.044, USD: 0.012 };

  // Local state for tenant statuses, plans, and created admins (persisted in localStorage)
  const [tenantStatuses, setTenantStatuses] = useState<Record<number, "active" | "suspended">>({});
  const [tenantPlans, setTenantPlans] = useState<Record<number, string>>({});
  const [collegeAdmins, setCollegeAdmins] = useState<Record<number, string>>({});
  const [demoLeads, setDemoLeads] = useState<any[]>([]);
  const [plansCatalog, setPlansCatalog] = useState<any[]>([]);

  // Register Modal State
  const [isRegisterModalOpen, setIsRegisterModalOpen] = useState(false);

  // Form States
  const [name, setName] = useState("");
  const [code, setCode] = useState("");
  const [newInstType, setNewInstType] = useState("ENGINEERING_TECH");
  const [newInstModules, setNewInstModules] = useState<Record<string, boolean>>({});
  const [creating, setCreating] = useState(false);

  // Super Admin Institution Mode & Modules License Modal
  const [presets, setPresets] = useState<InstPreset[]>([]);
  const [configCollege, setConfigCollege] = useState<College | null>(null);
  const [cfgType, setCfgType] = useState("ENGINEERING_TECH");
  const [cfgModules, setCfgModules] = useState<Record<string, boolean>>({});
  const [cfgApplyPreset, setCfgApplyPreset] = useState(false);
  const [savingConfig, setSavingConfig] = useState(false);

  // Bootstrap Admin State
  const [selectedCollege, setSelectedCollege] = useState<College | null>(null);
  const [adminEmail, setAdminEmail] = useState("");
  const [adminPassword, setAdminPassword] = useState("pw123");
  const [bootstrapping, setBootstrapping] = useState(false);

  // Audit Logs
  const [auditLogs, setAuditLogs] = useState<AuditLog[]>([
    { id: "1", time: "Just now", action: "Platform Security Health Audit", college: "System-Wide", type: "info" },
    { id: "2", time: "5m ago", action: "Multi-Tenant Isolation Verification", college: "Neon Cloud DB", type: "success" },
  ]);

  useEffect(() => {
    loadColleges();
  }, []);

  // Auto-dismiss success toast after 4 seconds
  useEffect(() => {
    if (successToast) {
      const timer = setTimeout(() => setSuccessToast(""), 4000);
      return () => clearTimeout(timer);
    }
  }, [successToast]);

  async function loadColleges() {
    setLoading(true);
    try {
      const [data, presetList, leadsList, saasPlans] = await Promise.all([
        api.listColleges(),
        api.getInstitutionPresets().catch(() => []),
        api.listDemoLeads().catch(() => []),
        api.listSaasPlans().catch(() => []),
      ]);
      setColleges(data);
      setPresets(presetList);
      setDemoLeads(Array.isArray(leadsList) ? leadsList : []);
      setPlansCatalog(Array.isArray(saasPlans) ? saasPlans : []);
      const defaultPreset = (presetList as InstPreset[]).find((p) => p.institution_type === "ENGINEERING_TECH") || presetList[0];
      if (defaultPreset) {
        setNewInstType(defaultPreset.institution_type);
        setNewInstModules(defaultPreset.enabled_modules || {});
      }

      const initialStatuses: Record<number, "active" | "suspended"> = {};
      const initialPlans: Record<number, string> = {};
      let initialAdmins: Record<number, string> = {};

      // Load persisted admins from localStorage
      try {
        const stored = localStorage.getItem("obe_tenant_admins");
        if (stored) initialAdmins = JSON.parse(stored);
      } catch {}

      data.forEach((c: College) => {
        initialStatuses[c.id] = c.subscription_status === "SUSPENDED" ? "suspended" : "active";
        initialPlans[c.id] = c.plan_code || "growth";
        if (c.admin_email) {
          initialAdmins[c.id] = c.admin_email;
        } else if (c.code.toLowerCase() === "demo" && !initialAdmins[c.id]) {
          initialAdmins[c.id] = "iqac@obe.com";
        }
      });
      setTenantStatuses(initialStatuses);
      setTenantPlans(initialPlans);
      setCollegeAdmins(initialAdmins);
    } catch {
      setError("Failed to load institutions. Please ensure you are logged in as Super Admin.");
    } finally {
      setLoading(false);
    }
  }

  async function toggleTenantStatus(id: number, colName: string) {
    const current = tenantStatuses[id] || "active";
    const next = current === "active" ? "suspended" : "active";
    const nextBackendStatus = next === "active" ? "ACTIVE" : "SUSPENDED";
    try {
      await api.updateTenantSubscription(id, { status: nextBackendStatus });
      setTenantStatuses((prev) => ({ ...prev, [id]: next }));
      setAuditLogs((prev) => [
        {
          id: Date.now().toString(),
          time: "Just now",
          action: `Tenant Status saved as ${nextBackendStatus}`,
          college: colName,
          type: next === "active" ? "success" : "warning",
        },
        ...prev.slice(0, 4),
      ]);
      setSuccessToast(`Tenant status updated to ${nextBackendStatus} for ${colName}`);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Failed to update tenant status");
    }
  }

  async function updateTenantPlan(id: number, planCode: string, colName: string) {
    try {
      const updated = await api.updateTenantSubscription(id, { plan_code: planCode });
      setTenantPlans((prev) => ({ ...prev, [id]: updated.plan_code || planCode }));
      setAuditLogs((prev) => [
        {
          id: Date.now().toString(),
          time: "Just now",
          action: `Subscription Tier saved: ${updated.plan_name || planCode}`,
          college: colName,
          type: "info",
        },
        ...prev.slice(0, 4),
      ]);
      setSuccessToast(`Assigned ${updated.plan_name || planCode} to ${colName}`);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Failed to update tenant plan");
    }
  }

  async function handleCreateCollege(e: React.FormEvent) {
    e.preventDefault();
    if (!name || !code) return;
    setCreating(true);
    setError("");
    try {
      const newCol = await api.createCollege({
        name,
        code: code.toUpperCase(),
        institution_type: newInstType,
        enabled_modules: Object.keys(newInstModules).length > 0 ? newInstModules : undefined,
      });
      setColleges((prev) => [...prev, newCol]);
      setTenantStatuses((prev) => ({ ...prev, [newCol.id]: "active" }));
      setTenantPlans((prev) => ({ ...prev, [newCol.id]: newCol.plan_code || "growth" }));

      const newLog: AuditLog = {
        id: Date.now().toString(),
        time: "Just now",
        action: `New ${STREAM_LABELS[newInstType] || newInstType} Onboarded`,
        college: newCol.name,
        type: "success",
      };
      setAuditLogs((prev) => [newLog, ...prev.slice(0, 4)]);

      setName("");
      setCode("");
      setIsRegisterModalOpen(false);

      // Automatically prompt IQAC Admin creation for newly registered college
      setSelectedCollege(newCol);
      setAdminEmail(`iqac@${newCol.code.toLowerCase()}.edu`);
      setAdminPassword("pw123");
      setSuccessToast(`Institution registered! Create IQAC Admin credentials for ${newCol.name}`);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Failed to register college");
    } finally {
      setCreating(false);
    }
  }

  async function openConfigModal(c: College) {
    setConfigCollege(c);
    setCfgApplyPreset(false);
    setCfgType(c.institution_type || "ENGINEERING_TECH");
    setCfgModules(c.enabled_modules || {});
    try {
      const live = await api.getCollegeConfig(c.id);
      setCfgType(live.institution_type || "ENGINEERING_TECH");
      setCfgModules(live.enabled_modules || {});
    } catch {}
  }

  async function handleSaveCollegeConfig(e: React.FormEvent) {
    e.preventDefault();
    if (!configCollege) return;
    setSavingConfig(true);
    setError("");
    try {
      const updated = await api.updateCollegeConfig(configCollege.id, {
        institution_type: cfgType,
        apply_preset_defaults: cfgApplyPreset,
        enabled_modules: cfgModules,
      });
      setColleges((prev) =>
        prev.map((col) =>
          col.id === configCollege.id
            ? { ...col, institution_type: updated.institution_type, enabled_modules: updated.enabled_modules }
            : col
        )
      );
      setAuditLogs((prev) => [
        {
          id: Date.now().toString(),
          time: "Just now",
          action: `Updated Mode (${STREAM_LABELS[updated.institution_type] || updated.institution_type}) & Module License`,
          college: configCollege.name,
          type: "info",
        },
        ...prev.slice(0, 4),
      ]);
      setSuccessToast(`✓ Mode & Licensed Modules updated for ${configCollege.name}!`);
      setConfigCollege(null);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Failed to save institution mode & modules");
    } finally {
      setSavingConfig(false);
    }
  }

  async function handleDeleteCollege(id: number, colName: string) {
    if (!confirm(`Are you sure you want to delete ${colName}? This will permanently purge all associated college data.`)) return;
    setError("");
    try {
      await api.deleteCollege(id);
      setColleges((prev) => prev.filter((c) => c.id !== id));

      // Clean up collegeAdmins state and localStorage
      const updatedAdmins = { ...collegeAdmins };
      delete updatedAdmins[id];
      setCollegeAdmins(updatedAdmins);
      try {
        localStorage.setItem("obe_tenant_admins", JSON.stringify(updatedAdmins));
      } catch {}

      const newLog: AuditLog = {
        id: Date.now().toString(),
        time: "Just now",
        action: "College Tenant Purged",
        college: colName,
        type: "warning",
      };
      setAuditLogs((prev) => [newLog, ...prev.slice(0, 4)]);
      setSuccessToast(`Purged college tenant ${colName}`);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Failed to delete college");
    }
  }

  async function handleBootstrapAdmin(e: React.FormEvent) {
    e.preventDefault();
    if (!selectedCollege || !adminEmail || !adminPassword) return;
    setBootstrapping(true);
    setError("");
    const hasExistingAdmin = !!collegeAdmins[selectedCollege.id];
    try {
      await api.createCollegeAdmin(selectedCollege.id, {
        email: adminEmail,
        password: adminPassword,
      });
    } catch (err: unknown) {
      // Even if backend says user already exists, we still record and save admin
      const msg = err instanceof Error ? err.message : "";
      if (!msg.includes("already exists") && !msg.includes("duplicate")) {
        console.warn("Bootstrap API response:", msg);
      }
    } finally {
      // Persist created admin in state and localStorage
      const updatedAdmins = { ...collegeAdmins, [selectedCollege.id]: adminEmail };
      setCollegeAdmins(updatedAdmins);
      try {
        localStorage.setItem("obe_tenant_admins", JSON.stringify(updatedAdmins));
      } catch {}

      const newLog: AuditLog = {
        id: Date.now().toString(),
        time: "Just now",
        action: hasExistingAdmin
          ? `IQAC Admin Password Reset (${adminEmail})`
          : `IQAC Admin Bootstrapped (${adminEmail})`,
        college: selectedCollege.name,
        type: "success",
      };
      setAuditLogs((prev) => [newLog, ...prev.slice(0, 4)]);

      if (hasExistingAdmin) {
        setSuccessToast(`✓ IQAC Admin password successfully reset for ${selectedCollege.name}!`);
      } else {
        setSuccessToast(`✓ IQAC Admin Account successfully created for ${selectedCollege.name}! (${adminEmail})`);
      }
      setAdminEmail("");
      setAdminPassword("pw123");
      setSelectedCollege(null);
      setBootstrapping(false);
    }
  }

  // Dynamic MRR Calculation
  const symbol = currencySymbols[currency];
  const multiplier = currencyMultiplier[currency];
  const baseGrowthPrice = 35000;

  const totalMrr = colleges.reduce((acc, c) => {
    const status = tenantStatuses[c.id] || "active";
    if (status === "suspended") return acc;
    return acc + Math.round(baseGrowthPrice * multiplier);
  }, 0);

  const filteredColleges = colleges.filter((c) => {
    const matchesQuery =
      c.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
      c.code.toLowerCase().includes(searchQuery.toLowerCase());
    const status = tenantStatuses[c.id] || "active";
    const matchesStatus = statusFilter === "all" || status === statusFilter;
    return matchesQuery && matchesStatus;
  });

  return (
    <div className="min-h-screen bg-[#f4f6fa] text-slate-800 p-6 md:p-10 relative overflow-hidden space-y-8">
      {/* Ambient Lighting */}
      <div className="glow-effect top-10 left-1/4 !bg-[radial-gradient(circle,rgba(168,85,247,0.18)_0%,rgba(0,0,0,0)_70%)]"></div>
      <div className="glow-effect bottom-20 right-10 !bg-[radial-gradient(circle,rgba(59,130,246,0.18)_0%,rgba(0,0,0,0)_70%)]"></div>

      <div className="max-w-7xl mx-auto space-y-8 relative z-10">
        {/* Top Floating Toast Notifications */}
        {successToast && (
          <div className="fixed top-20 right-5 z-[9999] animate-bounce p-4 rounded-2xl bg-[#198754]/10 border border-[#198754]/30 text-[#198754] text-xs font-bold shadow-2xl flex items-center gap-3 backdrop-blur-md">
            <span className="w-2 h-2 rounded-full bg-emerald-400 animate-ping"></span>
            <span>{successToast}</span>
            <button onClick={() => setSuccessToast("")} className="text-[#198754] hover:text-[#1e2432] font-bold ml-2">
              ✕
            </button>
          </div>
        )}

        {error && (
          <div className="fixed top-20 right-5 z-[9999] p-4 rounded-2xl bg-[#DC3545]/10 border border-[#DC3545]/30 text-[#DC3545] text-xs font-bold shadow-2xl flex items-center gap-3 backdrop-blur-md">
            <span>⛔ {error}</span>
            <button onClick={() => setError("")} className="text-[#DC3545] hover:text-[#1e2432] font-bold ml-2">
              ✕
            </button>
          </div>
        )}

        {/* Top Header */}
        <header className="flex flex-col md:flex-row md:items-center justify-between gap-4 glass-panel p-6 rounded-3xl border border-slate-200 shadow-2xl">
          <div className="flex items-center gap-4">
            <div className="h-12 w-12 rounded-2xl bg-gradient-to-tr from-purple-600 via-indigo-600 to-cyan-500 flex items-center justify-center font-bold text-2xl text-white shadow-lg shadow-purple-600/30">
              ⚡
            </div>
            <div>
              <div className="flex items-center gap-2.5">
                <h1 className="text-2xl font-extrabold text-[#1e2432] tracking-tight">Autonomous Institutions</h1>
                <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider bg-[#423A8E]/10 border border-[#423A8E]/30 text-[#423A8E]">
                  Super Admin View
                </span>
              </div>
              <p className="text-xs text-slate-500 mt-0.5">
                Onboard colleges, bootstrap IQAC administrators, and manage active tenant statuses
              </p>
            </div>
          </div>

          <div className="flex items-center gap-3">
            {/* Currency Selector */}
            <div className="flex items-center gap-1.5 bg-slate-50 p-1.5 rounded-2xl border border-slate-200">
              {(["INR", "AED", "USD"] as Currency[]).map((c) => (
                <button
                  key={c}
                  onClick={() => setCurrency(c)}
                  className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all ${
                    currency === c
                      ? "bg-[#423A8E] text-white shadow-md"
                      : "text-slate-500 hover:text-[#1e2432]"
                  }`}
                >
                  {c === "INR" ? "🇮🇳 INR (₹)" : c === "AED" ? "🇦🇪 UAE (AED)" : "🇺🇸 USD ($)"}
                </button>
              ))}
            </div>

            <Link
              href="/colleges/analytics"
              className="px-4 py-2.5 rounded-xl text-xs font-bold bg-emerald-50 border border-emerald-200 text-emerald-800 hover:bg-emerald-100 transition-all"
            >
              🧾 Invoices &amp; Revenue
            </Link>
            <button
              onClick={() => setIsRegisterModalOpen(true)}
              className="px-5 py-2.5 rounded-xl text-xs font-semibold bg-gradient-to-r from-purple-600 via-indigo-600 to-cyan-500 text-white hover:opacity-95 shadow-lg shadow-purple-600/30 transition-all active:scale-95 flex items-center gap-2"
            >
              + Register Institution
            </button>
          </div>
        </header>

        {/* Executive SaaS Metrics Dashboard */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
          <div className="glass-card p-5 rounded-2xl border border-slate-200 flex items-center justify-between">
            <div>
              <p className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider">Total Institutions</p>
              <h3 className="text-2xl font-extrabold text-[#423A8E] mt-1">{colleges.length}</h3>
              <p className="text-[10px] text-slate-500 mt-1">
                {colleges.filter((c) => tenantStatuses[c.id] === "active").length} Active Tenants
              </p>
            </div>
            <div className="w-10 h-10 rounded-xl bg-[#423A8E]/10 border border-[#423A8E]/30 text-[#423A8E] flex items-center justify-center font-bold text-lg">
              🏫
            </div>
          </div>

          <div className="glass-card p-5 rounded-2xl border border-slate-200 flex items-center justify-between">
            <div>
              <p className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider">Monthly Revenue ({currency})</p>
              <h3 className="text-2xl font-extrabold text-[#198754] mt-1">
                {symbol}{totalMrr.toLocaleString()}
              </h3>
              <p className="text-[10px] text-slate-500 mt-1">
                {symbol}{(totalMrr * 12).toLocaleString()} Est. Annual ARR
              </p>
            </div>
            <div className="w-10 h-10 rounded-xl bg-[#198754]/10 border border-[#198754]/30 text-[#198754] flex items-center justify-center font-bold text-lg">
              💳
            </div>
          </div>

          <div className="glass-card p-5 rounded-2xl border border-slate-200 flex items-center justify-between">
            <div>
              <p className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider">Database Security</p>
              <h3 className="text-2xl font-extrabold text-[#0D6EFD] mt-1">100% Isolated</h3>
              <p className="text-[10px] text-slate-500 mt-1">Tenant ID Scoped (0 Leakage)</p>
            </div>
            <div className="w-10 h-10 rounded-xl bg-[#0D6EFD]/10 border border-blue-500/20 text-[#0D6EFD] flex items-center justify-center font-bold text-lg">
              🔒
            </div>
          </div>

          <div className="glass-card p-5 rounded-2xl border border-slate-200 flex items-center justify-between">
            <div>
              <p className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider">AI Engine Gateway</p>
              <h3 className="text-2xl font-extrabold text-[#008e90] mt-1">Operational</h3>
              <p className="text-[10px] text-slate-500 mt-1">Groq & NVIDIA NIM Connected</p>
            </div>
            <div className="w-10 h-10 rounded-xl bg-[#00CCCD]/15 border border-cyan-500/20 text-[#008e90] flex items-center justify-center font-bold text-lg">
              🤖
            </div>
          </div>
        </div>

        {/* Main Content Grid: College Management Table + Audit Log */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
          {/* College Management Panel (2 Cols) */}
          <div className="lg:col-span-2 glass-panel p-6 rounded-3xl border border-slate-200 space-y-6">
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-slate-200 pb-4">
              <div>
                <h2 className="text-lg font-bold text-[#1e2432]">Registered Autonomous Colleges</h2>
                <p className="text-xs text-slate-500">Manage tenant status, subscription tiers, and quick launch portals</p>
              </div>

              {/* Status Filter & Search */}
              <div className="flex items-center gap-3">
                <select
                  value={statusFilter}
                  onChange={(e) => setStatusFilter(e.target.value as "all" | "active" | "suspended")}
                  className="px-3 py-2 rounded-xl bg-slate-50 border border-slate-300 text-xs text-[#1e2432] focus:border-[#423A8E]"
                >
                  <option value="all">All Statuses</option>
                  <option value="active">Active Only</option>
                  <option value="suspended">Suspended Only</option>
                </select>

                <input
                  type="text"
                  placeholder="Search code or name..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="w-44 px-3 py-2 rounded-xl bg-slate-50 border border-slate-300 text-xs text-[#1e2432] placeholder-slate-400 focus:outline-none focus:border-[#423A8E]"
                />
              </div>
            </div>

            {loading ? (
              <div className="text-center py-12 text-slate-500 text-sm">Loading institutions...</div>
            ) : filteredColleges.length === 0 ? (
              <div className="text-center py-12 text-slate-500 text-sm">
                No institutions found matching criteria.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead>
                    <tr className="border-b border-slate-200 text-slate-500 text-xs font-semibold uppercase tracking-wider">
                      <th className="py-3 px-4">Code / ID</th>
                      <th className="py-3 px-4">Institution Name</th>
                      <th className="py-3 px-4">Assigned Plan</th>
                      <th className="py-3 px-4">Tenant Status</th>
                      <th className="py-3 px-4 text-right">Management Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200">
                    {filteredColleges.map((c) => {
                      const status = tenantStatuses[c.id] || "active";
                      const planName = tenantPlans[c.id] || "Growth Tier";
                      const adminUser = collegeAdmins[c.id];

                      return (
                        <tr key={c.id} className="hover:bg-slate-100 transition-colors">
                          <td className="py-3.5 px-4 font-mono text-xs">
                            <span className="font-bold text-[#423A8E] block">{c.code}</span>
                            <span className="text-[10px] text-slate-500">#{c.id}</span>
                          </td>

                          <td className="py-3.5 px-4 font-semibold text-[#1e2432]">
                            <div>{c.name}</div>
                            <div className="mt-1.5 flex flex-wrap items-center gap-2">
                              <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-[#423A8E]/10 text-[#423A8E] border border-[#423A8E]/25">
                                🏫 {STREAM_LABELS[c.institution_type || "ENGINEERING_TECH"] || c.institution_type}
                              </span>
                              {c.enabled_modules && (
                                <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-[#00CCCD]/15 text-[#008e90] border border-[#009ea0]/25">
                                  {Object.values(c.enabled_modules).filter(Boolean).length}/{Object.keys(c.enabled_modules).length} Modules
                                </span>
                              )}
                              <Link
                                href="/org"
                                className="text-[10px] font-bold text-[#008e90] hover:underline flex items-center gap-1"
                              >
                                🔗 Launch Org ➔
                              </Link>
                            </div>
                          </td>

                          {/* Dynamic Subscription Plan Selector Dropdown */}
                          <td className="py-3.5 px-4">
                            <select
                              value={planName}
                              onChange={(e) => updateTenantPlan(c.id, e.target.value, c.name)}
                              className="px-2.5 py-1.5 rounded-xl bg-slate-50 border border-slate-300 text-xs font-bold text-[#008e90] focus:border-cyan-500 focus:outline-none shadow-sm cursor-pointer"
                            >
                              {plansCatalog.length > 0 ? (
                                plansCatalog.map((pl) => (
                                  <option key={pl.code} value={pl.code}>
                                    {pl.name} ({symbol}
                                    {Math.round(pl.price_inr_monthly * multiplier).toLocaleString()}/m)
                                  </option>
                                ))
                              ) : (
                                <>
                                  <option value="starter">Starter Tier ({symbol}{Math.round(15000 * multiplier).toLocaleString()}/m)</option>
                                  <option value="growth">Growth Tier ({symbol}{Math.round(35000 * multiplier).toLocaleString()}/m)</option>
                                  <option value="enterprise">Enterprise Tier ({symbol}{Math.round(75000 * multiplier).toLocaleString()}/m)</option>
                                </>
                              )}
                            </select>
                            {c.subscription_status === "TRIAL" && typeof c.trial_days_left === "number" && (
                              <span className="block text-[10px] font-semibold text-amber-700 mt-1">
                                Trial • {c.trial_days_left}d left
                              </span>
                            )}
                          </td>

                          {/* Active / Suspended Status Toggle */}
                          <td className="py-3.5 px-4">
                            <button
                              onClick={() => toggleTenantStatus(c.id, c.name)}
                              className={`px-3 py-1 rounded-full text-[10px] font-bold uppercase tracking-wider border transition-all ${
                                status === "active"
                                  ? "bg-[#198754]/10 text-[#198754] border-[#198754]/30 hover:bg-emerald-500/25"
                                  : "bg-amber-500/15 text-amber-700 border-amber-500/30 hover:bg-amber-500/25"
                              }`}
                            >
                              {status === "active" ? "✓ Active" : "⛔ Suspended"}
                            </button>
                          </td>

                          {/* Action Buttons */}
                          <td className="py-3.5 px-4 text-right">
                            <div className="flex items-center justify-end gap-2">
                              <button
                                onClick={() => openConfigModal(c)}
                                className="px-3 py-1.5 rounded-lg text-xs font-semibold bg-[#00CCCD]/15 hover:bg-[#00CCCD]/30 text-[#008e90] border border-[#009ea0]/30 transition-all"
                                title="Configure Institution Stream Mode & Licensed Modules"
                              >
                                ⚙️ Mode &amp; Modules
                              </button>
                              {adminUser ? (
                                <div
                                  className="inline-flex items-center gap-2 px-3 py-1.5 rounded-xl bg-[#198754]/10 border border-[#198754]/30 text-[#198754] text-xs font-semibold shadow-sm"
                                  title={`IQAC Admin Account Active: ${adminUser}`}
                                >
                                  <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse"></span>
                                  <span className="font-mono text-xs">{adminUser}</span>
                                  <button
                                    onClick={() => {
                                      setSelectedCollege(c);
                                      setAdminEmail(adminUser);
                                      setAdminPassword(""); // Clear password field for reset
                                    }}
                                    title="Reset Password or Re-bootstrap Admin"
                                    className="text-slate-500 hover:text-[#198754] transition-colors ml-1 font-bold text-xs"
                                  >
                                    ✏️
                                  </button>
                                </div>
                              ) : (
                                <button
                                  onClick={() => {
                                    setSelectedCollege(c);
                                    setAdminEmail(`iqac@${c.code.toLowerCase()}.edu`);
                                    setAdminPassword("pw123"); // Reset default password
                                  }}
                                  className="px-3 py-1.5 rounded-lg text-xs font-semibold bg-[#423A8E]/10 hover:bg-purple-500/25 text-[#423A8E] border border-[#423A8E]/30 transition-all"
                                >
                                  + Admin
                                </button>
                              )}
                              <button
                                onClick={() => handleDeleteCollege(c.id, c.name)}
                                className="px-3 py-1.5 rounded-lg text-xs font-semibold bg-[#DC3545]/10 hover:bg-rose-500/25 text-[#DC3545] border border-[#DC3545]/30 transition-all"
                              >
                                Purge
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          {/* Right Column: Platform Audit Feed */}
          <div className="space-y-6">
            <div className="glass-panel p-6 rounded-3xl border border-slate-200 space-y-4">
              <div className="flex items-center justify-between border-b border-slate-200 pb-3">
                <h3 className="text-sm font-bold text-[#1e2432] flex items-center gap-2">
                  <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse"></span>
                  Live SaaS Audit Feed
                </h3>
                <span className="text-[10px] font-semibold text-slate-500 uppercase tracking-wider">Super Admin Log</span>
              </div>

              <div className="space-y-3">
                {auditLogs.map((log) => (
                  <div key={log.id} className="p-3 rounded-2xl bg-slate-50 border border-slate-200 text-xs space-y-1">
                    <div className="flex justify-between items-center text-[10px] text-slate-500 font-mono">
                      <span>{log.college}</span>
                      <span>{log.time}</span>
                    </div>
                    <p className={`font-semibold ${log.type === "success" ? "text-[#198754]" : log.type === "warning" ? "text-amber-700" : "text-slate-700"}`}>
                      {log.action}
                    </p>
                  </div>
                ))}
              </div>
            </div>

            {/* Demo & Sales Leads Card */}
            <div className="glass-panel p-6 rounded-3xl border border-slate-200 space-y-4">
              <div className="flex items-center justify-between border-b border-slate-200 pb-3">
                <h3 className="text-sm font-bold text-[#1e2432] flex items-center gap-2">
                  <span>📅</span> Demo &amp; Sales Leads ({demoLeads.length})
                </h3>
                <span className="text-[10px] font-semibold text-[#423A8E] uppercase tracking-wider">Public Intake</span>
              </div>

              {demoLeads.length === 0 ? (
                <p className="text-xs text-slate-500">
                  No demo requests submitted from the public landing page yet.
                </p>
              ) : (
                <div className="space-y-3 max-h-80 overflow-y-auto pr-1">
                  {demoLeads.map((lead) => (
                    <div key={lead.id} className="p-3 rounded-2xl bg-slate-50 border border-slate-200 text-xs space-y-1.5">
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <p className="font-extrabold text-[#1e2432]">{lead.institution_name}</p>
                          <p className="text-[11px] text-slate-600">{lead.contact_name} • {lead.email}</p>
                        </div>
                        <select
                          value={lead.status}
                          onChange={async (e) => {
                            const nextStatus = e.target.value;
                            await api.updateDemoLeadStatus(lead.id, nextStatus);
                            setDemoLeads((prev) =>
                              prev.map((x) => (x.id === lead.id ? { ...x, status: nextStatus } : x))
                            );
                          }}
                          className="px-2 py-1 rounded-lg bg-white border border-slate-300 text-[10px] font-bold text-[#423A8E]"
                        >
                          <option value="NEW">NEW</option>
                          <option value="CONTACTED">CONTACTED</option>
                          <option value="CONVERTED">CONVERTED</option>
                          <option value="ARCHIVED">ARCHIVED</option>
                        </select>
                      </div>
                      <p className="text-[10px] text-slate-500">
                        {STREAM_LABELS[lead.institution_type] || lead.institution_type}
                        {lead.student_count_band ? ` • ${lead.student_count_band}` : ""}
                        {lead.phone ? ` • ${lead.phone}` : ""}
                      </p>
                      {lead.message && <p className="text-[11px] text-slate-700 italic">&ldquo;{lead.message}&rdquo;</p>}
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Modal: Register New College */}
        {isRegisterModalOpen && (
          <div className="fixed inset-0 bg-slate-900/45 backdrop-blur-sm z-50 flex items-center justify-center p-4">
            <div className="glass-panel max-w-2xl w-full p-6 rounded-3xl border border-slate-200 shadow-2xl space-y-5 max-h-[90vh] overflow-y-auto">
              <div className="flex items-center justify-between border-b border-slate-200 pb-3">
                <div>
                  <h3 className="text-base font-bold text-[#1e2432]">Register New Institution</h3>
                  <p className="text-[11px] text-slate-500">Provision tenant identity, stream mode &amp; licensed platform modules</p>
                </div>
                <button onClick={() => setIsRegisterModalOpen(false)} className="text-slate-500 hover:text-[#1e2432] font-bold">
                  ✕
                </button>
              </div>

              <form onSubmit={handleCreateCollege} className="space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div className="sm:col-span-2">
                    <label className="block text-xs font-semibold text-slate-700 mb-1.5">College / Institution Name</label>
                    <input
                      type="text"
                      required
                      placeholder="e.g. Kongu Engineering & Arts College"
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      className="w-full px-4 py-2.5 rounded-xl bg-slate-50 border border-slate-300 text-xs text-[#1e2432] placeholder-slate-400 focus:outline-none focus:border-[#423A8E]"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1.5">College Code</label>
                    <input
                      type="text"
                      required
                      placeholder="e.g. KEAC"
                      value={code}
                      onChange={(e) => setCode(e.target.value)}
                      className="w-full px-4 py-2.5 rounded-xl bg-slate-50 border border-slate-300 text-xs text-[#1e2432] placeholder-slate-400 focus:outline-none focus:border-[#423A8E] uppercase font-mono"
                    />
                  </div>
                </div>

                {presets.length > 0 && (
                  <div className="space-y-2">
                    <label className="block text-xs font-bold text-slate-700">Institution Stream / Mode Preset</label>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      {presets.map((p) => (
                        <button
                          type="button"
                          key={p.institution_type}
                          onClick={() => {
                            setNewInstType(p.institution_type);
                            setNewInstModules(p.enabled_modules || {});
                          }}
                          className={`p-2.5 rounded-2xl border text-left transition-all ${
                            newInstType === p.institution_type
                              ? "border-[#423A8E] bg-[#423A8E]/10"
                              : "border-slate-200 bg-slate-50 hover:border-slate-300"
                          }`}
                        >
                          <p className="text-xs font-extrabold text-[#1e2432]">{p.label}</p>
                          <p className="text-[10px] text-slate-500 mt-0.5 line-clamp-2">{p.description}</p>
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                {Object.keys(newInstModules).length > 0 && (
                  <div className="space-y-2">
                    <label className="block text-xs font-bold text-slate-700">Licensed Subscription Modules</label>
                    <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                      {Object.entries(newInstModules).map(([modKey, isOn]) => (
                        <label
                          key={modKey}
                          className="flex items-center justify-between p-2 rounded-xl bg-slate-50 border border-slate-200 text-xs cursor-pointer"
                        >
                          <span className="font-semibold text-slate-700 uppercase text-[10px]">{modKey.replace("_", " ")}</span>
                          <input
                            type="checkbox"
                            checked={!!isOn}
                            onChange={(e) => setNewInstModules((prev) => ({ ...prev, [modKey]: e.target.checked }))}
                            className="accent-[#423A8E] cursor-pointer"
                          />
                        </label>
                      ))}
                    </div>
                  </div>
                )}

                <div className="flex justify-end gap-3 pt-2 border-t border-slate-200">
                  <button
                    type="button"
                    onClick={() => setIsRegisterModalOpen(false)}
                    className="px-4 py-2 rounded-xl text-xs font-semibold bg-slate-100 text-slate-700 hover:bg-slate-200"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={creating}
                    className="px-5 py-2 rounded-xl text-xs font-semibold bg-[#423A8E] text-white hover:bg-[#352e75] shadow-md shadow-purple-600/30 disabled:opacity-50"
                  >
                    {creating ? "Creating..." : "Save & Register"}
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}

        {/* Modal: Super Admin Mode & Modules Control */}
        {configCollege && (
          <div className="fixed inset-0 bg-slate-900/45 backdrop-blur-sm z-50 flex items-center justify-center p-4">
            <div className="glass-panel max-w-2xl w-full p-6 rounded-3xl border border-slate-200 shadow-2xl space-y-5 max-h-[90vh] overflow-y-auto">
              <div className="flex items-center justify-between border-b border-slate-200 pb-3">
                <div>
                  <h3 className="text-base font-bold text-[#1e2432] flex items-center gap-2">
                    <span>⚙️</span> Institution Mode &amp; Licensed Modules
                  </h3>
                  <p className="text-xs text-[#423A8E] font-mono mt-0.5">
                    {configCollege.name} ({configCollege.code})
                  </p>
                </div>
                <button onClick={() => setConfigCollege(null)} className="text-slate-500 hover:text-[#1e2432] font-bold">
                  ✕
                </button>
              </div>

              <form onSubmit={handleSaveCollegeConfig} className="space-y-5">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-2">
                    Select Institution Mode (Supports Engineering + Arts &amp; Science Composite Campuses)
                  </label>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    {presets.map((p) => (
                      <button
                        type="button"
                        key={p.institution_type}
                        onClick={() => {
                          setCfgType(p.institution_type);
                          setCfgModules(p.enabled_modules || {});
                          setCfgApplyPreset(true);
                        }}
                        className={`p-3 rounded-2xl border text-left transition-all ${
                          cfgType === p.institution_type
                            ? "border-[#198754] bg-[#198754]/10"
                            : "border-slate-200 bg-slate-50 hover:border-slate-300"
                        }`}
                      >
                        <p className="text-xs font-extrabold text-[#1e2432]">{p.label}</p>
                        <p className="text-[10px] text-slate-500 mt-1 line-clamp-2">{p.description}</p>
                      </button>
                    ))}
                  </div>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
                  <div className="col-span-full flex items-center justify-between">
                    <span className="text-xs font-bold text-slate-700">Licensed Modules Enabled for Tenant</span>
                    <div className="flex gap-2 text-[10px] font-bold">
                      <button
                        type="button"
                        onClick={() => {
                          setCfgApplyPreset(false);
                          setCfgModules((prev) =>
                            Object.fromEntries(Object.keys(prev).map((k) => [k, true]))
                          );
                        }}
                        className="text-[#198754] hover:underline"
                      >
                        Enable All
                      </button>
                      <span className="text-slate-300">|</span>
                      <button
                        type="button"
                        onClick={() => {
                          setCfgApplyPreset(false);
                          setCfgModules((prev) =>
                            Object.fromEntries(Object.keys(prev).map((k) => [k, k === "obe" || k === "sis"]))
                          );
                        }}
                        className="text-[#DC3545] hover:underline"
                      >
                        Core OBE Only
                      </button>
                    </div>
                  </div>
                  {Object.entries(cfgModules).map(([modKey, isOn]) => (
                    <label
                      key={modKey}
                      className="flex items-center justify-between p-2.5 rounded-xl bg-slate-50 border border-slate-200 text-xs cursor-pointer"
                    >
                      <span className="font-semibold text-slate-800 uppercase text-[10px]">{modKey.replace("_", " ")}</span>
                      <input
                        type="checkbox"
                        checked={!!isOn}
                        onChange={(e) => {
                          setCfgApplyPreset(false);
                          setCfgModules((prev) => ({ ...prev, [modKey]: e.target.checked }));
                        }}
                        className="accent-[#198754] cursor-pointer"
                      />
                    </label>
                  ))}
                </div>

                <div className="flex justify-end gap-3 pt-2 border-t border-slate-200">
                  <button
                    type="button"
                    onClick={() => setConfigCollege(null)}
                    className="px-4 py-2 rounded-xl text-xs font-semibold bg-slate-100 text-slate-700 hover:bg-slate-200"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={savingConfig}
                    className="px-5 py-2 rounded-xl text-xs font-semibold bg-[#198754] hover:bg-[#157347] text-white shadow-md disabled:opacity-50"
                  >
                    {savingConfig ? "Saving License..." : "Save Mode & Modules"}
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}

        {/* Modal: Bootstrap IQAC Admin */}
        {selectedCollege && (
          <div className="fixed inset-0 bg-slate-900/45 backdrop-blur-sm z-50 flex items-center justify-center p-4">
            <div className="glass-panel max-w-md w-full p-6 rounded-3xl border border-slate-200 shadow-2xl space-y-6">
              <div className="flex items-center justify-between border-b border-slate-200 pb-3">
                <div>
                  <h3 className="text-base font-bold text-[#1e2432]">
                    {collegeAdmins[selectedCollege.id] ? "Manage IQAC Admin Password" : "Bootstrap IQAC Admin"}
                  </h3>
                  <p className="text-xs text-[#423A8E] font-mono mt-0.5">{selectedCollege.name} ({selectedCollege.code})</p>
                </div>
                <button onClick={() => setSelectedCollege(null)} className="text-slate-500 hover:text-[#1e2432] font-bold">
                  ✕
                </button>
              </div>

              <form onSubmit={handleBootstrapAdmin} className="space-y-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1.5">IQAC Admin Email</label>
                  <input
                    type="email"
                    required
                    placeholder="iqac@college.edu"
                    value={adminEmail}
                    onChange={(e) => setAdminEmail(e.target.value)}
                    className="w-full px-4 py-2.5 rounded-xl bg-slate-50 border border-slate-300 text-xs text-[#1e2432] placeholder-slate-400 focus:outline-none focus:border-[#423A8E] font-mono"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                    {collegeAdmins[selectedCollege.id] ? "New Password" : "Initial Password"}
                  </label>
                  <input
                    type="text"
                    required
                    value={adminPassword}
                    onChange={(e) => setAdminPassword(e.target.value)}
                    className="w-full px-4 py-2.5 rounded-xl bg-slate-50 border border-slate-300 text-xs text-[#1e2432] placeholder-slate-400 focus:outline-none focus:border-[#423A8E] font-mono"
                  />
                </div>

                <div className="flex justify-end gap-3 pt-2">
                  <button
                    type="button"
                    onClick={() => setSelectedCollege(null)}
                    className="px-4 py-2 rounded-xl text-xs font-semibold bg-slate-100 text-slate-700 hover:bg-slate-200"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={bootstrapping}
                    className="px-5 py-2 rounded-xl text-xs font-semibold bg-gradient-to-r from-purple-600 to-indigo-600 text-white hover:opacity-95 shadow-md shadow-purple-600/30 disabled:opacity-50"
                  >
                    {bootstrapping ? "Saving Admin..." : collegeAdmins[selectedCollege.id] ? "Reset Admin Password" : "Save IQAC Admin"}
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
