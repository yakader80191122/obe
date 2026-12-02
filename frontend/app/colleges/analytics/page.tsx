"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { api } from "@/lib/api";

type Currency = "INR" | "AED" | "USD";

interface SaasPlan {
  id: number;
  code: string;
  name: string;
  price_inr_monthly: number;
  max_students: number;
  max_departments: number;
  department_limit_label: string;
  ai_remediation: boolean;
  cqi_engine: boolean;
  custom_export: boolean;
  is_active: boolean;
}

interface SaasInvoice {
  id: number;
  college_id: number;
  college_name: string | null;
  plan_name: string | null;
  invoice_number: string;
  billing_cycle: string;
  subtotal_inr: number;
  gst_inr: number;
  total_inr: number;
  status: string;
  payment_method: string;
  notes?: string | null;
  created_at: string | null;
}

interface TenantSummary {
  college_id: number;
  college_name: string;
  college_code: string;
  plan_code: string;
  plan_name: string;
  status: string;
}

interface AnalyticsData {
  total_tenants: number;
  active_paid_count: number;
  trial_count: number;
  suspended_count: number;
  mrr_inr: number;
  arr_inr: number;
  collected_revenue_inr?: number;
  unpaid_amount_inr?: number;
  unpaid_invoices_count?: number;
  plans: SaasPlan[];
  tier_distribution: { plan_id: number; code: string; name: string; count: number; price_inr_monthly: number }[];
  tenants: TenantSummary[];
  recent_invoices: SaasInvoice[];
}

const CURRENCY_CONFIG: Record<Currency, { symbol: string; multiplier: number }> = {
  INR: { symbol: "₹", multiplier: 1 },
  AED: { symbol: "AED ", multiplier: 0.044 },
  USD: { symbol: "$", multiplier: 0.012 },
};

