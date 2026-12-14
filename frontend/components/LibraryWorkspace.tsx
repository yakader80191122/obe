"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { api } from "@/lib/api";

export function LibraryWorkspace({ section = "all" }: { section?: "all" | "circulation" | "catalog" }) {
  const [me, setMe] = useState<any>(null);
  const [activeTab, setActiveTab] = useState<"circulation" | "catalog" | "mybooks" | "policy">(
    section === "catalog" ? "catalog" : "circulation"
  );
  const [loading, setLoading] = useState(true);
  const [toast, setToast] = useState("");
  const [error, setError] = useState<string | null>(null);

  // Analytics & Policy
  const [analytics, setAnalytics] = useState<any>(null);
  const [policy, setPolicy] = useState<any>({
    student_max_books: 4,
    student_loan_days: 14,
    faculty_max_books: 10,
    faculty_loan_days: 30,
    daily_fine_amount: 2.0,
    allow_reservations: true,
  });

  // Catalog & Circulation Lists
  const [titles, setTitles] = useState<any[]>([]);
  const [searchQuery, setSearchQuery] = useState("");
  const [catFilter, setCatFilter] = useState("");
  const [circulations, setCirculations] = useState<any[]>([]);
  const [circFilter, setCircFilter] = useState("ISSUED");
  const [myBooks, setMyBooks] = useState<any[]>([]);
  const [reservations, setReservations] = useState<any[]>([]);

  // Patrons for Issue Desk
  const [students, setStudents] = useState<any[]>([]);
  const [staffUsers, setStaffUsers] = useState<any[]>([]);

  // Issue Form State
  const [issueAccession, setIssueAccession] = useState("");
  const [issueBorrowerType, setIssueBorrowerType] = useState<"STUDENT" | "STAFF">("STUDENT");
  const [issueStudentId, setIssueStudentId] = useState<number | "">("");
  const [issueStaffId, setIssueStaffId] = useState<number | "">("");
  const [issuingBusy, setIssuingBusy] = useState(false);

  // Modal: Add Title
  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  const [tTitle, setTTitle] = useState("");
  const [tAuthor, setTAuthor] = useState("");
  const [tIsbn, setTIsbn] = useState("");
  const [tPublisher, setTPublisher] = useState("");
  const [tCategory, setTCategory] = useState("TEXTBOOK");
  const [tDept, setTDept] = useState("");
  const [tCallNo, setTCallNo] = useState("");
  const [tReadingLevel, setTReadingLevel] = useState("");
  const [tDigitalUrl, setTDigitalUrl] = useState("");
  const [tRefOnly, setTRefOnly] = useState(false);
  const [tCopiesCount, setTCopiesCount] = useState(2);
  const [tAccPrefix, setTAccPrefix] = useState("LIB");
  const [tShelfLoc, setTShelfLoc] = useState("Rack A1");
  const [addingTitle, setAddingTitle] = useState(false);

  const loadAll = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const userMe = await api.me();
      setMe(userMe);

      const perms: string[] = userMe.permissions || ["*"];
      const hasP = (k: string) =>
        perms.includes("*") || perms.includes(k) || perms.includes(`${k.split(".")[0]}.*`);

      const canCirculate = hasP("library.circulation.issue");
      const canManageCatalog = hasP("library.catalog.manage");

      if (section === "catalog") {
        setActiveTab("catalog");
      } else if (!canCirculate && activeTab === "circulation") {
        setActiveTab(section === "circulation" ? "mybooks" : "catalog");
      }

      const [anaRes, polRes, titRes, myRes, resvRes] = await Promise.all([
        api.getLibraryAnalytics().catch(() => null),
        api.getLibraryPolicy().catch(() => null),
        api.listLibraryTitles(searchQuery || undefined, catFilter || undefined).catch(() => []),
        api.getMyLibraryBooks().catch(() => []),
        api.listLibraryReservations().catch(() => []),
      ]);

      setAnalytics(anaRes);
      if (polRes) setPolicy(polRes);
      setTitles(Array.isArray(titRes) ? titRes : []);
      setMyBooks(Array.isArray(myRes) ? myRes : []);
      setReservations(Array.isArray(resvRes) ? resvRes : []);

      if (canCirculate || canManageCatalog) {
        const [cList, stuList, usrList] = await Promise.all([
          api.listLibraryCirculation(circFilter).catch(() => []),
          api.listStudents().catch(() => []),
          api.listUsers(1, 100).catch(() => []),
        ]);
        setCirculations(Array.isArray(cList) ? cList : []);
        setStudents(Array.isArray(stuList) ? stuList : []);
        setStaffUsers(Array.isArray(usrList) ? usrList : []);
      }
    } catch (e: any) {
      setError(e?.message || "Failed to load library module");
    } finally {
      setLoading(false);
    }
  }, [searchQuery, catFilter, circFilter]);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  const userPerms: string[] = me?.permissions || ["*"];
  const hasPerm = (k: string) =>
    userPerms.includes("*") || userPerms.includes(k) || userPerms.includes(`${k.split(".")[0]}.*`);
  const canCirculate = hasPerm("library.circulation.issue");
  const canCatalog = hasPerm("library.catalog.manage");
  const isSchoolMode = me?.institution_config?.institution_type === "SCHOOL_K12";

  async function handleIssueBook(e: React.FormEvent) {
    e.preventDefault();
    if (!issueAccession.trim()) return;
    setIssuingBusy(true);
    try {
      await api.issueLibraryBook({
        accession_no: issueAccession.trim(),
        borrower_type: issueBorrowerType,
        student_id: issueBorrowerType === "STUDENT" ? Number(issueStudentId) : null,
        staff_user_id: issueBorrowerType === "STAFF" ? Number(issueStaffId) : null,
      });
      setIssueAccession("");
      await loadAll();
      setToast("✓ Book issued successfully!");
    } catch (e: any) {
      alert(e?.message || "Could not issue book");
    } finally {
      setIssuingBusy(false);
    }
  }

  async function handleReturn(circ: any) {
    const markFinePaid =
      circ.fine_amount > 0
        ? window.confirm(`Overdue fine ₹${circ.fine_amount} accrued. Mark fine as PAID now? (Cancel = mark Unpaid)`)
        : true;
    try {
      const res = await api.returnLibraryBook(circ.id, { fine_paid: markFinePaid, condition: "GOOD" });
      await loadAll();
      setToast(`Returned "${circ.book_title}" (Fine: ₹${res.fine_amount})`);
    } catch (e: any) {
      alert(e?.message || "Failed to return book");
    }
  }

  async function handleRenew(circId: number) {
    try {
      const res = await api.renewLibraryBook(circId);
      await loadAll();
      setToast(`✓ Renewed! New due date: ${res.due_date}`);
    } catch (e: any) {
      alert(e?.message || "Cannot renew");
    }
  }

  async function handleAddTitle(e: React.FormEvent) {
    e.preventDefault();
    setAddingTitle(true);
    try {
      await api.createLibraryTitle({
        title: tTitle,
        author: tAuthor,
        isbn: tIsbn || null,
        publisher: tPublisher || null,
        category: tCategory,
        department_or_subject: tDept || null,
        call_number: tCallNo || null,
        reading_level: tReadingLevel || null,
        digital_url: tDigitalUrl || null,
        is_reference_only: tRefOnly,
        initial_copies: Number(tCopiesCount),
        accession_prefix: tAccPrefix || "LIB",
        shelf_location: tShelfLoc || null,
      });
      setTTitle("");
      setTAuthor("");
      setTIsbn("");
      setTPublisher("");
      setTDept("");
      setTCallNo("");
      setTDigitalUrl("");
      setTRefOnly(false);
      setIsAddModalOpen(false);
      await loadAll();
      setToast("✓ Book added with accession barcodes!");
    } catch (e: any) {
      alert(e?.message || "Failed to add book title");
    } finally {
      setAddingTitle(false);
    }
  }

  async function handleAddMoreCopies(titleId: number) {
    const countStr = window.prompt("How many new accession copies to generate?", "2");
    if (!countStr) return;
    const count = Math.max(1, Math.min(50, Number(countStr) || 1));
    try {
      await api.addLibraryCopies(titleId, { count, accession_prefix: "LIB" });
      await loadAll();
      setToast(`✓ Generated ${count} new barcoded copy/copies!`);
    } catch (e: any) {
      alert(e?.message || "Failed to add copies");
    }
  }

  async function handleSavePolicy(e: React.FormEvent) {
    e.preventDefault();
    try {
      await api.updateLibraryPolicy({
        student_max_books: Number(policy.student_max_books),
        student_loan_days: Number(policy.student_loan_days),
        faculty_max_books: Number(policy.faculty_max_books),
        faculty_loan_days: Number(policy.faculty_loan_days),
        daily_fine_amount: Number(policy.daily_fine_amount),
        allow_reservations: Boolean(policy.allow_reservations),
      });
      await loadAll();
      setToast("✓ Library lending policy updated!");
    } catch (e: any) {
      alert(e?.message || "Failed to update policy");
    }
  }

  return (
    <div className="min-h-screen bg-[#f4f6fa] text-slate-800 p-6 md:p-8 space-y-6">
      {toast && (
        <div className="fixed top-20 right-5 z-50 p-4 rounded-2xl bg-[#198754]/10 border border-[#198754]/30 text-[#198754] text-xs font-bold shadow-2xl flex items-center gap-3 backdrop-blur-md">
          <span>{toast}</span>
          <button onClick={() => setToast("")} className="font-bold">✕</button>
        </div>
      )}

      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-slate-200 pb-6">
        <div>
          <span className="text-xs font-semibold px-2.5 py-0.5 rounded-full bg-[#423A8E]/10 text-[#423A8E] border border-[#423A8E]/30">
            {section === "catalog"
              ? "ISBN BOOK CATALOG, COPIES & E-LIBRARY"
              : section === "circulation"
                ? "BARCODE CIRCULATION DESK, ISSUE & FINES"
                : isSchoolMode
                  ? "SCHOOL LIBRARY & READING HUB"
                  : "CENTRAL ACADEMIC & DIGITAL LIBRARY"}
          </span>
          <h1 className="text-2xl md:text-3xl font-extrabold text-[#1e2432] mt-2 flex items-center gap-2.5">
            <span>{section === "catalog" ? "🗂️" : "📚"}</span>{" "}
            {section === "catalog"
              ? "Book Catalog & Digital Repository"
              : section === "circulation"
                ? "Library Circulation & Issue Desk"
                : "Library Management & Operations"}
          </h1>
          <p className="text-xs text-slate-500 mt-1 max-w-2xl">
            {section === "catalog"
              ? "Search books by title/ISBN/subject, manage rack locations, generate accession barcodes, and link digital e-journals."
              : "Operate issue/return barcode desk, manage overdue fines, patron holds/reservations, and lending rules."}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {section !== "catalog" && (
            <Link
              href="/library/catalog"
              className="px-3.5 py-2.5 rounded-xl text-xs font-bold bg-white border border-slate-300 text-[#423A8E] hover:border-[#423A8E] shadow-xs"
            >
              🗂️ Open Book Catalog →
            </Link>
          )}
          {section !== "circulation" && canCirculate && (
            <Link
              href="/library"
              className="px-3.5 py-2.5 rounded-xl text-xs font-bold bg-white border border-slate-300 text-[#423A8E] hover:border-[#423A8E] shadow-xs"
            >
              📚 Open Circulation Desk →
            </Link>
          )}
          {canCatalog && (
            <button
              onClick={() => setIsAddModalOpen(true)}
              className="px-4 py-2.5 rounded-xl text-xs font-bold bg-[#423A8E] hover:bg-[#352e75] text-white shadow-lg shadow-indigo-600/20"
            >
              + Add Book / E-Resource
            </button>
          )}
        </div>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-2 md:grid-cols-6 gap-3">
        <div className="glass-panel p-4 rounded-2xl border border-slate-200 ">
          <span className="text-[10px] font-bold uppercase text-slate-500">Catalog Titles</span>
          <p className="text-xl font-black text-[#1e2432] mt-1">{analytics?.total_titles ?? 0}</p>
        </div>
        <div className="glass-panel p-4 rounded-2xl border border-slate-200 ">
          <span className="text-[10px] font-bold uppercase text-slate-500">Total Copies</span>
          <p className="text-xl font-black text-[#423A8E] mt-1">{analytics?.total_copies ?? 0}</p>
        </div>
        <div className="glass-panel p-4 rounded-2xl border border-slate-200 ">
          <span className="text-[10px] font-bold uppercase text-slate-500">Available</span>
          <p className="text-xl font-black text-[#198754] mt-1">{analytics?.available_copies ?? 0}</p>
        </div>
        <div className="glass-panel p-4 rounded-2xl border border-slate-200 ">
          <span className="text-[10px] font-bold uppercase text-slate-500">Issued Out</span>
          <p className="text-xl font-black text-[#423A8E] mt-1">{analytics?.issued_copies ?? 0}</p>
        </div>
        <div className="glass-panel p-4 rounded-2xl border border-slate-200 ">
          <span className="text-[10px] font-bold uppercase text-slate-500">Overdue Books</span>
          <p className="text-xl font-black text-[#DC3545] mt-1">{analytics?.overdue_count ?? 0}</p>
        </div>
        <div className="glass-panel p-4 rounded-2xl border border-slate-200 ">
          <span className="text-[10px] font-bold uppercase text-slate-500">Unpaid Fines</span>
          <p className="text-xl font-black text-amber-700 mt-1">₹ {(analytics?.unpaid_fines_total ?? 0) + (analytics?.accrued_overdue_fines ?? 0)}</p>
        </div>
      </div>

      {/* Tabs */}
      <div className="flex border-b border-slate-200 space-x-2 overflow-x-auto">
        {section !== "catalog" && canCirculate && (
          <button
            onClick={() => setActiveTab("circulation")}
            className={`pb-3 px-4 text-sm font-bold border-b-2 whitespace-nowrap ${
              activeTab === "circulation" ? "border-[#423A8E] text-[#423A8E]" : "border-transparent text-slate-500 hover:text-[#1e2432]"
            }`}
          >
            🔄 Circulation Desk (Issue &amp; Return)
          </button>
        )}
        {section !== "circulation" && (
          <button
            onClick={() => setActiveTab("catalog")}
            className={`pb-3 px-4 text-sm font-bold border-b-2 whitespace-nowrap ${
              activeTab === "catalog" ? "border-[#423A8E] text-[#423A8E]" : "border-transparent text-slate-500 hover:text-[#1e2432]"
            }`}
          >
            📖 Catalog &amp; Digital Library ({titles.length})
          </button>
        )}
        {section !== "catalog" && (
          <button
            onClick={() => setActiveTab("mybooks")}
            className={`pb-3 px-4 text-sm font-bold border-b-2 whitespace-nowrap ${
              activeTab === "mybooks" ? "border-[#423A8E] text-[#423A8E]" : "border-transparent text-slate-500 hover:text-[#1e2432]"
            }`}
          >
            🎒 My Borrowed Books &amp; Holds ({myBooks.filter((b) => b.status === "ISSUED").length})
          </button>
        )}
        {section !== "catalog" && canCatalog && (
          <button
            onClick={() => setActiveTab("policy")}
            className={`pb-3 px-4 text-sm font-bold border-b-2 whitespace-nowrap ${
              activeTab === "policy" ? "border-[#423A8E] text-[#423A8E]" : "border-transparent text-slate-500 hover:text-[#1e2432]"
            }`}
          >
            ⚙️ Lending Policy &amp; Quotas
          </button>
        )}
      </div>

      {error && (
        <div className="p-4 rounded-2xl bg-[#DC3545]/10 border border-[#DC3545]/30 text-[#DC3545] text-xs font-bold">
          {error}
        </div>
      )}

      {/* TAB 1: CIRCULATION DESK */}
      {activeTab === "circulation" && canCirculate && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* Quick Issue Box */}
          <form onSubmit={handleIssueBook} className="lg:col-span-4 glass-panel p-5 rounded-3xl border border-slate-200 space-y-4 h-fit">
            <h3 className="text-sm font-bold text-[#1e2432] uppercase tracking-wider">⚡ Issue Book by Barcode</h3>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Accession / Barcode Number</label>
              <input
                required
                placeholder="e.g. LIB-1001"
                value={issueAccession}
                onChange={(e) => setIssueAccession(e.target.value)}
                className="w-full px-3 py-2.5 rounded-xl bg-slate-50 border border-slate-300 text-xs text-[#1e2432] font-mono uppercase"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Patron Type</label>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setIssueBorrowerType("STUDENT")}
                  className={`py-2 rounded-xl text-xs font-bold border ${issueBorrowerType === "STUDENT" ? "bg-[#423A8E]/10 border-[#423A8E] text-[#423A8E]" : "bg-slate-50 border-slate-200 text-slate-500"}`}
                >
                  🎓 Student ({policy.student_loan_days}d)
                </button>
                <button
                  type="button"
                  onClick={() => setIssueBorrowerType("STAFF")}
                  className={`py-2 rounded-xl text-xs font-bold border ${issueBorrowerType === "STAFF" ? "bg-[#423A8E]/10 border-[#423A8E] text-[#423A8E]" : "bg-slate-50 border-slate-200 text-slate-500"}`}
                >
                  👤 Staff ({policy.faculty_loan_days}d)
                </button>
              </div>
            </div>

            {issueBorrowerType === "STUDENT" ? (
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Select Student</label>
                <select
                  required
                  value={issueStudentId}
                  onChange={(e) => setIssueStudentId(Number(e.target.value))}
                  className="w-full px-3 py-2.5 rounded-xl bg-slate-50 border border-slate-300 text-xs text-[#1e2432]"
                >
                  <option value="">-- Choose Student --</option>
                  {students.map((st) => (
                    <option key={st.id} value={st.id}>{st.roll_no} — {st.name}</option>
                  ))}
                </select>
              </div>
            ) : (
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Select Faculty / Staff</label>
                <select
                  required
                  value={issueStaffId}
                  onChange={(e) => setIssueStaffId(Number(e.target.value))}
                  className="w-full px-3 py-2.5 rounded-xl bg-slate-50 border border-slate-300 text-xs text-[#1e2432]"
                >
                  <option value="">-- Choose Staff User --</option>
                  {staffUsers.map((u) => (
                    <option key={u.id} value={u.id}>{u.email}</option>
                  ))}
                </select>
              </div>
            )}

            <button
              type="submit"
              disabled={issuingBusy}
              className="w-full py-2.5 rounded-xl text-xs font-bold bg-[#423A8E] hover:bg-[#352e75] text-white shadow-md disabled:opacity-50"
            >
              {issuingBusy ? "Issuing..." : "📚 Issue Book Copy"}
            </button>
          </form>

          {/* Circulation Ledger */}
          <div className="lg:col-span-8 glass-panel p-5 rounded-3xl border border-slate-200 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 pb-3">
              <h3 className="text-sm font-bold text-[#1e2432] uppercase tracking-wider">Circulation Ledger</h3>
              <div className="flex items-center gap-1.5 text-xs">
                {["ISSUED", "OVERDUE", "RETURNED", "ALL"].map((f) => (
                  <button
                    key={f}
                    onClick={() => setCircFilter(f)}
                    className={`px-3 py-1 rounded-xl font-bold ${circFilter === f ? "bg-[#423A8E] text-white" : "bg-slate-50 text-slate-500"}`}
                  >
                    {f}
                  </button>
                ))}
              </div>
            </div>

            {circulations.length === 0 ? (
              <div className="p-8 text-center text-xs text-slate-500">No circulation records matching filter.</div>
            ) : (
              <div className="space-y-2.5 max-h-[540px] overflow-y-auto pr-1">
                {circulations.map((c) => (
                  <div key={c.id} className="p-3.5 rounded-2xl bg-slate-50 border border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-mono font-extrabold text-[#423A8E] px-2 py-0.5 rounded bg-[#423A8E]/10">{c.accession_no}</span>
                        <span className="font-bold text-[#1e2432]">{c.book_title}</span>
                        <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${c.is_overdue ? "bg-[#DC3545]/10 text-[#DC3545]" : c.status === "ISSUED" ? "bg-[#423A8E]/10 text-[#423A8E]" : "bg-[#198754]/10 text-[#198754]"}`}>
                          {c.is_overdue ? "OVERDUE" : c.status}
                        </span>
                      </div>
                      <p className="text-[11px] text-slate-500">
                        Patron: <strong className="text-slate-800">{c.borrower_code} — {c.borrower_name}</strong> • Issued: {c.issued_at} • Due: <strong className={c.is_overdue ? "text-[#DC3545]" : "text-slate-800"}>{c.due_date}</strong>
                        {c.fine_amount > 0 && ` • Fine: ₹${c.fine_amount} (${c.fine_paid ? "PAID" : "UNPAID"})`}
                      </p>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      {c.status === "ISSUED" && (
                        <>
                          <button
                            onClick={() => handleRenew(c.id)}
                            className="px-2.5 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-[#423A8E] font-bold"
                          >
                            🔄 Renew
                          </button>
                          <button
                            onClick={() => handleReturn(c)}
                            className="px-3 py-1.5 rounded-xl bg-[#198754]/10 hover:bg-emerald-600/30 text-[#198754] border border-[#198754]/30 font-bold"
                          >
                            ↩️ Return
                          </button>
                        </>
                      )}
                      {c.status !== "ISSUED" && c.fine_amount > 0 && !c.fine_paid && (
                        <button
                          onClick={async () => { await api.payLibraryFine(c.id); await loadAll(); }}
                          className="px-3 py-1.5 rounded-xl bg-amber-600/20 text-amber-700 border border-amber-500/30 font-bold"
                        >
                          💳 Mark Fine Paid
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 2: CATALOG */}
      {activeTab === "catalog" && (
        <div className="space-y-4">
          <div className="glass-panel p-4 rounded-2xl border border-slate-200 flex flex-wrap items-center gap-3">
            <input
              placeholder="Search title, author, ISBN, department, or barcode..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="flex-1 min-w-[220px] px-4 py-2 rounded-xl bg-slate-50 border border-slate-300 text-xs text-[#1e2432]"
            />
            <select
              value={catFilter}
              onChange={(e) => setCatFilter(e.target.value)}
              className="px-3 py-2 rounded-xl bg-slate-50 border border-slate-300 text-xs text-[#1e2432] font-bold"
            >
              <option value="">All Categories</option>
              <option value="TEXTBOOK">Textbooks</option>
              <option value="REFERENCE">Reference Only</option>
              <option value="FICTION">Fiction / Reading</option>
              <option value="JOURNAL">Research Journals</option>
              <option value="E_RESOURCE">Digital E-Resources</option>
              <option value="THESIS">Projects / Theses</option>
            </select>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {titles.map((t) => (
              <div key={t.id} className="glass-panel p-5 rounded-3xl border border-slate-200 space-y-3">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="flex flex-wrap items-center gap-1.5 mb-1">
                      <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-[#423A8E]/10 text-[#423A8E]">{t.category}</span>
                      {t.is_reference_only && <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-amber-500/20 text-amber-700">REFERENCE ONLY</span>}
                      {t.reading_level && <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-[#198754]/10 text-[#198754]">{t.reading_level}</span>}
                    </div>
                    <h4 className="text-base font-extrabold text-[#1e2432]">{t.title}</h4>
                    <p className="text-xs text-slate-500">by {t.author} {t.isbn ? `• ISBN ${t.isbn}` : ""} {t.call_number ? `• Call #${t.call_number}` : ""}</p>
                  </div>

                  <div className="text-right shrink-0">
                    <span className={`px-2.5 py-1 rounded-xl text-xs font-black ${t.available_copies > 0 ? "bg-[#198754]/10 text-[#198754]" : "bg-[#DC3545]/10 text-[#DC3545]"}`}>
                      {t.available_copies} / {t.total_copies} Avail
                    </span>
                  </div>
                </div>

                {/* Copies Barcode Badges */}
                <div className="flex flex-wrap gap-1.5">
                  {(t.copies || []).map((c: any) => (
                    <span
                      key={c.id}
                      onClick={() => { if (canCirculate && c.status === "AVAILABLE") { setIssueAccession(c.accession_no); setActiveTab("circulation"); } }}
                      title={c.status === "AVAILABLE" && canCirculate ? "Click to quick-issue in Circulation Desk" : c.status}
                      className={`text-[10px] font-mono px-2 py-0.5 rounded border cursor-pointer ${
                        c.status === "AVAILABLE"
                          ? "bg-slate-50 border-slate-300 text-[#198754] hover:border-emerald-400"
                          : "bg-white border-slate-200 text-slate-500 line-through"
                      }`}
                    >
                      {c.accession_no} {c.shelf_location ? `(${c.shelf_location})` : ""}
                    </span>
                  ))}
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-200 text-xs">
                  <div className="flex items-center gap-2">
                    {t.digital_url && (
                      <a href={t.digital_url} target="_blank" rel="noreferrer" className="px-3 py-1 rounded-xl bg-[#00CCCD]/15 text-[#008e90] font-bold">
                        🌐 Open E-Resource
                      </a>
                    )}
                    <button
                      onClick={async () => {
                        try {
                          await api.createLibraryReservation({ title_id: t.id });
                          await loadAll();
                          setToast(`✓ Placed reservation hold on "${t.title}"`);
                        } catch (e: any) {
                          alert(e?.message || "Reservation failed");
                        }
                      }}
                      className="px-3 py-1 rounded-xl bg-[#423A8E]/10 text-[#423A8E] font-bold"
                    >
                      📌 Reserve
                    </button>
                  </div>

                  {canCatalog && (
                    <div className="flex items-center gap-2">
                      <button
                        onClick={() => handleAddMoreCopies(t.id)}
                        className="px-2.5 py-1 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 font-bold"
                      >
                        + Copies
                      </button>
                      <button
                        onClick={async () => {
                          if (!window.confirm(`Delete "${t.title}"?`)) return;
                          try { await api.deleteLibraryTitle(t.id); await loadAll(); } catch (e: any) { alert(e?.message); }
                        }}
                        className="px-2.5 py-1 rounded-xl bg-[#DC3545]/10 text-[#DC3545] font-bold"
                      >
                        🗑️
                      </button>
                    </div>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* TAB 3: MY BORROWED BOOKS & RESERVATIONS */}
      {activeTab === "mybooks" && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div className="glass-panel p-5 rounded-3xl border border-slate-200 space-y-3">
            <h3 className="text-sm font-bold text-[#1e2432] uppercase tracking-wider">My Borrowed Books ({myBooks.length})</h3>
            {myBooks.length === 0 ? (
              <p className="text-xs text-slate-500">You have no borrowed library books on record.</p>
            ) : (
              <div className="space-y-2">
                {myBooks.map((b) => (
                  <div key={b.id} className="p-3 rounded-2xl bg-slate-50 border border-slate-200 flex items-center justify-between text-xs">
                    <div>
                      <p className="font-bold text-[#1e2432]">{b.book_title} ({b.accession_no})</p>
                      <p className="text-[11px] text-slate-500">Issued: {b.issued_at} • Due: {b.due_date}</p>
                    </div>
                    <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${b.is_overdue ? "bg-[#DC3545]/10 text-[#DC3545]" : "bg-[#198754]/10 text-[#198754]"}`}>
                      {b.is_overdue ? `OVERDUE (₹${b.fine_amount})` : b.status}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="glass-panel p-5 rounded-3xl border border-slate-200 space-y-3">
            <h3 className="text-sm font-bold text-[#1e2432] uppercase tracking-wider">Reservation Queue ({reservations.length})</h3>
            {reservations.length === 0 ? (
              <p className="text-xs text-slate-500">No active reservations.</p>
            ) : (
              <div className="space-y-2">
                {reservations.map((r) => (
                  <div key={r.id} className="p-3 rounded-2xl bg-slate-50 border border-slate-200 flex items-center justify-between text-xs">
                    <div>
                      <p className="font-bold text-[#1e2432]">{r.book_title}</p>
                      <p className="text-[11px] text-slate-500">{r.patron_name} • {r.reserved_date}</p>
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="px-2 py-0.5 rounded-full bg-[#423A8E]/10 text-[#423A8E] text-[10px] font-bold">{r.status}</span>
                      {r.status === "ACTIVE" && (
                        <button
                          onClick={async () => { await api.cancelLibraryReservation(r.id); await loadAll(); }}
                          className="text-[#DC3545] font-bold"
                        >
                          ✕
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 4: POLICY */}
      {activeTab === "policy" && canCatalog && (
        <form onSubmit={handleSavePolicy} className="glass-panel p-6 rounded-3xl border border-slate-200 max-w-2xl space-y-4 text-xs">
          <h3 className="text-base font-bold text-[#1e2432]">Library Borrowing Quotas &amp; Fine Policy</h3>
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block font-semibold text-slate-700 mb-1">Student Max Concurrent Books</label>
              <input type="number" min={1} value={policy.student_max_books} onChange={(e) => setPolicy({ ...policy, student_max_books: e.target.value })} className="w-full px-3 py-2 rounded-xl bg-slate-50 border border-slate-300 text-[#1e2432]" />
            </div>
            <div>
              <label className="block font-semibold text-slate-700 mb-1">Student Loan Duration (Days)</label>
              <input type="number" min={1} value={policy.student_loan_days} onChange={(e) => setPolicy({ ...policy, student_loan_days: e.target.value })} className="w-full px-3 py-2 rounded-xl bg-slate-50 border border-slate-300 text-[#1e2432]" />
            </div>
            <div>
              <label className="block font-semibold text-slate-700 mb-1">Faculty / Staff Max Books</label>
              <input type="number" min={1} value={policy.faculty_max_books} onChange={(e) => setPolicy({ ...policy, faculty_max_books: e.target.value })} className="w-full px-3 py-2 rounded-xl bg-slate-50 border border-slate-300 text-[#1e2432]" />
            </div>
            <div>
              <label className="block font-semibold text-slate-700 mb-1">Faculty Loan Duration (Days)</label>
              <input type="number" min={1} value={policy.faculty_loan_days} onChange={(e) => setPolicy({ ...policy, faculty_loan_days: e.target.value })} className="w-full px-3 py-2 rounded-xl bg-slate-50 border border-slate-300 text-[#1e2432]" />
            </div>
            <div>
              <label className="block font-semibold text-slate-700 mb-1">Overdue Fine per Day (₹)</label>
              <input type="number" min={0} step="0.5" value={policy.daily_fine_amount} onChange={(e) => setPolicy({ ...policy, daily_fine_amount: e.target.value })} className="w-full px-3 py-2 rounded-xl bg-slate-50 border border-slate-300 text-[#1e2432]" />
            </div>
          </div>
          <label className="flex items-center gap-2 text-slate-800">
            <input type="checkbox" checked={policy.allow_reservations} onChange={(e) => setPolicy({ ...policy, allow_reservations: e.target.checked })} className="accent-indigo-500" />
            <span>Allow Patrons to Reserve Titles Online</span>
          </label>
          <button type="submit" className="px-5 py-2.5 rounded-xl bg-[#423A8E] hover:bg-[#352e75] text-white font-bold">
            Save Library Policy
          </button>
        </form>
      )}

      {/* MODAL: ADD BOOK TITLE */}
      {isAddModalOpen && (
        <div className="fixed inset-0 bg-slate-50 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="glass-panel max-w-xl w-full p-6 rounded-3xl border border-slate-200 space-y-4 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between border-b border-slate-200 pb-3">
              <h3 className="text-base font-bold text-[#1e2432]">Add Book / Journal / E-Resource</h3>
              <button onClick={() => setIsAddModalOpen(false)} className="text-slate-500 hover:text-[#1e2432] font-bold">✕</button>
            </div>
            <form onSubmit={handleAddTitle} className="space-y-3 text-xs">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <input required placeholder="Title *" value={tTitle} onChange={(e) => setTTitle(e.target.value)} className="px-3 py-2 rounded-xl bg-slate-50 border border-slate-300 text-[#1e2432]" />
                <input required placeholder="Author *" value={tAuthor} onChange={(e) => setTAuthor(e.target.value)} className="px-3 py-2 rounded-xl bg-slate-50 border border-slate-300 text-[#1e2432]" />
                <input placeholder="ISBN (optional)" value={tIsbn} onChange={(e) => setTIsbn(e.target.value)} className="px-3 py-2 rounded-xl bg-slate-50 border border-slate-300 text-[#1e2432]" />
                <input placeholder="Publisher" value={tPublisher} onChange={(e) => setTPublisher(e.target.value)} className="px-3 py-2 rounded-xl bg-slate-50 border border-slate-300 text-[#1e2432]" />
                <select value={tCategory} onChange={(e) => setTCategory(e.target.value)} className="px-3 py-2 rounded-xl bg-slate-50 border border-slate-300 text-[#1e2432]">
                  <option value="TEXTBOOK">Textbook</option>
                  <option value="REFERENCE">Reference</option>
                  <option value="FICTION">Fiction / Storybook</option>
                  <option value="JOURNAL">Journal</option>
                  <option value="E_RESOURCE">Digital E-Resource</option>
                  <option value="THESIS">Project / Thesis</option>
                </select>
                <input placeholder="Department / Subject (e.g. CSE / Grade 5)" value={tDept} onChange={(e) => setTDept(e.target.value)} className="px-3 py-2 rounded-xl bg-slate-50 border border-slate-300 text-[#1e2432]" />
                <input placeholder="Call No (e.g. 005.133)" value={tCallNo} onChange={(e) => setTCallNo(e.target.value)} className="px-3 py-2 rounded-xl bg-slate-50 border border-slate-300 text-[#1e2432]" />
                <input placeholder="Reading Level (e.g. Primary / UG)" value={tReadingLevel} onChange={(e) => setTReadingLevel(e.target.value)} className="px-3 py-2 rounded-xl bg-slate-50 border border-slate-300 text-[#1e2432]" />
              </div>
              <input placeholder="Digital PDF / E-Journal URL (optional)" value={tDigitalUrl} onChange={(e) => setTDigitalUrl(e.target.value)} className="w-full px-3 py-2 rounded-xl bg-slate-50 border border-slate-300 text-[#1e2432]" />
              <div className="grid grid-cols-3 gap-3 p-3 rounded-2xl bg-slate-50 border border-slate-200">
                <div>
                  <label className="block text-[10px] font-bold text-slate-500 mb-1">Initial Copies</label>
                  <input type="number" min={0} max={100} value={tCopiesCount} onChange={(e) => setTCopiesCount(Number(e.target.value))} className="w-full px-2 py-1.5 rounded-lg bg-white border border-slate-300 text-[#1e2432]" />
                </div>
                <div>
                  <label className="block text-[10px] font-bold text-slate-500 mb-1">Barcode Prefix</label>
                  <input value={tAccPrefix} onChange={(e) => setTAccPrefix(e.target.value)} className="w-full px-2 py-1.5 rounded-lg bg-white border border-slate-300 text-[#1e2432] font-mono uppercase" />
                </div>
                <div>
                  <label className="block text-[10px] font-bold text-slate-500 mb-1">Shelf Rack</label>
                  <input value={tShelfLoc} onChange={(e) => setTShelfLoc(e.target.value)} className="w-full px-2 py-1.5 rounded-lg bg-white border border-slate-300 text-[#1e2432]" />
                </div>
              </div>
              <label className="flex items-center gap-2 text-slate-700">
                <input type="checkbox" checked={tRefOnly} onChange={(e) => setTRefOnly(e.target.checked)} className="accent-amber-500" />
                <span>Reference-Only Copy (Do not allow home checkout)</span>
              </label>
              <div className="flex justify-end gap-2 pt-2">
                <button type="button" onClick={() => setIsAddModalOpen(false)} className="px-4 py-2 rounded-xl bg-slate-100 text-slate-700">Cancel</button>
                <button type="submit" disabled={addingTitle} className="px-5 py-2 rounded-xl bg-[#423A8E] text-white font-bold">
                  {addingTitle ? "Adding..." : "Save to Catalog"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

