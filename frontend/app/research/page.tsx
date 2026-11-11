"use client";

import { useCallback, useEffect, useState } from "react";
import { api } from "@/lib/api";

export default function ResearchPage() {
  const [me, setMe] = useState<any>(null);
  const [activeTab, setActiveTab] = useState<"publications" | "patents" | "projects" | "scholars">("publications");
  const [loading, setLoading] = useState(true);
  const [toast, setToast] = useState("");
  const [error, setError] = useState<string | null>(null);

  const [analytics, setAnalytics] = useState<any>(null);
  const [departments, setDepartments] = useState<any[]>([]);
  const [publications, setPublications] = useState<any[]>([]);
  const [indexingFilter, setIndexingFilter] = useState("");
  const [patents, setPatents] = useState<any[]>([]);
  const [projects, setProjects] = useState<any[]>([]);
  const [scholars, setScholars] = useState<any[]>([]);

  // Form: Publication
  const [pAuthor, setPAuthor] = useState("");
  const [pCoAuthors, setPCoAuthors] = useState("");
  const [pDeptId, setPDeptId] = useState<number | "">("");
  const [pTitle, setPTitle] = useState("");
  const [pType, setPType] = useState("JOURNAL");
  const [pIndexing, setPIndexing] = useState("SCOPUS");
  const [pJournal, setPJournal] = useState("");
  const [pYear, setPYear] = useState(new Date().getFullYear());
  const [pDoi, setPDoi] = useState("");
  const [pIf, setPIf] = useState(0);
  const [pCit, setPCit] = useState(0);

  // Form: Patent
  const [patNo, setPatNo] = useState("");
  const [patTitle, setPatTitle] = useState("");
  const [patInv, setPatInv] = useState("");
  const [patJuris, setPatJuris] = useState("INDIA");
  const [patStatus, setPatStatus] = useState("FILED");
  const [patDate, setPatDate] = useState("");

  // Form: Funded Project
  const [prjPi, setPrjPi] = useState("");
  const [prjTitle, setPrjTitle] = useState("");
  const [prjType, setPrjType] = useState("RESEARCH_GRANT");
  const [prjAgency, setPrjAgency] = useState("");
  const [prjRef, setPrjRef] = useState("");
  const [prjSanc, setPrjSanc] = useState(500000);
  const [prjRec, setPrjRec] = useState(250000);

  // Form: Scholar & Milestone
  const [scReg, setScReg] = useState("");
  const [scName, setScName] = useState("");
  const [scProg, setScProg] = useState("PHD");
  const [scMode, setScMode] = useState("FULL_TIME");
  const [scGuide, setScGuide] = useState("");
  const [scArea, setScArea] = useState("");
  const [msTypes, setMsTypes] = useState<Record<number, string>>({});
  const [msRemarks, setMsRemarks] = useState<Record<number, string>>({});

  const loadAll = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [userMe, anaRes, deptRes, pubRes, patRes, prjRes, scRes] = await Promise.all([
        api.me(),
        api.getResearchAnalytics().catch(() => null),
        api.listDepartments(1, 100).catch(() => ({ items: [] })),
        api.listResearchPublications(indexingFilter || undefined).catch(() => []),
        api.listResearchPatents().catch(() => []),
        api.listResearchProjects().catch(() => []),
        api.listResearchScholars().catch(() => []),
      ]);
      setMe(userMe);
      setAnalytics(anaRes);
      setDepartments(Array.isArray(deptRes?.items) ? deptRes.items : Array.isArray(deptRes) ? deptRes : []);
      setPublications(Array.isArray(pubRes) ? pubRes : []);
      setPatents(Array.isArray(patRes) ? patRes : []);
      setProjects(Array.isArray(prjRes) ? prjRes : []);
      setScholars(Array.isArray(scRes) ? scRes : []);
    } catch (err: any) {
      setError(err?.message || "Failed to load Research & PG Supervision workspace");
    } finally {
      setLoading(false);
    }
  }, [indexingFilter]);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  const perms: string[] = me?.permissions || ["*"];
  const hasPerm = (k: string) =>
    perms.includes("*") || perms.includes(k) || perms.includes(`${k.split(".")[0]}.*`);

  const canVerify = hasPerm("compliance.export") || hasPerm("research.verify");

  if (loading && !me) {
    return (
      <div className="p-8 text-slate-700 animate-pulse text-sm font-medium">
        Loading Research, Patents &amp; PG Supervision Hub...
      </div>
    );
  }

  return (
    <div className="p-6 md:p-8 max-w-7xl mx-auto space-y-6">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4 border-b border-slate-200 pb-6">
        <div>
          <span className="px-2.5 py-1 rounded-full text-[10px] font-extrabold tracking-widest uppercase bg-[#423A8E]/10 text-[#423A8E] border border-[#423A8E]/30">
            NAAC CRITERION 3 &amp; NBA CRITERION 8 HUB
          </span>
          <h1 className="text-2xl md:text-3xl font-extrabold text-[#1e2432] mt-2 flex items-center gap-2">
            <span>🔬</span> Research, Publications &amp; PG Supervision
          </h1>
          <p className="text-xs text-slate-500 mt-1 max-w-2xl">
            Track SCI/Scopus journals, institutional H-index, IPR patents, sponsored DST/AICTE grants, and M.Tech/Ph.D scholar milestones.
          </p>
        </div>

        <button
          onClick={() => api.downloadNaacCriterion3Excel()}
          className="px-4 py-2.5 rounded-xl text-xs font-extrabold bg-[#198754] hover:bg-[#157347] text-white shadow-lg shadow-emerald-600/20"
        >
          📊 Export NAAC Criterion 3 (.xlsx)
        </button>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-2 md:grid-cols-6 gap-3">
        <div className="glass-panel p-4 rounded-2xl border border-slate-200 ">
          <span className="text-[10px] font-bold uppercase text-slate-500">Publications</span>
          <p className="text-xl font-black text-[#1e2432] mt-1">{analytics?.total_publications ?? 0}</p>
          <p className="text-[10px] text-[#198754] font-bold">{analytics?.sci_scopus_count ?? 0} SCI/Scopus</p>
        </div>
        <div className="glass-panel p-4 rounded-2xl border border-slate-200 ">
          <span className="text-[10px] font-bold uppercase text-slate-500">H-Index / Cit.</span>
          <p className="text-xl font-black text-[#423A8E] mt-1">
            {analytics?.h_index ?? 0} <span className="text-xs text-slate-500">({analytics?.total_citations ?? 0})</span>
          </p>
        </div>
        <div className="glass-panel p-4 rounded-2xl border border-slate-200 ">
          <span className="text-[10px] font-bold uppercase text-slate-500">Patents (Granted)</span>
          <p className="text-xl font-black text-[#008e90] mt-1">
            {analytics?.total_patents ?? 0} <span className="text-xs text-[#198754]">({analytics?.granted_patents ?? 0})</span>
          </p>
        </div>
        <div className="glass-panel p-4 rounded-2xl border border-slate-200 ">
          <span className="text-[10px] font-bold uppercase text-slate-500">Sanctioned Grants</span>
          <p className="text-lg font-black text-amber-700 mt-1">
            ₹ {Number(analytics?.total_sanctioned_amount || 0).toLocaleString("en-IN")}
          </p>
        </div>
        <div className="glass-panel p-4 rounded-2xl border border-slate-200 ">
          <span className="text-[10px] font-bold uppercase text-slate-500">Active Scholars</span>
          <p className="text-xl font-black text-[#423A8E] mt-1">{analytics?.active_scholars ?? 0}</p>
        </div>
        <div className="glass-panel p-4 rounded-2xl border border-slate-200 ">
          <span className="text-[10px] font-bold uppercase text-slate-500">Ph.Ds Awarded</span>
          <p className="text-xl font-black text-[#198754] mt-1">{analytics?.awarded_scholars ?? 0}</p>
        </div>
      </div>

      {/* Tabs */}
      <div className="flex border-b border-slate-200 space-x-2 overflow-x-auto">
        <button onClick={() => setActiveTab("publications")} className={`pb-3 px-4 text-sm font-bold border-b-2 whitespace-nowrap ${activeTab === "publications" ? "border-[#423A8E] text-[#423A8E]" : "border-transparent text-slate-500 hover:text-[#1e2432]"}`}>
          📄 Publications ({publications.length})
        </button>
        <button onClick={() => setActiveTab("patents")} className={`pb-3 px-4 text-sm font-bold border-b-2 whitespace-nowrap ${activeTab === "patents" ? "border-[#423A8E] text-[#423A8E]" : "border-transparent text-slate-500 hover:text-[#1e2432]"}`}>
          💡 Patents &amp; IPR ({patents.length})
        </button>
        <button onClick={() => setActiveTab("projects")} className={`pb-3 px-4 text-sm font-bold border-b-2 whitespace-nowrap ${activeTab === "projects" ? "border-[#423A8E] text-[#423A8E]" : "border-transparent text-slate-500 hover:text-[#1e2432]"}`}>
          💰 Grants &amp; Consultancy ({projects.length})
        </button>
        <button onClick={() => setActiveTab("scholars")} className={`pb-3 px-4 text-sm font-bold border-b-2 whitespace-nowrap ${activeTab === "scholars" ? "border-[#423A8E] text-[#423A8E]" : "border-transparent text-slate-500 hover:text-[#1e2432]"}`}>
          🎓 PG / Ph.D Scholars ({scholars.length})
        </button>
      </div>

      {toast && (
        <div className="p-3 rounded-2xl bg-[#198754]/10 border border-[#198754]/30 text-[#198754] text-xs font-bold flex justify-between items-center">
          <span>{toast}</span>
          <button onClick={() => setToast("")}>✕</button>
        </div>
      )}
      {error && (
        <div className="p-4 rounded-2xl bg-[#DC3545]/10 border border-[#DC3545]/30 text-[#DC3545] text-xs font-bold">{error}</div>
      )}

      {/* TAB 1: PUBLICATIONS */}
      {activeTab === "publications" && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              try {
                await api.createResearchPublication({
                  author_name: pAuthor, co_authors: pCoAuthors || null, department_id: pDeptId ? Number(pDeptId) : null,
                  title: pTitle, pub_type: pType, indexing: pIndexing, journal_or_venue: pJournal,
                  publication_year: Number(pYear), doi: pDoi || null, impact_factor: Number(pIf), citations_count: Number(pCit),
                });
                setPTitle(""); setPJournal(""); setPDoi("");
                setToast("✓ Added Research Publication"); await loadAll();
              } catch (err: any) { alert(err?.message || "Failed"); }
            }}
            className="lg:col-span-4 glass-panel p-5 rounded-3xl border border-slate-200 space-y-3 text-xs h-fit"
          >
            <h3 className="text-sm font-extrabold text-[#1e2432]">+ Log Publication</h3>
            <input required placeholder="Paper / Book Title *" value={pTitle} onChange={(e) => setPTitle(e.target.value)} className="w-full px-3 py-2 rounded-xl bg-slate-50 border border-slate-300 text-[#1e2432]" />
            <div className="grid grid-cols-2 gap-2">
              <input required placeholder="Lead Faculty Author *" value={pAuthor} onChange={(e) => setPAuthor(e.target.value)} className="px-3 py-2 rounded-xl bg-slate-50 border border-slate-300 text-[#1e2432]" />
              <input placeholder="Co-Authors" value={pCoAuthors} onChange={(e) => setPCoAuthors(e.target.value)} className="px-3 py-2 rounded-xl bg-slate-50 border border-slate-300 text-[#1e2432]" />
            </div>
            <div className="grid grid-cols-2 gap-2">
              <select value={pType} onChange={(e) => setPType(e.target.value)} className="px-3 py-2 rounded-xl bg-slate-50 border border-slate-300 text-[#1e2432]">
                <option value="JOURNAL">Journal Article</option>
                <option value="CONFERENCE">Conference</option>
                <option value="BOOK_CHAPTER">Book / Chapter</option>
                <option value="MONOGRAPH">Monograph</option>
              </select>
              <select value={pIndexing} onChange={(e) => setPIndexing(e.target.value)} className="px-3 py-2 rounded-xl bg-slate-50 border border-slate-300 text-[#1e2432]">
                <option value="SCI">SCI / SCIE</option>
                <option value="SCOPUS">Scopus</option>
                <option value="WEB_OF_SCIENCE">Web of Science</option>
                <option value="IEEE">IEEE Xplore</option>
                <option value="UGC_CARE">UGC-CARE</option>
                <option value="OTHER">Peer Reviewed</option>
              </select>
            </div>
            <input required placeholder="Journal / Publisher Name *" value={pJournal} onChange={(e) => setPJournal(e.target.value)} className="w-full px-3 py-2 rounded-xl bg-slate-50 border border-slate-300 text-[#1e2432]" />
            <div className="grid grid-cols-3 gap-2">
              <input required type="number" min={1980} max={2040} value={pYear} onChange={(e) => setPYear(Number(e.target.value))} placeholder="Year" className="px-2.5 py-2 rounded-xl bg-slate-50 border border-slate-300 text-[#1e2432]" />
              <input type="number" step="0.1" min={0} value={pIf} onChange={(e) => setPIf(Number(e.target.value))} placeholder="IF" className="px-2.5 py-2 rounded-xl bg-slate-50 border border-slate-300 text-[#1e2432]" />
              <input type="number" min={0} value={pCit} onChange={(e) => setPCit(Number(e.target.value))} placeholder="Citations" className="px-2.5 py-2 rounded-xl bg-slate-50 border border-slate-300 text-[#1e2432]" />
            </div>
            <div className="grid grid-cols-2 gap-2">
              <input placeholder="DOI (10.1109/...)" value={pDoi} onChange={(e) => setPDoi(e.target.value)} className="px-3 py-2 rounded-xl bg-slate-50 border border-slate-300 text-[#1e2432]" />
              <select value={pDeptId} onChange={(e) => setPDeptId(e.target.value ? Number(e.target.value) : "")} className="px-2.5 py-2 rounded-xl bg-slate-50 border border-slate-300 text-[#1e2432]">
                <option value="">Department...</option>
                {departments.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
              </select>
            </div>
            <button type="submit" className="w-full py-2.5 rounded-xl bg-[#423A8E] text-white font-bold">Submit Publication</button>
          </form>

          <div className="lg:col-span-8 glass-panel p-5 rounded-3xl border border-slate-200 space-y-4 text-xs">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-extrabold text-[#1e2432]">Institutional Publications Ledger</h3>
              <select value={indexingFilter} onChange={(e) => setIndexingFilter(e.target.value)} className="px-3 py-1.5 rounded-xl bg-slate-50 border border-slate-300 text-[#1e2432] font-bold">
                <option value="">All Indexing</option>
                <option value="SCI">SCI</option>
                <option value="SCOPUS">Scopus</option>
                <option value="IEEE">IEEE</option>
                <option value="UGC_CARE">UGC-CARE</option>
              </select>
            </div>
            <div className="space-y-2.5">
              {publications.map((p) => (
                <div key={p.id} className="p-4 rounded-2xl bg-slate-50 border border-slate-200 flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <div className="flex flex-wrap gap-1.5 mb-1">
                      <span className="px-2 py-0.5 rounded bg-[#423A8E]/10 text-[#423A8E] font-bold text-[10px]">{p.indexing}</span>
                      <span className="px-2 py-0.5 rounded bg-slate-100 text-slate-700 font-bold text-[10px]">{p.pub_type} • {p.publication_year}</span>
                      <span className={`px-2 py-0.5 rounded text-[10px] font-bold ${p.verification_status === "VERIFIED" ? "bg-[#198754]/10 text-[#198754]" : "bg-amber-500/20 text-amber-700"}`}>
                        {p.verification_status}
                      </span>
                    </div>
                    <h4 className="text-sm font-extrabold text-[#1e2432]">{p.title}</h4>
                    <p className="text-slate-500 mt-0.5">{p.author_name} • {p.journal_or_venue} {p.doi ? `• DOI: ${p.doi}` : ""}</p>
                    <p className="text-[11px] text-[#008e90] mt-0.5">IF: {p.impact_factor} • Citations: {p.citations_count}</p>
                  </div>
                  <div className="flex items-center gap-2">
                    {canVerify && p.verification_status !== "VERIFIED" && (
                      <button onClick={async () => { await api.verifyResearchPublication(p.id); setToast("✓ Verified for NAAC Audit"); await loadAll(); }} className="px-3 py-1 rounded-xl bg-[#198754] text-white font-bold">
                        ✓ Verify
                      </button>
                    )}
                    <button onClick={async () => { await api.deleteResearchPublication(p.id); await loadAll(); }} className="text-[#DC3545] font-bold">🗑</button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: PATENTS */}
      {activeTab === "patents" && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              try {
                await api.createResearchPatent({
                  application_no: patNo, title: patTitle, inventors: patInv, jurisdiction: patJuris, status: patStatus, filing_date: patDate || null,
                });
                setPatNo(""); setPatTitle(""); setPatInv(""); setToast("✓ Registered Patent"); await loadAll();
              } catch (err: any) { alert(err?.message || "Failed"); }
            }}
            className="lg:col-span-4 glass-panel p-5 rounded-3xl border border-slate-200 space-y-3 text-xs h-fit"
          >
            <h3 className="text-sm font-extrabold text-[#1e2432]">+ Register Patent / IPR</h3>
            <input required placeholder="Application No (e.g. 202641009911)" value={patNo} onChange={(e) => setPatNo(e.target.value)} className="w-full px-3 py-2 rounded-xl bg-slate-50 border border-slate-300 text-[#1e2432] font-mono" />
            <input required placeholder="Invention Title *" value={patTitle} onChange={(e) => setPatTitle(e.target.value)} className="w-full px-3 py-2 rounded-xl bg-slate-50 border border-slate-300 text-[#1e2432]" />
            <input required placeholder="Inventors *" value={patInv} onChange={(e) => setPatInv(e.target.value)} className="w-full px-3 py-2 rounded-xl bg-slate-50 border border-slate-300 text-[#1e2432]" />
            <div className="grid grid-cols-3 gap-2">
              <select value={patJuris} onChange={(e) => setPatJuris(e.target.value)} className="px-2.5 py-2 rounded-xl bg-slate-50 border border-slate-300 text-[#1e2432]">
                <option value="INDIA">India IPO</option>
                <option value="PCT">PCT Intl</option>
                <option value="US">USPTO</option>
                <option value="EPO">EPO</option>
              </select>
              <select value={patStatus} onChange={(e) => setPatStatus(e.target.value)} className="px-2.5 py-2 rounded-xl bg-slate-50 border border-slate-300 text-[#1e2432]">
                <option value="FILED">Filed</option>
                <option value="PUBLISHED">Published</option>
                <option value="GRANTED">Granted</option>
              </select>
              <input type="date" value={patDate} onChange={(e) => setPatDate(e.target.value)} className="px-2 py-2 rounded-xl bg-slate-50 border border-slate-300 text-[#1e2432]" />
            </div>
            <button type="submit" className="w-full py-2.5 rounded-xl bg-[#423A8E] text-white font-bold">Save Patent</button>
          </form>

          <div className="lg:col-span-8 glass-panel p-5 rounded-3xl border border-slate-200 space-y-2.5 text-xs">
            <h3 className="text-base font-extrabold text-[#1e2432]">Patents &amp; IPR Register</h3>
            {patents.map((pt) => (
              <div key={pt.id} className="p-4 rounded-2xl bg-slate-50 border border-slate-200 flex items-center justify-between gap-2">
                <div>
                  <span className="font-mono font-bold text-[#423A8E]">{pt.application_no}</span> • <span className="font-bold text-[#198754]">{pt.status}</span> • {pt.jurisdiction}
                  <h4 className="text-sm font-extrabold text-[#1e2432] mt-0.5">{pt.title}</h4>
                  <p className="text-slate-500">Inventors: {pt.inventors}</p>
                </div>
                <button onClick={async () => { await api.deleteResearchPatent(pt.id); await loadAll(); }} className="text-[#DC3545] font-bold">🗑</button>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* TAB 3: FUNDED PROJECTS */}
      {activeTab === "projects" && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              try {
                await api.createResearchProject({
                  pi_name: prjPi, project_title: prjTitle, project_type: prjType,
                  funding_agency: prjAgency, sanction_ref_no: prjRef || null,
                  sanctioned_amount: Number(prjSanc), amount_received: Number(prjRec),
                });
                setPrjTitle(""); setPrjAgency(""); setToast("✓ Added Sponsored Project"); await loadAll();
              } catch (err: any) { alert(err?.message || "Failed"); }
            }}
            className="lg:col-span-4 glass-panel p-5 rounded-3xl border border-slate-200 space-y-3 text-xs h-fit"
          >
            <h3 className="text-sm font-extrabold text-[#1e2432]">+ Log Funded Grant / Consultancy</h3>
            <input required placeholder="Project Title *" value={prjTitle} onChange={(e) => setPrjTitle(e.target.value)} className="w-full px-3 py-2 rounded-xl bg-slate-50 border border-slate-300 text-[#1e2432]" />
            <div className="grid grid-cols-2 gap-2">
              <input required placeholder="Principal Investigator *" value={prjPi} onChange={(e) => setPrjPi(e.target.value)} className="px-3 py-2 rounded-xl bg-slate-50 border border-slate-300 text-[#1e2432]" />
              <select value={prjType} onChange={(e) => setPrjType(e.target.value)} className="px-2.5 py-2 rounded-xl bg-slate-50 border border-slate-300 text-[#1e2432]">
                <option value="RESEARCH_GRANT">Govt Grant</option>
                <option value="CONSULTANCY">Consultancy</option>
                <option value="INDUSTRY_SPONSORED">Industry</option>
                <option value="SEED_FUND">Seed Fund</option>
              </select>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <input required placeholder="Funding Agency (DST/AICTE)" value={prjAgency} onChange={(e) => setPrjAgency(e.target.value)} className="px-3 py-2 rounded-xl bg-slate-50 border border-slate-300 text-[#1e2432]" />
              <input placeholder="Sanction Ref No" value={prjRef} onChange={(e) => setPrjRef(e.target.value)} className="px-3 py-2 rounded-xl bg-slate-50 border border-slate-300 text-[#1e2432]" />
            </div>
            <div className="grid grid-cols-2 gap-2">
              <input required type="number" min={0} value={prjSanc} onChange={(e) => setPrjSanc(Number(e.target.value))} placeholder="Sanctioned ₹" className="px-3 py-2 rounded-xl bg-slate-50 border border-slate-300 text-[#1e2432]" />
              <input required type="number" min={0} value={prjRec} onChange={(e) => setPrjRec(Number(e.target.value))} placeholder="Received ₹" className="px-3 py-2 rounded-xl bg-slate-50 border border-slate-300 text-[#1e2432]" />
            </div>
            <button type="submit" className="w-full py-2.5 rounded-xl bg-[#423A8E] text-white font-bold">Save Project</button>
          </form>

          <div className="lg:col-span-8 glass-panel p-5 rounded-3xl border border-slate-200 space-y-2.5 text-xs">
            <h3 className="text-base font-extrabold text-[#1e2432]">Sponsored Research Grants &amp; Consultancy</h3>
            {projects.map((p) => (
              <div key={p.id} className="p-4 rounded-2xl bg-slate-50 border border-slate-200 flex items-center justify-between gap-2">
                <div>
                  <span className="px-2 py-0.5 rounded bg-[#423A8E]/10 text-[#423A8E] font-bold text-[10px] mr-2">{p.project_type}</span>
                  <strong className="text-amber-700">{p.funding_agency}</strong>
                  <h4 className="text-sm font-extrabold text-[#1e2432] mt-0.5">{p.project_title}</h4>
                  <p className="text-slate-500">PI: {p.pi_name} • Sanctioned: ₹{Number(p.sanctioned_amount).toLocaleString("en-IN")} (Recd: ₹{Number(p.amount_received).toLocaleString("en-IN")})</p>
                </div>
                <button onClick={async () => { await api.deleteResearchProject(p.id); await loadAll(); }} className="text-[#DC3545] font-bold">🗑</button>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* TAB 4: PG / PHD SCHOLARS & MILESTONES */}
      {activeTab === "scholars" && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              try {
                await api.createResearchScholar({
                  registration_no: scReg, scholar_name: scName, program_type: scProg,
                  registration_mode: scMode, guide_name: scGuide, research_area: scArea,
                });
                setScReg(""); setScName(""); setScArea(""); setToast("✓ Registered Research Scholar"); await loadAll();
              } catch (err: any) { alert(err?.message || "Failed"); }
            }}
            className="lg:col-span-4 glass-panel p-5 rounded-3xl border border-slate-200 space-y-3 text-xs h-fit"
          >
            <h3 className="text-sm font-extrabold text-[#1e2432]">+ Register PG / Ph.D Scholar</h3>
            <div className="grid grid-cols-2 gap-2">
              <input required placeholder="Reg No (PHD-2026-01)" value={scReg} onChange={(e) => setScReg(e.target.value)} className="px-3 py-2 rounded-xl bg-slate-50 border border-slate-300 text-[#1e2432] font-mono" />
              <input required placeholder="Scholar Name *" value={scName} onChange={(e) => setScName(e.target.value)} className="px-3 py-2 rounded-xl bg-slate-50 border border-slate-300 text-[#1e2432]" />
            </div>
            <div className="grid grid-cols-2 gap-2">
              <select value={scProg} onChange={(e) => setScProg(e.target.value)} className="px-2.5 py-2 rounded-xl bg-slate-50 border border-slate-300 text-[#1e2432]">
                <option value="PHD">Ph.D</option>
                <option value="MTECH">M.Tech / M.E</option>
                <option value="MPHIL">M.Phil</option>
                <option value="STEM_PROJECT">STEM Project</option>
              </select>
              <select value={scMode} onChange={(e) => setScMode(e.target.value)} className="px-2.5 py-2 rounded-xl bg-slate-50 border border-slate-300 text-[#1e2432]">
                <option value="FULL_TIME">Full-Time</option>
                <option value="PART_TIME">Part-Time</option>
              </select>
            </div>
            <input required placeholder="Research Supervisor / Guide *" value={scGuide} onChange={(e) => setScGuide(e.target.value)} className="w-full px-3 py-2 rounded-xl bg-slate-50 border border-slate-300 text-[#1e2432]" />
            <input required placeholder="Thesis / Research Area *" value={scArea} onChange={(e) => setScArea(e.target.value)} className="w-full px-3 py-2 rounded-xl bg-slate-50 border border-slate-300 text-[#1e2432]" />
            <button type="submit" className="w-full py-2.5 rounded-xl bg-[#423A8E] text-white font-bold">Register Scholar</button>
          </form>

          <div className="lg:col-span-8 space-y-4 text-xs">
            {scholars.map((sc) => (
              <div key={sc.id} className="glass-panel p-5 rounded-3xl border border-slate-200 space-y-3">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <span className="font-mono font-bold text-[#423A8E]">{sc.registration_no}</span> • <span className="px-2 py-0.5 rounded bg-[#198754]/10 text-[#198754] font-bold">{sc.current_stage}</span>
                    <h4 className="text-base font-extrabold text-[#1e2432] mt-0.5">{sc.scholar_name} ({sc.program_type} • {sc.registration_mode})</h4>
                    <p className="text-slate-500">Guide: {sc.guide_name} • Area: {sc.research_area}</p>
                  </div>
                  <button onClick={async () => { await api.deleteResearchScholar(sc.id); await loadAll(); }} className="text-[#DC3545] font-bold">🗑</button>
                </div>

                {/* Add Milestone */}
                <div className="flex flex-wrap gap-2 pt-2 border-t border-slate-200">
                  <select
                    value={msTypes[sc.id] || "DC_REVIEW"}
                    onChange={(e) => setMsTypes({ ...msTypes, [sc.id]: e.target.value })}
                    className="px-2.5 py-1.5 rounded-xl bg-slate-50 border border-slate-300 text-[#1e2432]"
                  >
                    <option value="DC_REVIEW">DC Review</option>
                    <option value="PUBLICATION_REQ">Publication Requirement</option>
                    <option value="SYNOPSIS">Synopsis Submitted</option>
                    <option value="THESIS_SUBMISSION">Thesis Submitted</option>
                    <option value="VIVA_VOCE">Viva Voce</option>
                    <option value="DEGREE_AWARD">Degree Awarded</option>
                  </select>
                  <input
                    placeholder="Committee / Milestone Remarks"
                    value={msRemarks[sc.id] || ""}
                    onChange={(e) => setMsRemarks({ ...msRemarks, [sc.id]: e.target.value })}
                    className="flex-1 min-w-[160px] px-3 py-1.5 rounded-xl bg-slate-50 border border-slate-300 text-[#1e2432]"
                  />
                  <button
                    onClick={async () => {
                      await api.addScholarMilestone(sc.id, {
                        milestone_type: msTypes[sc.id] || "DC_REVIEW",
                        outcome: "COMPLETED",
                        remarks: msRemarks[sc.id] || null,
                      });
                      setMsRemarks({ ...msRemarks, [sc.id]: "" });
                      setToast("✓ Recorded Milestone & Advanced Stage");
                      await loadAll();
                    }}
                    className="px-3 py-1.5 rounded-xl bg-[#423A8E] text-white font-bold"
                  >
                    + Log Milestone
                  </button>
                </div>

                {(sc.milestones || []).length > 0 && (
                  <div className="flex flex-wrap gap-1.5">
                    {sc.milestones.map((m: any) => (
                      <span key={m.id} className="px-2.5 py-1 rounded-xl bg-slate-50 border border-slate-300 text-slate-700">
                        ✓ {m.milestone_type} ({m.milestone_date})
                      </span>
                    ))}
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

