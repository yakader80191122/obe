"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { api } from "@/lib/api";

interface SaasPlan {
  id: number;
  code: string;
  name: string;
  price_inr_monthly: number;
  max_students: number;
  max_departments: number;
  department_limit_label: string;
}

interface InvoiceItem {
  id: number;
  invoice_number: string;
  plan_name: string | null;
  billing_cycle: string;
  subtotal_inr: number;
  gst_inr: number;
  total_inr: number;
  status: string;
  payment_method: string;
  notes?: string | null;
  created_at?: string | null;
}

interface SubscriptionInfo {
  college_name: string | null;
  status: string;
  billing_cycle: string;
  trial_days_left: number;
  plan: SaasPlan;
  usage: {
    students_count: number;
    departments_count: number;
    max_students: number;
    max_departments: number;
  };
  billing_summary?: {
    paid_count: number;
    unpaid_count: number;
    paid_total_inr: number;
    unpaid_total_inr: number;
  };
  available_plans: SaasPlan[];
  invoices: InvoiceItem[];
}

interface ChecklistStep {
  key: string;
  label: string;
  done: boolean;
  count: number;
  href: string;
}

interface ChecklistInfo {
  steps: ChecklistStep[];
  completed_count: number;
  total_count: number;
  progress_pct: number;
}