export default function AnalyticsPage() {
  const [data, setData] = useState<AnalyticsData | null>(null);
  const [plans, setPlans] = useState<SaasPlan[]>([]);
  const [invoiceFilter, setInvoiceFilter] = useState<"ALL" | "UNPAID" | "PAID">("ALL");
  const [loading, setLoading] = useState(true);
  const [currency, setCurrency] = useState<Currency>("INR");
  const [toast, setToast] = useState("");
  const [error, setError] = useState("");

  // Create Plan Modal
  const [isCreateOpen, setIsCreateOpen] = useState(false);
  const [newName, setNewName] = useState("");
  const [newPrice, setNewPrice] = useState(49000);
  const [newDeptsLabel, setNewDeptsLabel] = useState("Up to 25 Depts");
  const [newMaxDepts, setNewMaxDepts] = useState(25);
  const [newMaxStudents, setNewMaxStudents] = useState(5000);
  const [newAiRem, setNewAiRem] = useState(true);
  const [newCqi, setNewCqi] = useState(true);
  const [newExport, setNewExport] = useState(true);
  const [saving, setSaving] = useState(false);

  // Issue Invoice Modal
  const [isInvoiceModalOpen, setIsInvoiceModalOpen] = useState(false);
  const [invCollegeId, setInvCollegeId] = useState<number>(0);
  const [invPlanCode, setInvPlanCode] = useState("growth");
  const [invCycle, setInvCycle] = useState<"MONTHLY" | "ANNUAL">("MONTHLY");
  const [invStatus, setInvStatus] = useState<"UNPAID" | "PAID">("UNPAID");
  const [invNotes, setInvNotes] = useState("");

  // Plan Configurator Modal
  const [isEditorOpen, setIsEditorOpen] = useState(false);
  const [editedPrices, setEditedPrices] = useState<Record<number, number>>({});

  async function loadAnalytics() {
    setLoading(true);
    setError("");
    try {
      const res: AnalyticsData = await api.getSaasAnalytics();
      setData(res);
      setPlans(res.plans || []);
      const priceMap: Record<number, number> = {};
      (res.plans || []).forEach((p) => {
        priceMap[p.id] = p.price_inr_monthly;
      });
      setEditedPrices(priceMap);
      if ((res.tenants || []).length > 0 && invCollegeId === 0) {
        setInvCollegeId(res.tenants[0].college_id);
      }
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Failed to load SaaS analytics (Super Admin only).");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadAnalytics();
  }, []);

  const { symbol, multiplier } = CURRENCY_CONFIG[currency];
  const convert = (inr: number) => Math.round(inr * multiplier);

  async function handleCreatePlan(e: React.FormEvent) {
    e.preventDefault();
    if (!newName.trim()) return;
    setSaving(true);
    setError("");
    try {
      await api.createSaasPlan({
        name: newName.trim(),
        price_inr_monthly: Number(newPrice) || 0,
        max_departments: Number(newMaxDepts) || 10,
        max_students: Number(newMaxStudents) || 1000,
        department_limit_label: newDeptsLabel.trim() || `Up to ${newMaxDepts} Depts`,
        ai_remediation: newAiRem,
        cqi_engine: newCqi,
        custom_export: newExport,
      });
      setNewName("");
      setIsCreateOpen(false);
      setToast("New subscription tier saved to database.");
      await loadAnalytics();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Failed to create plan.");
    } finally {
      setSaving(false);
    }
  }

  async function handleSavePrices() {
    setSaving(true);
    setError("");
    try {
      for (const p of plans) {
        const nextPrice = editedPrices[p.id];
        if (nextPrice !== undefined && nextPrice !== p.price_inr_monthly) {
          await api.updateSaasPlan(p.id, { price_inr_monthly: nextPrice });
        }
      }
      setIsEditorOpen(false);
      setToast("Subscription tier pricing updated in database.");
      await loadAnalytics();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Failed to save plan updates.");
    } finally {
      setSaving(false);
    }
  }

  async function handleIssueInvoice(e: React.FormEvent) {
    e.preventDefault();
    if (!invCollegeId) return;
    setSaving(true);
    setError("");
    try {
      const created = await api.createSaasInvoice({
        college_id: Number(invCollegeId),
        plan_code: invPlanCode,
        billing_cycle: invCycle,
        status: invStatus,
        payment_method: invStatus === "PAID" ? "BANK_TRANSFER_NEFT" : "INVOICE_DUE",
        notes: invNotes.trim() || undefined,
      });
      setInvNotes("");
      setIsInvoiceModalOpen(false);
      setToast(`Issued ${created.status} invoice ${created.invoice_number} for ${created.college_name}`);
      await loadAnalytics();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Failed to issue invoice.");
    } finally {
      setSaving(false);
    }
  }

  async function handleChangeInvoiceStatus(
    invoiceId: number,
    nextStatus: "PAID" | "UNPAID" | "OVERDUE"
  ) {
    setError("");
    setToast("");
    try {
      const updated = await api.updateSaasInvoiceStatus(invoiceId, {
        status: nextStatus,
        sync_subscription: true,
      });
      setToast(`Invoice ${updated.invoice_number} updated to ${updated.status}.`);
      await loadAnalytics();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Failed to update invoice status.");
    }
  }

  const allInvoices = data?.recent_invoices || [];
  const filteredInvoices = allInvoices.filter((inv) => {
    if (invoiceFilter === "PAID") return inv.status === "PAID";
    if (invoiceFilter === "UNPAID") return inv.status !== "PAID" && inv.status !== "CANCELLED";
    return true;
  });

  return (
    <div className="min-h-screen bg-[#f4f6fa] text-[#1e2432] p-6 md:p-10 relative overflow-hidden">
      <div className="max-w-7xl mx-auto space-y-6 relative z-10">
        <div className="flex items-center gap-3">
          <Link
            href="/colleges"
            className="text-xs font-semibold text-[#423A8E] hover:text-[#423A8E] transition-colors flex items-center gap-1"
          >
            ← Back to Command Center
          </Link>
        </div>

        <header className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 border-b border-slate-200 pb-6">
          <div className="space-y-1">
            <h1 className="text-3xl font-extrabold tracking-tight text-[#1e2432]">
              📊 Live SaaS Billing, Invoices &amp; Revenue
            </h1>
            <p className="text-sm text-slate-500">
              Manage Paid vs Unpaid GST invoices across colleges, configure SaaS tiers, and monitor MRR/ARR.
            </p>
          </div>

          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3 shrink-0">
            <div className="inline-flex items-center bg-slate-50 p-1.5 rounded-2xl border border-slate-200 shrink-0">
              {(["INR", "AED", "USD"] as Currency[]).map((c) => (
                <button
                  key={c}
                  onClick={() => setCurrency(c)}
                  className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all whitespace-nowrap ${
                    currency === c
                      ? "bg-gradient-to-r from-emerald-600 to-teal-600 text-white shadow-md"
                      : "text-slate-500 hover:text-[#1e2432]"
                  }`}
                >
                  {c === "INR" ? "🇮🇳 INR (₹)" : c === "AED" ? "🇦🇪 UAE (AED)" : "🇺🇸 USD ($)"}
                </button>
              ))}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                onClick={() => setIsInvoiceModalOpen(true)}
                className="px-4 py-2.5 rounded-xl text-xs font-bold bg-[#423A8E] text-white shadow-md hover:bg-[#352e75] transition-all whitespace-nowrap"
              >
                + Issue Invoice
              </button>
              <button
                onClick={() => setIsCreateOpen(true)}
                className="px-4 py-2.5 rounded-xl text-xs font-bold bg-gradient-to-r from-emerald-600 to-teal-600 text-white shadow-lg shadow-emerald-600/20 hover:opacity-95 transition-all whitespace-nowrap"
              >
                + Create Plan
              </button>
              <button
                onClick={() => setIsEditorOpen(true)}
                className="px-4 py-2.5 rounded-xl text-xs font-bold bg-slate-50 hover:bg-slate-100 text-[#423A8E] border border-[#423A8E]/30 transition-all whitespace-nowrap"
              >
                ⚙️ Edit Pricing
              </button>
            </div>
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

        {loading || !data ? (
          <div className="glass-panel p-12 text-center text-slate-500 text-sm rounded-3xl">
            Loading live subscription analytics...
          </div>
        ) : (
          <div className="space-y-8">
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
              <div className="glass-card p-5 rounded-2xl border border-slate-200 flex items-center justify-between">
                <div>
                  <p className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider">
                    Live MRR ({currency})
                  </p>
                  <h3 className="text-2xl font-extrabold text-[#198754] mt-1">
                    {symbol}
                    {convert(data.mrr_inr).toLocaleString()}
                  </h3>
                  <p className="text-[10px] text-slate-500 mt-1">{data.active_paid_count} Active Paid Tenants</p>
                </div>
                <div className="w-10 h-10 rounded-xl bg-[#198754]/10 border border-[#198754]/30 text-[#198754] flex items-center justify-center font-bold text-lg">
                  💰
                </div>
              </div>

              <div className="glass-card p-5 rounded-2xl border border-slate-200 flex items-center justify-between">
                <div>
                  <p className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider">
                    Collected Invoices
                  </p>
                  <h3 className="text-2xl font-extrabold text-[#0D6EFD] mt-1">
                    {symbol}
                    {convert(data.collected_revenue_inr || 0).toLocaleString()}
                  </h3>
                  <p className="text-[10px] text-slate-500 mt-1">
                    ARR Est. {symbol}
                    {convert(data.arr_inr).toLocaleString()}
                  </p>
                </div>
                <div className="w-10 h-10 rounded-xl bg-[#0D6EFD]/10 border border-blue-500/20 text-[#0D6EFD] flex items-center justify-center font-bold text-lg">
                  📈
                </div>
              </div>

              <div className="glass-card p-5 rounded-2xl border border-slate-200 flex items-center justify-between">
                <div>
                  <p className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider">
                    Unpaid / Pending Due
                  </p>
                  <h3 className="text-2xl font-extrabold text-[#DC3545] mt-1">
                    {symbol}
                    {convert(data.unpaid_amount_inr || 0).toLocaleString()}
                  </h3>
                  <p className="text-[10px] text-slate-500 mt-1">
                    {data.unpaid_invoices_count || 0} Unpaid Invoice(s)
                  </p>
                </div>
                <div className="w-10 h-10 rounded-xl bg-rose-50 border border-rose-200 text-[#DC3545] flex items-center justify-center font-bold text-lg">
                  🧾
                </div>
              </div>

              <div className="glass-card p-5 rounded-2xl border border-slate-200 flex items-center justify-between">
                <div>
                  <p className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider">Active 14-Day Trials</p>
                  <h3 className="text-2xl font-extrabold text-[#423A8E] mt-1">{data.trial_count}</h3>
                  <p className="text-[10px] text-slate-500 mt-1">
                    {data.suspended_count} Suspended • {data.total_tenants} Total
                  </p>
                </div>
                <div className="w-10 h-10 rounded-xl bg-[#423A8E]/10 border border-[#423A8E]/30 text-[#423A8E] flex items-center justify-center font-bold text-lg">
                  🚀
                </div>
              </div>
            </div>

            {/* Invoices Paid / Unpaid Management Table */}
            <div id="invoices" className="glass-panel p-6 md:p-8 rounded-3xl border border-slate-200 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 pb-3">
                <div>
                  <h2 className="text-lg font-bold text-[#1e2432]">
                    🧾 College Billing Invoices (Paid vs Unpaid)
                  </h2>
                  <p className="text-xs text-slate-500">
                    Issue new invoices or toggle Paid / Unpaid / Overdue status (auto-syncs tenant subscription)
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <div className="inline-flex bg-slate-100 p-1 rounded-xl text-xs font-bold">
                    {(["ALL", "UNPAID", "PAID"] as const).map((tab) => (
                      <button
                        key={tab}
                        type="button"
                        onClick={() => setInvoiceFilter(tab)}
                        className={`px-3 py-1 rounded-lg transition ${
                          invoiceFilter === tab ? "bg-white text-[#423A8E] shadow-xs" : "text-slate-500"
                        }`}
                      >
                        {tab === "ALL"
                          ? `All (${allInvoices.length})`
                          : tab === "UNPAID"
                            ? `Unpaid (${data.unpaid_invoices_count || 0})`
                            : "Paid"}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              {filteredInvoices.length === 0 ? (
                <p className="text-xs text-slate-500 py-4">No matching invoices recorded yet.</p>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead>
                      <tr className="border-b border-slate-200 text-slate-500 uppercase">
                        <th className="py-2.5 px-3">Invoice #</th>
                        <th className="py-2.5 px-3">Institution</th>
                        <th className="py-2.5 px-3">Plan &amp; Cycle</th>
                        <th className="py-2.5 px-3">Total (incl. 18% GST)</th>
                        <th className="py-2.5 px-3">Status</th>
                        <th className="py-2.5 px-3 text-right">Payment Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200">
                      {filteredInvoices.map((inv) => {
                        const isPaid = inv.status === "PAID";
                        return (
                          <tr key={inv.id} className="hover:bg-slate-50">
                            <td className="py-2.5 px-3 font-mono font-bold text-[#423A8E]">{inv.invoice_number}</td>
                            <td className="py-2.5 px-3 font-semibold">{inv.college_name || `College #${inv.college_id}`}</td>
                            <td className="py-2.5 px-3">
                              {inv.plan_name} ({inv.billing_cycle})
                            </td>
                            <td className="py-2.5 px-3 font-bold text-[#1e2432]">
                              ₹{inv.total_inr.toLocaleString()}
                            </td>
                            <td className="py-2.5 px-3">
                              <span
                                className={`px-2 py-0.5 rounded-full text-[10px] font-extrabold uppercase ${
                                  isPaid
                                    ? "bg-emerald-50 text-emerald-700 border border-emerald-200"
                                    : inv.status === "OVERDUE"
                                      ? "bg-red-50 text-red-700 border border-red-200"
                                      : "bg-amber-50 text-amber-800 border border-amber-200"
                                }`}
                              >
                                {inv.status}
                              </span>
                            </td>
                            <td className="py-2.5 px-3 text-right">
                              <div className="inline-flex items-center gap-1.5">
                                {!isPaid ? (
                                  <button
                                    type="button"
                                    onClick={() => handleChangeInvoiceStatus(inv.id, "PAID")}
                                    className="px-2.5 py-1 rounded-lg text-[11px] font-bold bg-[#198754] text-white hover:bg-[#157347]"
                                  >
                                    Mark Paid
                                  </button>
                                ) : (
                                  <button
                                    type="button"
                                    onClick={() => handleChangeInvoiceStatus(inv.id, "UNPAID")}
                                    className="px-2.5 py-1 rounded-lg text-[11px] font-bold bg-amber-50 border border-amber-300 text-amber-800 hover:bg-amber-100"
                                  >
                                    Mark Unpaid
                                  </button>
                                )}
                                {inv.status !== "OVERDUE" && !isPaid && (
                                  <button
                                    type="button"
                                    onClick={() => handleChangeInvoiceStatus(inv.id, "OVERDUE")}
                                    className="px-2.5 py-1 rounded-lg text-[11px] font-bold bg-red-50 border border-red-200 text-red-700 hover:bg-red-100"
                                  >
                                    Mark Overdue
                                  </button>
                                )}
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

            <div className="glass-panel p-6 md:p-8 rounded-3xl border border-slate-200 space-y-5">
              <div className="flex items-center justify-between border-b border-slate-200 pb-3">
                <div>
                  <h2 className="text-lg font-bold text-[#1e2432]">Commercial Subscription Tiers</h2>
                  <p className="text-xs text-slate-500">Live tiers stored in database with student &amp; department quotas</p>
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 lg:grid-cols-4 gap-5">
                {plans.map((plan) => {
                  const dist = data.tier_distribution.find((t) => t.plan_id === plan.id);
                  return (
                    <div key={plan.id} className="glass-card p-5 rounded-2xl border border-slate-200 space-y-3">
                      <div className="flex justify-between items-center">
                        <span className="text-xs font-extrabold uppercase tracking-wider text-[#423A8E]">
                          {plan.name}
                        </span>
                        <span className="text-sm font-mono font-extrabold text-[#198754]">
                          {symbol}
                          {convert(plan.price_inr_monthly).toLocaleString()}/mo
                        </span>
                      </div>
                      <p className="text-xs text-slate-500">
                        {plan.department_limit_label} • Up to {plan.max_students.toLocaleString()} students
                      </p>
                      <div className="text-[11px] font-bold text-[#008e90]">
                        {dist?.count ?? 0} tenant(s) subscribed
                      </div>
                      <div className="space-y-1.5 pt-2 border-t border-slate-200 text-xs">
                        <div className="flex items-center justify-between">
                          <span className="text-slate-500">AI Remediation:</span>
                          <span className={plan.ai_remediation ? "text-[#198754] font-bold" : "text-slate-400"}>
                            {plan.ai_remediation ? "✓ Enabled" : "Standard"}
                          </span>
                        </div>
                        <div className="flex items-center justify-between">
                          <span className="text-slate-500">CQI AI Engine:</span>
                          <span className={plan.cqi_engine ? "text-[#423A8E] font-bold" : "text-slate-400"}>
                            {plan.cqi_engine ? "✓ Enabled" : "Standard"}
                          </span>
                        </div>
                        <div className="flex items-center justify-between">
                          <span className="text-slate-500">NAAC/NBA Export:</span>
                          <span className={plan.custom_export ? "text-[#008e90] font-bold" : "text-slate-400"}>
                            {plan.custom_export ? "✓ Included" : "Standard"}
                          </span>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        )}

        {/* Modal: Issue New Paid / Unpaid Invoice */}
        {isInvoiceModalOpen && data && (
          <div className="fixed inset-0 bg-slate-900/45 backdrop-blur-sm z-50 flex items-center justify-center p-4">
            <div className="glass-panel max-w-md w-full p-6 rounded-3xl border border-slate-200 shadow-2xl space-y-5">
              <div className="flex items-center justify-between border-b border-slate-200 pb-3">
                <h3 className="text-base font-bold">🧾 Issue College Billing Invoice</h3>
                <button onClick={() => setIsInvoiceModalOpen(false)} className="text-slate-500 font-bold">
                  ✕
                </button>
              </div>
              <form onSubmit={handleIssueInvoice} className="space-y-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Institution</label>
                  <select
                    value={invCollegeId}
                    onChange={(e) => setInvCollegeId(Number(e.target.value))}
                    className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 border border-slate-300 text-xs font-bold"
                  >
                    {(data.tenants || []).map((t) => (
                      <option key={t.college_id} value={t.college_id}>
                        {t.college_name} ({t.college_code})
                      </option>
                    ))}
                  </select>
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">Plan</label>
                    <select
                      value={invPlanCode}
                      onChange={(e) => setInvPlanCode(e.target.value)}
                      className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 border border-slate-300 text-xs font-bold"
                    >
                      {plans.map((p) => (
                        <option key={p.code} value={p.code}>
                          {p.name} (₹{p.price_inr_monthly.toLocaleString()})
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">Cycle</label>
                    <select
                      value={invCycle}
                      onChange={(e) => setInvCycle(e.target.value as "MONTHLY" | "ANNUAL")}
                      className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 border border-slate-300 text-xs font-bold"
                    >
                      <option value="MONTHLY">Monthly</option>
                      <option value="ANNUAL">Annual (10x)</option>
                    </select>
                  </div>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Payment Status</label>
                  <select
                    value={invStatus}
                    onChange={(e) => setInvStatus(e.target.value as "UNPAID" | "PAID")}
                    className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 border border-slate-300 text-xs font-bold"
                  >
                    <option value="UNPAID">UNPAID (Pending Payment)</option>
                    <option value="PAID">PAID (Settled &amp; Activate)</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Notes / PO Reference</label>
                  <input
                    type="text"
                    value={invNotes}
                    onChange={(e) => setInvNotes(e.target.value)}
                    placeholder="e.g. Annual renewal PO#2026-14"
                    className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 border border-slate-300 text-xs"
                  />
                </div>
                <div className="flex justify-end gap-2 pt-2">
                  <button
                    type="button"
                    onClick={() => setIsInvoiceModalOpen(false)}
                    className="px-4 py-2 rounded-xl text-xs font-semibold bg-slate-100"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={saving}
                    className="px-5 py-2 rounded-xl text-xs font-bold bg-[#423A8E] text-white"
                  >
                    {saving ? "Issuing..." : "Create Invoice"}
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}

        {isCreateOpen && (
          <div className="fixed inset-0 bg-slate-900/45 backdrop-blur-sm z-50 flex items-center justify-center p-4">
            <div className="glass-panel max-w-md w-full p-6 rounded-3xl border border-slate-200 shadow-2xl space-y-5">
              <div className="flex items-center justify-between border-b border-slate-200 pb-3">
                <h3 className="text-base font-bold">+ Create Commercial SaaS Tier</h3>
                <button onClick={() => setIsCreateOpen(false)} className="text-slate-500 font-bold">
                  ✕
                </button>
              </div>
              <form onSubmit={handleCreatePlan} className="space-y-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Plan Tier Name</label>
                  <input
                    type="text"
                    required
                    value={newName}
                    onChange={(e) => setNewName(e.target.value)}
                    placeholder="e.g. University Pro"
                    className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 border border-slate-300 text-xs"
                  />
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">Monthly INR ₹</label>
                    <input
                      type="number"
                      required
                      value={newPrice}
                      onChange={(e) => setNewPrice(parseInt(e.target.value, 10) || 0)}
                      className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 border border-slate-300 text-xs font-bold"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">Dept Label</label>
                    <input
                      type="text"
                      required
                      value={newDeptsLabel}
                      onChange={(e) => setNewDeptsLabel(e.target.value)}
                      className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 border border-slate-300 text-xs"
                    />
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">Max Departments</label>
                    <input
                      type="number"
                      required
                      value={newMaxDepts}
                      onChange={(e) => setNewMaxDepts(parseInt(e.target.value, 10) || 1)}
                      className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 border border-slate-300 text-xs"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">Max Students</label>
                    <input
                      type="number"
                      required
                      value={newMaxStudents}
                      onChange={(e) => setNewMaxStudents(parseInt(e.target.value, 10) || 1)}
                      className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 border border-slate-300 text-xs"
                    />
                  </div>
                </div>
                <div className="space-y-1.5 text-xs">
                  <label className="flex items-center gap-2">
                    <input type="checkbox" checked={newAiRem} onChange={(e) => setNewAiRem(e.target.checked)} />
                    Include AI Student Remediation
                  </label>
                  <label className="flex items-center gap-2">
                    <input type="checkbox" checked={newCqi} onChange={(e) => setNewCqi(e.target.checked)} />
                    Include CQI AI Action Engine
                  </label>
                  <label className="flex items-center gap-2">
                    <input type="checkbox" checked={newExport} onChange={(e) => setNewExport(e.target.checked)} />
                    Include Custom NAAC / NBA Export
                  </label>
                </div>
                <div className="flex justify-end gap-2 pt-2">
                  <button
                    type="button"
                    onClick={() => setIsCreateOpen(false)}
                    className="px-4 py-2 rounded-xl text-xs font-semibold bg-slate-100"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={saving}
                    className="px-5 py-2 rounded-xl text-xs font-semibold bg-[#198754] text-white"
                  >
                    {saving ? "Saving..." : "Save Tier"}
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}

        {isEditorOpen && (
          <div className="fixed inset-0 bg-slate-900/45 backdrop-blur-sm z-50 flex items-center justify-center p-4">
            <div className="glass-panel max-w-xl w-full p-6 rounded-3xl border border-slate-200 shadow-2xl space-y-5">
              <div className="flex items-center justify-between border-b border-slate-200 pb-3">
                <h3 className="text-base font-bold">⚙️ Edit Commercial Tier Pricing</h3>
                <button onClick={() => setIsEditorOpen(false)} className="text-slate-500 font-bold">
                  ✕
                </button>
              </div>
              <div className="space-y-3 max-h-80 overflow-y-auto">
                {plans.map((p) => (
                  <div key={p.id} className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 flex items-center justify-between">
                    <div>
                      <span className="text-xs font-bold uppercase text-[#423A8E]">{p.name}</span>
                      <p className="text-[11px] text-slate-500">{p.department_limit_label}</p>
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="text-xs font-bold text-slate-500">INR ₹</span>
                      <input
                        type="number"
                        value={editedPrices[p.id] ?? p.price_inr_monthly}
                        onChange={(e) =>
                          setEditedPrices((prev) => ({ ...prev, [p.id]: parseInt(e.target.value, 10) || 0 }))
                        }
                        className="w-28 px-3 py-1.5 rounded-xl bg-white border border-slate-300 text-xs font-bold text-[#198754] text-right"
                      />
                    </div>
                  </div>
                ))}
              </div>
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setIsEditorOpen(false)}
                  className="px-4 py-2 rounded-xl text-xs font-semibold bg-slate-100"
                >
                  Close
                </button>
                <button
                  type="button"
                  onClick={handleSavePrices}
                  disabled={saving}
                  className="px-5 py-2 rounded-xl text-xs font-semibold bg-[#423A8E] text-white"
                >
                  {saving ? "Saving..." : "Save Pricing"}
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
