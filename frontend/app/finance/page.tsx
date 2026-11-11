"use client";

import { useEffect, useState } from "react";
import { api } from "@/lib/api";

type FeeStructureItem = {
  id: number;
  program_id: number;
  program_name: string;
  academic_year: string;
  quota: string;
  total_amount: number;
  items: { id: number; head_name: string; amount: number }[];
};

type StudentLedgerRow = {
  id: number;
  student_id: number;
  roll_no: string;
  student_name: string;
  email?: string;
  phone?: string;
  academic_year: string;
  total_due: number;
  total_paid: number;
  balance: number;
  status: "PAID" | "PARTIAL" | "UNPAID";
  payments_count: number;
};

type ReceiptDetails = {
  receipt_no: string;
  paid_at: string;
  amount_paid: number;
  payment_mode: string;
  transaction_ref?: string | null;
  notes?: string | null;
  college: {
    name: string;
    code: string;
    logo_url?: string | null;
    primary_color?: string | null;
  };
  student: {
    id: number;
    roll_no: string;
    name: string;
    email?: string | null;
    phone?: string | null;
    program: string;
    regulation: string;
  };
  ledger: {
    academic_year: string;
    total_due: number;
    total_paid: number;
    balance: number;
    status: string;
  };
};

export default function FinancePage() {
  const [user, setUser] = useState<any>(null);
  const [activeTab, setActiveTab] = useState<"cashier" | "ledgers" | "structures">("cashier");
  const [academicYear, setAcademicYear] = useState("2026-2027");

  // Stats
  const [stats, setStats] = useState<any>(null);

  // Ledgers State
  const [ledgers, setLedgers] = useState<StudentLedgerRow[]>([]);
  const [searchQuery, setSearchQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState("ALL");
  const [loadingLedgers, setLoadingLedgers] = useState(false);

  // Cashier Collection Form State
  const [selectedStudent, setSelectedStudent] = useState<StudentLedgerRow | null>(null);
  const [collectionAmount, setCollectionAmount] = useState<number | "">("");
  const [paymentMode, setPaymentMode] = useState("UPI");
  const [transactionRef, setTransactionRef] = useState("");
  const [paymentNotes, setPaymentNotes] = useState("");
  const [processingPayment, setProcessingPayment] = useState(false);
  const [cashierToast, setCashierToast] = useState("");

  // Receipt Modal State
  const [activeReceipt, setActiveReceipt] = useState<ReceiptDetails | null>(null);

  // Fee Structures State
  const [structures, setStructures] = useState<FeeStructureItem[]>([]);
  const [programs, setPrograms] = useState<any[]>([]);
  const [isNewStructOpen, setIsNewStructOpen] = useState(false);
  const [structProgId, setStructProgId] = useState<number | "">("");
  const [structQuota, setStructQuota] = useState("Merit");
  const [structHeads, setStructHeads] = useState<{ head_name: string; amount: number }[]>([
    { head_name: "Tuition Fee", amount: 45000 },
    { head_name: "Special Lab & Computing Fee", amount: 12000 },
    { head_name: "Examination Fee", amount: 5000 },
    { head_name: "Library & Sports Development", amount: 3000 },
  ]);
  const [savingStruct, setSavingStruct] = useState(false);

  // Student Ledger History Modal
  const [historyLedger, setHistoryLedger] = useState<any | null>(null);

  useEffect(() => {
    api.me().then((me) => setUser(me)).catch(() => {});
    loadStats();
    loadLedgers();
    loadStructures();
    api.listPrograms(1, 100).then((res) => {
      const pList = Array.isArray(res) ? res : (res as any)?.items || [];
      setPrograms(pList);
      if (pList.length > 0) setStructProgId(pList[0].id);
    }).catch(() => {});
  }, [academicYear]);

  async function loadStats() {
    try {
      const s = await api.getFinanceStats(academicYear);
      setStats(s);
    } catch {}
  }

  async function loadLedgers() {
    setLoadingLedgers(true);
    try {
      const list = await api.listStudentLedgers(academicYear, searchQuery, statusFilter);
      setLedgers(list || []);
    } catch (e) {
      console.error(e);
    } finally {
      setLoadingLedgers(false);
    }
  }

  async function loadStructures() {
    try {
      const res = await api.listFeeStructures(academicYear);
      setStructures(res || []);
    } catch {}
  }

  function handleSelectForPayment(row: StudentLedgerRow) {
    setSelectedStudent(row);
    setCollectionAmount(row.balance > 0 ? row.balance : "");
    setActiveTab("cashier");
  }

  async function handleCollectPayment(e: React.FormEvent) {
    e.preventDefault();
    if (!selectedStudent || !collectionAmount || Number(collectionAmount) <= 0) return;

    setProcessingPayment(true);
    setCashierToast("");

    try {
      const res = await api.collectFeePayment({
        student_id: selectedStudent.student_id,
        amount: Number(collectionAmount),
        payment_mode: paymentMode,
        transaction_ref: transactionRef || null,
        notes: paymentNotes || null,
        academic_year: academicYear,
      });

      setCashierToast(`✓ Payment collected! Receipt #${res.receipt_no}`);

      // Fetch and open printable receipt
      const rec = await api.getReceiptDetails(res.receipt_no);
      setActiveReceipt(rec);

      // Refresh ledgers and stats
      loadLedgers();
      loadStats();

      // Reset form
      setCollectionAmount("");
      setTransactionRef("");
      setPaymentNotes("");
    } catch (err: any) {
      setCashierToast(`⚠️ Error: ${err.message || "Payment collection failed"}`);
    } finally {
      setProcessingPayment(false);
    }
  }

  async function handleSaveNewStructure(e: React.FormEvent) {
    e.preventDefault();
    if (!structProgId) return;

    setSavingStruct(true);
    try {
      await api.createFeeStructure({
        program_id: Number(structProgId),
        academic_year: academicYear,
        quota: structQuota,
        items: structHeads,
      });
      setIsNewStructOpen(false);
      loadStructures();
      loadLedgers();
      loadStats();
    } catch (err: any) {
      alert(`Failed to save structure: ${err.message}`);
    } finally {
      setSavingStruct(false);
    }
  }

  async function handleViewHistory(studentId: number) {
    try {
      const h = await api.getStudentLedgerHistory(studentId, academicYear);
      setHistoryLedger(h);
    } catch (e: any) {
      alert(e.message);
    }
  }

  return (
    <div className="space-y-8 max-w-7xl mx-auto p-4 md:p-8 text-slate-800 min-h-screen">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-slate-200 pb-6">
        <div>
          <div className="flex items-center gap-2 text-xs font-semibold text-[#423A8E] mb-2">
            <span>CAMPUS ERP &amp; INSTITUTIONAL SUITE</span>
            <span>•</span>
            <span>PHASE 3: FEES &amp; FINANCE OPERATIONS</span>
          </div>
          <h1 className="text-3xl font-extrabold tracking-tight text-[#1e2432] flex items-center gap-3">
            <span>💳</span> Fees &amp; Financial Operations Hub
          </h1>
          <p className="text-xs text-slate-500 mt-1 max-w-2xl">
            Dynamic Multi-Tenant SaaS institutional billing, student ledger balancing, cashier payment desk, and
            branded receipt generation.
          </p>
        </div>

        {/* Academic Year Selector */}
        <div className="flex items-center gap-2 bg-slate-50 border border-slate-200 p-2 rounded-2xl">
          <span className="text-xs text-slate-500 font-bold px-2">Academic Year:</span>
          <select
            value={academicYear}
            onChange={(e) => setAcademicYear(e.target.value)}
            className="bg-white border border-slate-200 rounded-xl px-3 py-1.5 text-xs font-extrabold text-[#1e2432] focus:outline-none focus:border-[#423A8E]"
          >
            <option value="2026-2027">2026-2027</option>
            <option value="2025-2026">2025-2026</option>
            <option value="2024-2025">2024-2025</option>
          </select>
        </div>
      </div>

      {/* Financial Stats Ribbon */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        <div className="glass-panel p-4 rounded-2xl border border-slate-200 shadow-lg">
          <p className="text-[10px] uppercase font-bold text-slate-500 tracking-wider">Total Fees Collected</p>
          <div className="flex items-baseline justify-between mt-1">
            <span className="text-2xl font-black text-[#198754]">
              ₹{(stats?.total_collected || 0).toLocaleString("en-IN")}
            </span>
            <span className="text-xs text-[#198754]">💰 Inflow</span>
          </div>
        </div>

        <div className="glass-panel p-4 rounded-2xl border border-slate-200 shadow-lg">
          <p className="text-[10px] uppercase font-bold text-slate-500 tracking-wider">Outstanding Dues / Balance</p>
          <div className="flex items-baseline justify-between mt-1">
            <span className="text-2xl font-black text-[#DC3545]">
              ₹{(stats?.total_outstanding || 0).toLocaleString("en-IN")}
            </span>
            <span className="text-xs text-[#DC3545]">⚠️ Receivables</span>
          </div>
        </div>

        <div className="glass-panel p-4 rounded-2xl border border-slate-200 shadow-lg">
          <p className="text-[10px] uppercase font-bold text-slate-500 tracking-wider">Cleared / Fully Paid</p>
          <div className="flex items-baseline justify-between mt-1">
            <span className="text-2xl font-black text-[#1e2432]">{stats?.students_paid ?? 0}</span>
            <span className="text-xs text-[#423A8E]">✓ Eligible</span>
          </div>
        </div>

        <div className="glass-panel p-4 rounded-2xl border border-slate-200 shadow-lg">
          <p className="text-[10px] uppercase font-bold text-slate-500 tracking-wider">Partial &amp; Unpaid</p>
          <div className="flex items-baseline justify-between mt-1">
            <span className="text-2xl font-black text-amber-700">
              {(stats?.students_partial || 0) + (stats?.students_unpaid || 0)}
            </span>
            <span className="text-xs text-amber-700">⏱️ Dues Pending</span>
          </div>
        </div>
      </div>

      {/* Tabs */}
      <div className="flex items-center bg-slate-50 border border-slate-200 p-1.5 rounded-2xl max-w-xl">
        <button
          onClick={() => setActiveTab("cashier")}
          className={`flex-1 py-2 rounded-xl text-xs font-bold transition flex items-center justify-center gap-1.5 ${
            activeTab === "cashier" ? "bg-[#423A8E] text-white shadow-lg shadow-purple-600/30" : "text-slate-500 hover:text-[#1e2432]"
          }`}
        >
          <span>🧾</span> Cashier Desk
        </button>
        <button
          onClick={() => setActiveTab("ledgers")}
          className={`flex-1 py-2 rounded-xl text-xs font-bold transition flex items-center justify-center gap-1.5 ${
            activeTab === "ledgers" ? "bg-[#423A8E] text-white shadow-lg shadow-purple-600/30" : "text-slate-500 hover:text-[#1e2432]"
          }`}
        >
          <span>📋</span> Student Ledgers
        </button>
        <button
          onClick={() => setActiveTab("structures")}
          className={`flex-1 py-2 rounded-xl text-xs font-bold transition flex items-center justify-center gap-1.5 ${
            activeTab === "structures" ? "bg-[#423A8E] text-white shadow-lg shadow-purple-600/30" : "text-slate-500 hover:text-[#1e2432]"
          }`}
        >
          <span>⚙️</span> Fee Structures
        </button>
      </div>

      {/* TAB 1: CASHIER DESK */}
      {activeTab === "cashier" && (
        <div className="grid grid-cols-1 md:grid-cols-12 gap-6">
          {/* Left: Student Selector / Quick Lookup */}
          <div className="md:col-span-5 glass-panel p-6 rounded-2xl border border-slate-200 space-y-4">
            <h2 className="text-base font-bold text-[#1e2432] flex items-center gap-2">
              <span>🔍</span> 1. Select Student for Collection
            </h2>

            <div className="space-y-2">
              <input
                type="text"
                placeholder="Search by Roll No or Student Name..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                onKeyDown={(e) => e.key === "Enter" && loadLedgers()}
                className="w-full bg-white border border-slate-200 rounded-xl px-3 py-2 text-xs font-medium text-[#1e2432] focus:outline-none focus:border-[#423A8E]"
              />
              <button
                type="button"
                onClick={loadLedgers}
                className="w-full py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-[11px] transition"
              >
                Find Student
              </button>
            </div>

            <div className="space-y-1.5 max-h-96 overflow-y-auto pr-1">
              {ledgers.slice(0, 15).map((l) => (
                <div
                  key={l.id}
                  onClick={() => handleSelectForPayment(l)}
                  className={`p-3 rounded-xl border transition cursor-pointer flex items-center justify-between ${
                    selectedStudent?.id === l.id
                      ? "bg-[#423A8E]/10 border-[#423A8E]/50 shadow-md"
                      : "bg-white border-slate-200 hover:bg-slate-100"
                  }`}
                >
                  <div>
                    <p className="text-xs font-extrabold text-[#1e2432] font-mono">{l.roll_no}</p>
                    <p className="text-[11px] text-slate-700">{l.student_name}</p>
                  </div>
                  <div className="text-right">
                    <p className="text-xs font-extrabold text-[#DC3545] font-mono">
                      Due: ₹{l.balance.toLocaleString("en-IN")}
                    </p>
                    <span
                      className={`text-[9px] px-2 py-0.5 rounded-full font-bold uppercase ${
                        l.status === "PAID"
                          ? "bg-[#198754]/10 text-[#198754]"
                          : l.status === "PARTIAL"
                          ? "bg-amber-500/10 text-amber-700"
                          : "bg-[#DC3545]/10 text-[#DC3545]"
                      }`}
                    >
                      {l.status}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Right: Payment Entry & Receipt Trigger */}
          <div className="md:col-span-7 glass-panel p-6 rounded-2xl border border-slate-200 space-y-6">
            <h2 className="text-base font-bold text-[#1e2432] flex items-center gap-2">
              <span>💳</span> 2. Payment Entry &amp; Receipt Generator
            </h2>

            {selectedStudent ? (
              <form onSubmit={handleCollectPayment} className="space-y-4">
                {/* Selected Student Banner */}
                <div className="p-4 rounded-xl bg-white border border-slate-200 flex items-center justify-between">
                  <div>
                    <span className="text-[10px] text-[#423A8E] font-bold uppercase">Candidate Selected</span>
                    <h3 className="text-sm font-black text-[#1e2432]">{selectedStudent.student_name}</h3>
                    <p className="text-xs text-slate-500 font-mono">{selectedStudent.roll_no}</p>
                  </div>
                  <div className="text-right">
                    <p className="text-xs text-slate-500">Assessed Fee: ₹{selectedStudent.total_due.toLocaleString("en-IN")}</p>
                    <p className="text-xs text-[#198754]">Paid: ₹{selectedStudent.total_paid.toLocaleString("en-IN")}</p>
                    <p className="text-sm font-black text-[#DC3545]">
                      Balance: ₹{selectedStudent.balance.toLocaleString("en-IN")}
                    </p>
                  </div>
                </div>

                {/* Amount to Collect */}
                <div>
                  <label className="text-xs font-bold text-slate-700 block mb-1">
                    Amount to Collect (INR ₹) *
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    min="1"
                    required
                    value={collectionAmount}
                    onChange={(e) => setCollectionAmount(Number(e.target.value))}
                    className="w-full bg-white border border-slate-200 rounded-xl px-3 py-2 text-sm font-black text-[#198754] font-mono focus:outline-none focus:border-[#423A8E]"
                  />
                </div>

                {/* Mode & Ref */}
                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <label className="text-xs font-bold text-slate-700 block mb-1">
                      Payment Mode *
                    </label>
                    <select
                      value={paymentMode}
                      onChange={(e) => setPaymentMode(e.target.value)}
                      className="w-full bg-white border border-slate-200 rounded-xl px-3 py-2 text-xs font-bold text-[#1e2432] focus:outline-none focus:border-[#423A8E]"
                    >
                      <option value="UPI">UPI (GooglePay / PhonePe / Paytm)</option>
                      <option value="CASH">Cash Over Counter</option>
                      <option value="CARD">Debit / Credit Card (POS)</option>
                      <option value="NET_BANKING">Net Banking / NEFT / RTGS</option>
                      <option value="CHEQUE">Demand Draft / Cheque</option>
                    </select>
                  </div>

                  <div>
                    <label className="text-xs font-bold text-slate-700 block mb-1">
                      Transaction Reference / UTR No
                    </label>
                    <input
                      type="text"
                      placeholder="e.g. UPI-123456789 / CHQ-991"
                      value={transactionRef}
                      onChange={(e) => setTransactionRef(e.target.value)}
                      className="w-full bg-white border border-slate-200 rounded-xl px-3 py-2 text-xs font-medium text-[#1e2432] focus:outline-none focus:border-[#423A8E]"
                    />
                  </div>
                </div>

                {/* Notes */}
                <div>
                  <label className="text-xs font-bold text-slate-700 block mb-1">
                    Remarks / Installment Label
                  </label>
                  <input
                    type="text"
                    placeholder="e.g. First semester installment"
                    value={paymentNotes}
                    onChange={(e) => setPaymentNotes(e.target.value)}
                    className="w-full bg-white border border-slate-200 rounded-xl px-3 py-2 text-xs font-medium text-[#1e2432] focus:outline-none focus:border-[#423A8E]"
                  />
                </div>

                {cashierToast && (
                  <div
                    className={`p-3 rounded-xl text-xs font-bold ${
                      cashierToast.startsWith("✓")
                        ? "bg-[#198754]/10 text-[#198754] border border-[#198754]/30"
                        : "bg-[#DC3545]/10 text-[#DC3545] border border-[#DC3545]/30"
                    }`}
                  >
                    {cashierToast}
                  </div>
                )}

                <button
                  type="submit"
                  disabled={processingPayment}
                  className="w-full py-3 rounded-xl bg-[#423A8E] hover:bg-[#352e75] text-white font-black text-xs shadow-lg shadow-purple-600/30 flex items-center justify-center gap-2 transition active:scale-95 disabled:opacity-50"
                >
                  {processingPayment ? "Processing Transaction..." : "🧾 Collect Payment & Issue Official Receipt"}
                </button>
              </form>
            ) : (
              <div className="text-center py-12 border-2 border-dashed border-slate-200 rounded-2xl space-y-2">
                <span className="text-3xl block">👈</span>
                <p className="text-xs font-bold text-slate-700">Select a student from the left panel</p>
                <p className="text-[11px] text-slate-500">Pick any student to collect fees or view dues</p>
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 2: STUDENT LEDGERS */}
      {activeTab === "ledgers" && (
        <div className="space-y-4">
          <div className="flex flex-col sm:flex-row items-center justify-between gap-3">
            <div className="flex items-center gap-2 w-full sm:w-auto">
              <input
                type="text"
                placeholder="Search by Roll No or Name..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                onKeyDown={(e) => e.key === "Enter" && loadLedgers()}
                className="bg-white border border-slate-200 rounded-xl px-3 py-1.5 text-xs text-[#1e2432] focus:outline-none focus:border-[#423A8E] w-64"
              />
              <button
                onClick={loadLedgers}
                className="px-3 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-xs font-bold"
              >
                Search
              </button>
            </div>

            {/* Status Filter */}
            <div className="flex items-center bg-slate-50 border border-slate-200 p-1 rounded-xl">
              {(["ALL", "UNPAID", "PARTIAL", "PAID"] as const).map((st) => (
                <button
                  key={st}
                  onClick={() => {
                    setStatusFilter(st);
                    setTimeout(loadLedgers, 50);
                  }}
                  className={`px-3 py-1 rounded-lg text-xs font-bold transition ${
                    statusFilter === st ? "bg-[#423A8E] text-white" : "text-slate-500 hover:text-[#1e2432]"
                  }`}
                >
                  {st}
                </button>
              ))}
            </div>
          </div>

          <div className="glass-panel rounded-2xl border border-slate-200 overflow-hidden shadow-xl">
            <table className="w-full text-left text-xs text-slate-700">
              <thead className="bg-white text-slate-500 uppercase text-[10px] tracking-wider border-b border-slate-200">
                <tr>
                  <th className="px-4 py-3">Roll No</th>
                  <th className="px-4 py-3">Student Name</th>
                  <th className="px-4 py-3">Academic Year</th>
                  <th className="px-4 py-3">Assessed Fee</th>
                  <th className="px-4 py-3">Total Paid</th>
                  <th className="px-4 py-3">Outstanding Balance</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {ledgers.map((l) => (
                  <tr key={l.id} className="hover:bg-slate-100 transition">
                    <td className="px-4 py-2.5 font-extrabold text-[#1e2432] font-mono">{l.roll_no}</td>
                    <td className="px-4 py-2.5 font-medium">{l.student_name}</td>
                    <td className="px-4 py-2.5 text-slate-500">{l.academic_year}</td>
                    <td className="px-4 py-2.5 font-mono text-slate-700">₹{l.total_due.toLocaleString("en-IN")}</td>
                    <td className="px-4 py-2.5 font-mono text-[#198754] font-bold">
                      ₹{l.total_paid.toLocaleString("en-IN")}
                    </td>
                    <td className="px-4 py-2.5 font-mono text-[#DC3545] font-black">
                      ₹{l.balance.toLocaleString("en-IN")}
                    </td>
                    <td className="px-4 py-2.5">
                      <span
                        className={`px-2.5 py-1 rounded-full text-[10px] font-bold uppercase ${
                          l.status === "PAID"
                            ? "bg-[#198754]/10 border border-[#198754]/30 text-[#198754]"
                            : l.status === "PARTIAL"
                            ? "bg-amber-500/10 border border-amber-500/30 text-amber-700"
                            : "bg-[#DC3545]/10 border border-[#DC3545]/30 text-[#DC3545]"
                        }`}
                      >
                        {l.status}
                      </span>
                    </td>
                    <td className="px-4 py-2.5">
                      <div className="flex items-center gap-1.5">
                        <button
                          onClick={() => handleSelectForPayment(l)}
                          className="px-2.5 py-1 rounded-lg bg-[#423A8E] hover:bg-[#352e75] text-white text-[11px] font-bold transition"
                        >
                          Collect
                        </button>
                        <button
                          onClick={() => handleViewHistory(l.student_id)}
                          className="px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 text-[11px] font-bold transition"
                        >
                          History
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB 3: FEE STRUCTURES */}
      {activeTab === "structures" && (
        <div className="space-y-6">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-base font-bold text-[#1e2432]">Program Fee Structures</h2>
              <p className="text-xs text-slate-500">Configure itemized fee heads per academic year and quota.</p>
            </div>
            <button
              onClick={() => setIsNewStructOpen(true)}
              className="px-4 py-2 rounded-xl bg-[#423A8E] hover:bg-[#352e75] text-white font-extrabold text-xs shadow-lg shadow-purple-600/30 transition flex items-center gap-1.5"
            >
              <span>+</span> Create Program Fee Structure
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {structures.map((s) => (
              <div
                key={s.id}
                className="glass-panel p-5 rounded-2xl border border-slate-200 space-y-3"
              >
                <div className="flex items-center justify-between border-b border-slate-200 pb-3">
                  <div>
                    <span className="text-[10px] text-[#423A8E] font-bold uppercase">{s.quota} Quota</span>
                    <h3 className="text-sm font-black text-[#1e2432]">{s.program_name}</h3>
                    <p className="text-[11px] text-slate-500">{s.academic_year}</p>
                  </div>
                  <div className="text-right">
                    <span className="text-[10px] text-slate-500 uppercase font-semibold">Total Assessed</span>
                    <p className="text-xl font-black text-[#198754] font-mono">
                      ₹{s.total_amount.toLocaleString("en-IN")}
                    </p>
                  </div>
                </div>

                <div className="space-y-1.5 text-xs">
                  <p className="text-[10px] text-slate-500 uppercase font-bold tracking-wider">Fee Heads Breakdown:</p>
                  {s.items.map((it) => (
                    <div key={it.id} className="flex justify-between text-slate-700">
                      <span>{it.head_name}</span>
                      <span className="font-mono text-[#1e2432] font-bold">₹{it.amount.toLocaleString("en-IN")}</span>
                    </div>
                  ))}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* CREATE FEE STRUCTURE MODAL */}
      {isNewStructOpen && (
        <div className="fixed inset-0 z-50 bg-slate-50 flex items-center justify-center p-4">
          <form
            onSubmit={handleSaveNewStructure}
            className="glass-panel border border-slate-200 p-6 rounded-3xl max-w-lg w-full space-y-4 shadow-2xl"
          >
            <h3 className="text-base font-black text-[#1e2432]">Create Program Fee Structure</h3>

            <div>
              <label className="text-xs font-bold text-slate-700 block mb-1">Select Program *</label>
              <select
                value={structProgId}
                onChange={(e) => setStructProgId(Number(e.target.value))}
                className="w-full bg-white border border-slate-200 rounded-xl px-3 py-2 text-xs font-bold text-[#1e2432] focus:outline-none"
              >
                {programs.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name} ({p.degree || p.level})
                  </option>
                ))}
              </select>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="text-xs font-bold text-slate-700 block mb-1">Quota Category</label>
                <select
                  value={structQuota}
                  onChange={(e) => setStructQuota(e.target.value)}
                  className="w-full bg-white border border-slate-200 rounded-xl px-3 py-2 text-xs font-bold text-[#1e2432] focus:outline-none"
                >
                  <option value="Merit">Merit (Govt Quota)</option>
                  <option value="Management">Management Quota</option>
                  <option value="NRI">NRI / Special Quota</option>
                </select>
              </div>

              <div>
                <label className="text-xs font-bold text-slate-700 block mb-1">Academic Year</label>
                <input
                  type="text"
                  value={academicYear}
                  disabled
                  className="w-full bg-white border border-slate-200 rounded-xl px-3 py-2 text-xs font-bold text-slate-500"
                />
              </div>
            </div>

            {/* Fee Heads List */}
            <div className="space-y-2">
              <label className="text-xs font-bold text-slate-700 block">Itemized Fee Heads</label>
              {structHeads.map((h, idx) => (
                <div key={idx} className="flex gap-2">
                  <input
                    type="text"
                    value={h.head_name}
                    onChange={(e) => {
                      const updated = [...structHeads];
                      updated[idx].head_name = e.target.value;
                      setStructHeads(updated);
                    }}
                    className="flex-1 bg-white border border-slate-200 rounded-lg px-2.5 py-1 text-xs text-[#1e2432]"
                  />
                  <input
                    type="number"
                    value={h.amount}
                    onChange={(e) => {
                      const updated = [...structHeads];
                      updated[idx].amount = Number(e.target.value);
                      setStructHeads(updated);
                    }}
                    className="w-28 bg-white border border-slate-200 rounded-lg px-2.5 py-1 text-xs text-[#198754] font-mono"
                  />
                </div>
              ))}
            </div>

            <div className="pt-2 border-t border-slate-200 flex items-center justify-between">
              <span className="text-xs text-slate-500">
                Total: ₹{structHeads.reduce((acc, h) => acc + h.amount, 0).toLocaleString("en-IN")}
              </span>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => setIsNewStructOpen(false)}
                  className="px-3 py-1.5 rounded-lg bg-slate-100 text-xs font-bold"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={savingStruct}
                  className="px-4 py-1.5 rounded-lg bg-[#423A8E] text-white text-xs font-bold shadow"
                >
                  {savingStruct ? "Saving..." : "Save Structure"}
                </button>
              </div>
            </div>
          </form>
        </div>
      )}

      {/* PRINTABLE OFFICIAL RECEIPT MODAL */}
      {activeReceipt && (
        <div className="fixed inset-0 z-50 bg-slate-50 flex items-center justify-center p-4">
          <div className="bg-white text-slate-950 rounded-3xl p-8 max-w-xl w-full shadow-2xl space-y-6 animate-fade-in">
            {/* Header with College Letterhead */}
            <div className="text-center border-b-2 border-slate-900 pb-4 space-y-1">
              {activeReceipt.college.logo_url && (
                <img
                  src={activeReceipt.college.logo_url}
                  alt="College Logo"
                  className="h-12 w-12 mx-auto rounded-xl object-contain mb-1"
                />
              )}
              <h2 className="text-xl font-black uppercase tracking-wider">{activeReceipt.college.name}</h2>
              <p className="text-[11px] text-slate-600 font-semibold tracking-wider">
                FINANCE &amp; ACCOUNTS DEPARTMENT • OFFICIAL FEE RECEIPT
              </p>
              <div className="inline-block px-3 py-0.5 rounded-full bg-emerald-100 text-emerald-800 text-[10px] font-extrabold uppercase mt-1">
                ✓ PAYMENT CONFIRMED
              </div>
            </div>

            {/* Receipt Details Box */}
            <div className="space-y-3 text-xs leading-relaxed">
              <div className="flex justify-between border-b border-slate-200 pb-1.5">
                <span className="text-slate-500">Receipt No:</span>
                <span className="font-extrabold font-mono text-purple-900">{activeReceipt.receipt_no}</span>
              </div>
              <div className="flex justify-between border-b border-slate-200 pb-1.5">
                <span className="text-slate-500">Date &amp; Time:</span>
                <span className="font-medium">{new Date(activeReceipt.paid_at).toLocaleString()}</span>
              </div>
              <div className="flex justify-between border-b border-slate-200 pb-1.5">
                <span className="text-slate-500">Student Name:</span>
                <span className="font-bold text-slate-900">{activeReceipt.student.name}</span>
              </div>
              <div className="flex justify-between border-b border-slate-200 pb-1.5">
                <span className="text-slate-500">Roll No / USN:</span>
                <span className="font-extrabold font-mono text-slate-900">{activeReceipt.student.roll_no}</span>
              </div>
              <div className="flex justify-between border-b border-slate-200 pb-1.5">
                <span className="text-slate-500">Program / Degree:</span>
                <span className="font-medium text-slate-800">{activeReceipt.student.program}</span>
              </div>
              <div className="flex justify-between border-b border-slate-200 pb-1.5">
                <span className="text-slate-500">Payment Mode:</span>
                <span className="font-bold text-slate-800">{activeReceipt.payment_mode}</span>
              </div>
              {activeReceipt.transaction_ref && (
                <div className="flex justify-between border-b border-slate-200 pb-1.5">
                  <span className="text-slate-500">Transaction Reference:</span>
                  <span className="font-mono text-slate-700">{activeReceipt.transaction_ref}</span>
                </div>
              )}

              {/* Amount Highlight */}
              <div className="bg-slate-50 p-4 rounded-2xl border border-slate-200 flex items-center justify-between mt-2">
                <div>
                  <span className="text-[10px] text-slate-500 font-bold uppercase">Amount Received</span>
                  <p className="text-2xl font-black text-emerald-700 font-mono">
                    ₹{activeReceipt.amount_paid.toLocaleString("en-IN")}
                  </p>
                </div>
                <div className="text-right">
                  <span className="text-[10px] text-slate-500 font-bold uppercase">Remaining Dues</span>
                  <p className="text-sm font-bold text-rose-600 font-mono">
                    ₹{activeReceipt.ledger.balance.toLocaleString("en-IN")}
                  </p>
                </div>
              </div>
            </div>

            {/* Signatures */}
            <div className="pt-6 border-t border-slate-200 flex justify-between items-end text-xs font-bold text-slate-700">
              <div>
                <p>Cashier / Receiving Officer</p>
              </div>
              <div className="text-right">
                <p>Finance Officer / Bursar</p>
              </div>
            </div>

            {/* Modal Actions */}
            <div className="pt-4 flex justify-end gap-2 border-t border-slate-200">
              <button
                onClick={() => window.print()}
                className="px-5 py-2.5 rounded-xl bg-[#423A8E] text-white font-extrabold text-xs shadow hover:bg-[#352e75] transition"
              >
                🖨️ Print Receipt
              </button>
              <button
                onClick={() => setActiveReceipt(null)}
                className="px-4 py-2.5 rounded-xl bg-slate-200 text-slate-800 font-bold text-xs hover:bg-slate-300 transition"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      {/* STUDENT HISTORY MODAL */}
      {historyLedger && (
        <div className="fixed inset-0 z-50 bg-slate-50 flex items-center justify-center p-4">
          <div className="glass-panel border border-slate-200 p-6 rounded-3xl max-w-xl w-full space-y-4 shadow-2xl">
            <div className="flex items-center justify-between border-b border-slate-200 pb-3">
              <div>
                <h3 className="text-base font-bold text-[#1e2432]">Student Payment History</h3>
                <p className="text-xs text-slate-500">Academic Year {historyLedger.academic_year}</p>
              </div>
              <button
                onClick={() => setHistoryLedger(null)}
                className="text-slate-500 hover:text-[#1e2432] text-sm font-bold"
              >
                ✕
              </button>
            </div>

            <div className="grid grid-cols-3 gap-3 text-center">
              <div className="p-3 bg-white rounded-xl">
                <span className="text-[10px] text-slate-500 uppercase">Assessed</span>
                <p className="text-sm font-bold text-[#1e2432]">₹{historyLedger.total_due.toLocaleString("en-IN")}</p>
              </div>
              <div className="p-3 bg-white rounded-xl">
                <span className="text-[10px] text-slate-500 uppercase">Paid</span>
                <p className="text-sm font-bold text-[#198754]">₹{historyLedger.total_paid.toLocaleString("en-IN")}</p>
              </div>
              <div className="p-3 bg-white rounded-xl">
                <span className="text-[10px] text-slate-500 uppercase">Balance</span>
                <p className="text-sm font-bold text-[#DC3545]">₹{historyLedger.balance.toLocaleString("en-IN")}</p>
              </div>
            </div>

            <div className="space-y-2 max-h-60 overflow-y-auto">
              <p className="text-xs font-bold text-slate-500">Issued Receipts:</p>
              {historyLedger.transactions.map((tx: any) => (
                <div key={tx.id} className="p-3 bg-white rounded-xl flex items-center justify-between border border-slate-200">
                  <div>
                    <p className="text-xs font-bold text-[#423A8E] font-mono">{tx.receipt_no}</p>
                    <p className="text-[10px] text-slate-500">{new Date(tx.paid_at).toLocaleDateString()} • {tx.payment_mode}</p>
                  </div>
                  <div className="text-right">
                    <p className="text-sm font-bold text-[#198754] font-mono">₹{tx.amount_paid.toLocaleString("en-IN")}</p>
                    <button
                      onClick={async () => {
                        const rec = await api.getReceiptDetails(tx.receipt_no);
                        setActiveReceipt(rec);
                      }}
                      className="text-[10px] text-[#423A8E] hover:underline font-bold"
                    >
                      Print Receipt ➔
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