export function TenantSaasBanner() {
  const [sub, setSub] = useState<SubscriptionInfo | null>(null);
  const [checklist, setChecklist] = useState<ChecklistInfo | null>(null);
  const [showChecklist, setShowChecklist] = useState(false);
  const [downloadingBackup, setDownloadingBackup] = useState(false);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [invoiceFilter, setInvoiceFilter] = useState<"ALL" | "UNPAID" | "PAID">("ALL");
  const [selectedPlan, setSelectedPlan] = useState("growth");
  const [billingCycle, setBillingCycle] = useState<"MONTHLY" | "ANNUAL">("MONTHLY");
  const [upgrading, setUpgrading] = useState(false);
  const [payingInvoiceId, setPayingInvoiceId] = useState<number | null>(null);
  const [toast, setToast] = useState("");
  const [error, setError] = useState("");

  async function loadSub() {
    try {
      const me = await api.me();
      const roleUpper = (me?.role || "").toUpperCase();
      const scopeUpper = (me?.portal_scope || "").toUpperCase();
      const isCollegeAdmin = roleUpper === "IQAC" || scopeUpper === "ADMIN";
      if (!isCollegeAdmin || !me?.college_id) {
        setSub(null);
        return;
      }

      const [data, cl] = await Promise.all([
        api.getMySubscription(),
        api.getOnboardingChecklist().catch(() => null),
      ]);
      setSub(data);
      if (cl) {
        setChecklist(cl);
        if (cl.progress_pct < 100) setShowChecklist(true);
      }
      if (data?.plan?.code) setSelectedPlan(data.plan.code);
    } catch {
      // Non-admin or unauthenticated skips quietly
    }
  }

  useEffect(() => {
    loadSub();
  }, []);

  if (!sub) return null;

  const studentPct = Math.min(
    100,
    Math.round(((sub.usage?.students_count || 0) / Math.max(1, sub.usage?.max_students || 1)) * 100)
  );
  const isTrial = sub.status === "TRIAL";
  const unpaidCount = sub.billing_summary?.unpaid_count ?? 0;
  const unpaidTotal = sub.billing_summary?.unpaid_total_inr ?? 0;
  const paidTotal = sub.billing_summary?.paid_total_inr ?? 0;

  async function handleCheckout(markPaid: boolean) {
    setUpgrading(true);
    setError("");
    setToast("");
    try {
      const res = await api.checkoutSubscription({
        plan_code: selectedPlan,
        billing_cycle: billingCycle,
        payment_method: markPaid ? "ONLINE_CHECKOUT" : "BANK_TRANSFER_NEFT",
        mark_paid: markPaid,
      });
      setToast(
        markPaid
          ? `Paid & Activated ${res.plan?.name} (${res.invoice?.invoice_number})`
          : `Unpaid proforma invoice ${res.invoice?.invoice_number} issued. Pay anytime to activate.`
      );
      await loadSub();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Billing action failed (IQAC Admin access required)");
    } finally {
      setUpgrading(false);
    }
  }

  async function handlePayUnpaidInvoice(invoiceId: number) {
    setPayingInvoiceId(invoiceId);
    setError("");
    setToast("");
    try {
      const res = await api.payMyInvoice(invoiceId, "ONLINE_CHECKOUT");
      setToast(`Invoice ${res.invoice?.invoice_number} marked PAID! Subscription is now ACTIVE.`);
      await loadSub();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Failed to settle invoice");
    } finally {
      setPayingInvoiceId(null);
    }
  }

  async function handleDownloadBackup() {
    setDownloadingBackup(true);
    try {
      await api.downloadTenantBackupJson();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Backup export failed (IQAC Admin access required)");
    } finally {
      setDownloadingBackup(false);
    }
  }

  function handlePrintInvoice(inv: InvoiceItem) {
    const win = window.open("", "_blank", "width=720,height=640");
    if (!win) return;
    win.document.write(`
      <html><head><title>Invoice ${inv.invoice_number}</title>
      <style>body{font-family:Arial,sans-serif;padding:32px;color:#1e2432} .box{border:1px solid #cbd5e1;border-radius:12px;padding:24px} table{width:100%;border-collapse:collapse;margin-top:20px} th,td{padding:10px;border-bottom:1px solid #e2e8f0;text-align:left} .badge{display:inline-block;padding:4px 10px;border-radius:999px;font-weight:bold;font-size:12px;background:${inv.status === "PAID" ? "#dcfce7;color:#166534" : "#fef3c7;color:#92400e"}}</style>
      </head><body><div class="box">
      <h2>CampusPulse Tax Invoice</h2>
      <p><strong>Invoice #:</strong> ${inv.invoice_number} &nbsp; <span class="badge">${inv.status}</span></p>
      <p><strong>Institution:</strong> ${sub?.college_name || "Autonomous Campus"}</p>
      <p><strong>Date:</strong> ${inv.created_at ? new Date(inv.created_at).toLocaleDateString() : new Date().toLocaleDateString()}</p>
      <table>
        <tr><th>Description</th><th>Cycle</th><th>Amount (INR)</th></tr>
        <tr><td>${inv.plan_name || "SaaS Plan"}</td><td>${inv.billing_cycle}</td><td>₹${inv.subtotal_inr.toLocaleString()}</td></tr>
        <tr><td>IGST / CGST+SGST (18%)</td><td>GST</td><td>₹${inv.gst_inr.toLocaleString()}</td></tr>
        <tr><th>Total Invoice Value</th><th>${inv.payment_method}</th><th>₹${inv.total_inr.toLocaleString()}</th></tr>
      </table>
      </div><script>window.print();</script></body></html>
    `);
    win.document.close();
  }

  const visibleInvoices = (sub.invoices || []).filter((inv) => {
    if (invoiceFilter === "PAID") return inv.status === "PAID";
    if (invoiceFilter === "UNPAID") return inv.status !== "PAID" && inv.status !== "CANCELLED";
    return true;
  });

  return (
    <>
      <div className="bg-white p-4 md:p-5 rounded-2xl border border-slate-200 shadow-xs flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-3">
          <span
            className={`px-2.5 py-1 rounded-full text-[10px] font-extrabold uppercase tracking-wider border ${
              isTrial
                ? "bg-amber-50 text-amber-800 border-amber-200"
                : sub.status === "ACTIVE"
                  ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                  : "bg-red-50 text-red-700 border-red-200"
            }`}
          >
            {isTrial ? `⏳ 14-Day Trial (${sub.trial_days_left}d left)` : `✓ ${sub.status}`}
          </span>
          {unpaidCount > 0 && (
            <button
              type="button"
              onClick={() => {
                setInvoiceFilter("UNPAID");
                setIsModalOpen(true);
              }}
              className="px-2.5 py-1 rounded-full text-[10px] font-extrabold uppercase tracking-wider bg-rose-50 text-rose-700 border border-rose-200 hover:bg-rose-100 cursor-pointer"
            >
              ⚠️ {unpaidCount} Unpaid Invoice (₹{unpaidTotal.toLocaleString()})
            </button>
          )}
          <div>
            <p className="text-xs font-extrabold text-[#1e2432]">
              {sub.plan?.name} • ₹{(sub.plan?.price_inr_monthly || 0).toLocaleString()}/mo{" "}
              <span className="text-[10px] font-semibold text-slate-400">(IQAC Billing)</span>
            </p>
            <p className="text-[11px] text-slate-500">
              Students: <strong>{sub.usage?.students_count}</strong> / {sub.usage?.max_students?.toLocaleString()} ({studentPct}%) •{" "}
              Depts: <strong>{sub.usage?.departments_count}</strong> / {sub.usage?.max_departments}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {checklist && (
            <button
              type="button"
              onClick={() => setShowChecklist((v) => !v)}
              className="px-3 py-2 rounded-xl text-xs font-bold bg-[#00CCCD]/15 border border-[#009ea0]/30 text-[#008e90] hover:bg-[#00CCCD]/25 transition cursor-pointer"
            >
              🧭 Setup {checklist.progress_pct}% ({checklist.completed_count}/{checklist.total_count})
            </button>
          )}
          <button
            type="button"
            onClick={handleDownloadBackup}
            disabled={downloadingBackup}
            className="px-3 py-2 rounded-xl text-xs font-semibold bg-slate-50 border border-slate-200 text-slate-700 hover:border-[#423A8E] disabled:opacity-60 cursor-pointer"
          >
            {downloadingBackup ? "Exporting..." : "💾 Export Snapshot"}
          </button>
          <button
            type="button"
            onClick={() => setIsModalOpen(true)}
            className="px-3.5 py-2 rounded-xl text-xs font-bold bg-[#423A8E] hover:bg-[#352e75] text-white shadow-xs transition cursor-pointer"
          >
            💳 {unpaidCount > 0 ? `Pay Due (${unpaidCount}) & Billing` : isTrial ? "Billing, Invoices & Upgrade" : "Manage Billing & Invoices"}
          </button>
          <Link
            href="/users"
            className="px-3 py-2 rounded-xl text-xs font-semibold bg-slate-50 border border-slate-200 text-slate-700 hover:border-[#423A8E]"
          >
            ⚙️ Role Permissions
          </Link>
        </div>
      </div>

      {showChecklist && checklist && (
        <div className="bg-white p-4 md:p-5 rounded-2xl border border-slate-200 shadow-xs space-y-3">
          <div className="flex items-center justify-between gap-3">
            <div>
              <h3 className="text-xs font-extrabold uppercase tracking-wider text-[#423A8E]">
                🧭 Guided Institution Onboarding Progress — {checklist.progress_pct}% Complete
              </h3>
              <p className="text-[11px] text-slate-500">
                Complete these core milestones to go live across attainment, student portal, and accreditation exports.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setShowChecklist(false)}
              className="text-xs font-bold text-slate-400 hover:text-slate-700"
            >
              Hide
            </button>
          </div>
          <div className="w-full h-2 rounded-full bg-slate-100 overflow-hidden">
            <div
              className="h-full bg-gradient-to-r from-[#423A8E] to-[#198754] transition-all"
              style={{ width: `${checklist.progress_pct}%` }}
            />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
            {checklist.steps.map((step) => (
              <Link
                key={step.key}
                href={step.href}
                className={`flex items-center justify-between px-3 py-2 rounded-xl border text-xs transition ${
                  step.done
                    ? "bg-emerald-50/70 border-emerald-200 text-emerald-900"
                    : "bg-slate-50 border-slate-200 text-slate-700 hover:border-[#423A8E]"
                }`}
              >
                <span className="font-semibold flex items-center gap-2">
                  <span>{step.done ? "✅" : "⬜"}</span>
                  <span>{step.label}</span>
                </span>
                <span className="font-mono text-[10px] font-bold px-1.5 py-0.5 rounded bg-white border border-slate-200">
                  {step.count}
                </span>
              </Link>
            ))}
          </div>
        </div>
      )}

      {isModalOpen && (
        <div className="fixed inset-0 bg-slate-900/45 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-white max-w-3xl w-full p-6 rounded-3xl border border-slate-200 shadow-2xl space-y-5 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between border-b border-slate-200 pb-3">
              <div>
                <h3 className="text-base font-extrabold text-[#1e2432]">💳 IQAC Billing, Plan &amp; Paid/Unpaid Invoices</h3>
                <p className="text-xs text-slate-500">
                  Pay pending GST invoices, download receipts, or upgrade your campus subscription tier.
                </p>
              </div>
              <button onClick={() => setIsModalOpen(false)} className="text-slate-500 font-bold">
                ✕
              </button>
            </div>

            {toast && (
              <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-bold">
                ✓ {toast}
              </div>
            )}
            {error && (
              <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-red-700 text-xs font-semibold">
                {error}
              </div>
            )}

            {/* Billing Summary Strip */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
              <div className="p-3 rounded-xl bg-slate-50 border border-slate-200">
                <p className="text-[10px] uppercase font-bold text-slate-500">Subscription Status</p>
                <p className="text-sm font-extrabold text-[#423A8E] mt-0.5">{sub.status}</p>
              </div>
              <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200">
                <p className="text-[10px] uppercase font-bold text-emerald-700">Paid Invoices</p>
                <p className="text-sm font-extrabold text-emerald-800 mt-0.5">
                  ₹{paidTotal.toLocaleString()} ({sub.billing_summary?.paid_count ?? 0})
                </p>
              </div>
              <div className="p-3 rounded-xl bg-rose-50 border border-rose-200">
                <p className="text-[10px] uppercase font-bold text-rose-700">Unpaid / Pending Due</p>
                <p className="text-sm font-extrabold text-rose-800 mt-0.5">
                  ₹{unpaidTotal.toLocaleString()} ({unpaidCount})
                </p>
              </div>
            </div>

            {/* Invoices Ledger with Paid / Unpaid Filter & Pay Now Action */}
            <div className="space-y-3 border-t border-slate-200 pt-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h4 className="text-xs font-extrabold uppercase tracking-wider text-slate-700">
                  GST Invoices ({visibleInvoices.length})
                </h4>
                <div className="inline-flex bg-slate-100 p-1 rounded-xl text-[11px] font-bold">
                  {(["ALL", "UNPAID", "PAID"] as const).map((tab) => (
                    <button
                      key={tab}
                      type="button"
                      onClick={() => setInvoiceFilter(tab)}
                      className={`px-3 py-1 rounded-lg transition ${
                        invoiceFilter === tab ? "bg-white text-[#423A8E] shadow-xs" : "text-slate-500"
                      }`}
                    >
                      {tab === "ALL" ? "All" : tab === "UNPAID" ? `Unpaid (${unpaidCount})` : "Paid"}
                    </button>
                  ))}
                </div>
              </div>

              {visibleInvoices.length === 0 ? (
                <p className="text-xs text-slate-500 py-3">No matching invoices yet.</p>
              ) : (
                <div className="space-y-2">
                  {visibleInvoices.map((inv) => {
                    const isPaid = inv.status === "PAID";
                    return (
                      <div
                        key={inv.id}
                        className="flex flex-wrap items-center justify-between gap-3 px-3.5 py-2.5 rounded-xl bg-slate-50 border border-slate-200 text-xs"
                      >
                        <div>
                          <div className="flex items-center gap-2">
                            <span className="font-mono font-bold text-[#423A8E]">{inv.invoice_number}</span>
                            <span
                              className={`px-2 py-0.5 rounded-full text-[10px] font-extrabold uppercase ${
                                isPaid
                                  ? "bg-emerald-100 text-emerald-800"
                                  : inv.status === "OVERDUE"
                                    ? "bg-red-100 text-red-700"
                                    : "bg-amber-100 text-amber-800"
                              }`}
                            >
                              {inv.status}
                            </span>
                          </div>
                          <p className="text-[11px] text-slate-500 mt-0.5">
                            {inv.plan_name} ({inv.billing_cycle}) • Sub ₹{inv.subtotal_inr.toLocaleString()} + GST ₹{inv.gst_inr.toLocaleString()}
                          </p>
                        </div>

                        <div className="flex items-center gap-2">
                          <span className="font-extrabold text-[#1e2432]">₹{inv.total_inr.toLocaleString()}</span>
                          {!isPaid && inv.status !== "CANCELLED" && (
                            <button
                              type="button"
                              onClick={() => handlePayUnpaidInvoice(inv.id)}
                              disabled={payingInvoiceId === inv.id}
                              className="px-3 py-1.5 rounded-lg text-[11px] font-bold bg-[#198754] hover:bg-[#157347] text-white disabled:opacity-60"
                            >
                              {payingInvoiceId === inv.id ? "Paying..." : "Pay Now"}
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => handlePrintInvoice(inv)}
                            className="px-2.5 py-1.5 rounded-lg text-[11px] font-semibold bg-white border border-slate-300 text-slate-700 hover:border-[#423A8E]"
                          >
                            🖨️ Print
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Upgrade / New Invoice Section */}
            <div className="border-t border-slate-200 pt-4 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h4 className="text-xs font-extrabold uppercase tracking-wider text-slate-700">
                  Change Plan / Issue New Subscription Invoice
                </h4>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setBillingCycle("MONTHLY")}
                    className={`px-3 py-1 rounded-xl text-xs font-bold border ${
                      billingCycle === "MONTHLY" ? "bg-[#423A8E] text-white border-[#423A8E]" : "bg-slate-50 text-slate-600 border-slate-200"
                    }`}
                  >
                    Monthly
                  </button>
                  <button
                    type="button"
                    onClick={() => setBillingCycle("ANNUAL")}
                    className={`px-3 py-1 rounded-xl text-xs font-bold border ${
                      billingCycle === "ANNUAL" ? "bg-[#198754] text-white border-[#198754]" : "bg-slate-50 text-slate-600 border-slate-200"
                    }`}
                  >
                    Annual (2 Mo Free)
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                {(sub.available_plans || []).map((pl) => {
                  const amount = billingCycle === "ANNUAL" ? pl.price_inr_monthly * 10 : pl.price_inr_monthly;
                  return (
                    <button
                      type="button"
                      key={pl.code}
                      onClick={() => setSelectedPlan(pl.code)}
                      className={`p-3.5 rounded-2xl border text-left transition ${
                        selectedPlan === pl.code
                          ? "border-[#423A8E] bg-[#423A8E]/5 ring-2 ring-[#423A8E]/20"
                          : "border-slate-200 bg-slate-50 hover:border-slate-300"
                      }`}
                    >
                      <p className="text-xs font-extrabold text-[#423A8E] uppercase">{pl.name}</p>
                      <p className="text-base font-black text-[#1e2432] mt-1">
                        ₹{amount.toLocaleString()}
                        <span className="text-[10px] font-normal text-slate-500">
                          /{billingCycle === "ANNUAL" ? "yr" : "mo"}
                        </span>
                      </p>
                      <p className="text-[10px] text-slate-500 mt-1">{pl.department_limit_label}</p>
                    </button>
                  );
                })}
              </div>

              <div className="flex flex-wrap justify-end gap-2">
                <button
                  type="button"
                  disabled={upgrading}
                  onClick={() => handleCheckout(false)}
                  className="px-4 py-2.5 rounded-xl text-xs font-bold bg-amber-50 border border-amber-300 text-amber-900 hover:bg-amber-100 disabled:opacity-60"
                >
                  {upgrading ? "Processing..." : "🧾 Generate Unpaid Proforma Invoice"}
                </button>
                <button
                  type="button"
                  disabled={upgrading}
                  onClick={() => handleCheckout(true)}
                  className="px-5 py-2.5 rounded-xl text-xs font-bold bg-[#198754] hover:bg-[#157347] text-white shadow-sm disabled:opacity-60"
                >
                  {upgrading ? "Processing..." : "💳 Pay Now & Activate Plan"}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
