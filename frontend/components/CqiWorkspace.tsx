"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { CQIActionCard, type CQIAction } from "@/components/CQIActionCard";
import { api } from "@/lib/api";

type Regulation = { id: number; code: string; year: number };
type Course = { id: number; code: string; title: string };

type CurriculumRevision = {
  id: number;
  regulation_id: number;
  course_id: number | null;
  course_code: string | null;
  course_title: string | null;
  cqi_action_id: number | null;
  cqi_target_code: string | null;
  cqi_gap_observed: number | null;
  cqi_gap_target: number | null;
  meeting_no: string;
  meeting_date: string;
  agenda_item: string;
  revision_type: string;
  recommendation: string;
  action_taken: string;
  effective_term: string;
  status: string;
  created_by: number | null;
  created_at?: string;
};

export function CqiWorkspace({ initialTab = "cqi" }: { initialTab?: "cqi" | "bos" }) {
  const router = useRouter();
  const [activeTab, setActiveTab] = useState<"cqi" | "bos">(initialTab);
  const [regulations, setRegulations] = useState<Regulation[]>([]);
  const [selectedRegId, setSelectedRegId] = useState<number | null>(null);
  const [courses, setCourses] = useState<Course[]>([]);
  const [term, setTerm] = useState("2026-ODD");

  // CQI State
  const [actions, setActions] = useState<CQIAction[]>([]);
  const [filter, setFilter] = useState<string>("all");
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // BoS State
  const [revisions, setRevisions] = useState<CurriculumRevision[]>([]);
  const [bosStatusFilter, setBosStatusFilter] = useState<string>("all");
  const [bosCourseFilter, setBosCourseFilter] = useState<string>("all");
  const [isBosModalOpen, setIsBosModalOpen] = useState(false);
  const [isEscalateModalOpen, setIsEscalateModalOpen] = useState(false);
  const [targetCqiAction, setTargetCqiAction] = useState<CQIAction | null>(null);

  // Form fields for new BoS Log
  const [bosForm, setBosForm] = useState({
    course_id: "" as number | "",
    cqi_action_id: "" as number | "",
    meeting_no: "BoS-2026-02",
    meeting_date: new Date().toISOString().split("T")[0],
    agenda_item: "",
    revision_type: "Syllabus Content Addition",
    recommendation: "",
    action_taken: "",
    effective_term: "2026-ODD",
    status: "PROPOSED",
  });

  // Form fields for Escalating CQI
  const [escalateForm, setEscalateForm] = useState({
    meeting_no: "BoS-2026-02",
    meeting_date: new Date().toISOString().split("T")[0],
    agenda_item: "",
    revision_type: "Pedagogy & Syllabus Revision",
    recommendation: "",
    action_taken: "",
    effective_term: "2026-ODD",
  });

  useEffect(() => {
    setActiveTab(initialTab);
  }, [initialTab]);

  useEffect(() => {
    loadData();
  }, []);

  async function loadData() {
    setLoading(true);
    try {
      const rList = await api.listRegulations().catch(() => []);
      setRegulations(rList);
      if (rList.length > 0) {
        setSelectedRegId(rList[0].id);
        await Promise.all([
          fetchCqiActions(rList[0].id),
          fetchRevisions(rList[0].id),
          fetchCourses(rList[0].id),
        ]);
      }
    } finally {
      setLoading(false);
    }
  }

  async function fetchCourses(regId: number) {
    try {
      const cList = await api.listCourses(regId).catch(() => []);
      setCourses(cList);
    } catch {}
  }

  async function fetchCqiActions(regId: number) {
    try {
      const list = await api.listCqiActions(regId).catch(() => []);
      setActions(list);
    } catch (e) {
      setError(String(e));
    }
  }

  async function fetchRevisions(regId: number) {
    try {
      const revs = await api.listCurriculumRevisions(regId).catch(() => []);
      setRevisions(revs);
    } catch (e) {
      setError(String(e));
    }
  }

  function handleRegChange(regId: number) {
    setSelectedRegId(regId);
    fetchCqiActions(regId);
    fetchRevisions(regId);
    fetchCourses(regId);
  }

  const runAnalysis = async () => {
    if (!selectedRegId) return;
    setBusy(true);
    setError(null);
    try {
      await api.runCqi(selectedRegId, term);
      await fetchCqiActions(selectedRegId);
    } catch (e) {
      setError(String(e));
    } finally {
      setBusy(false);
    }
  };

  const decide = async (
    actionId: number,
    status: "approved" | "rejected",
    edits: { diagnosis: string; action: string }
  ) => {
    if (!selectedRegId) return;
    await api.patchCqiAction(actionId, { ...edits, status });
    await fetchCqiActions(selectedRegId);
  };

  const handleOpenEscalate = (cqi: CQIAction) => {
    setTargetCqiAction(cqi);
    setEscalateForm({
      meeting_no: "BoS-2026-02",
      meeting_date: new Date().toISOString().split("T")[0],
      agenda_item: `Curriculum revision triggered by ${cqi.target_code} attainment gap (${cqi.observed_level.toFixed(2)} < target ${cqi.target_level.toFixed(2)})`,
      revision_type: "Syllabus Content Addition",
      recommendation: `Committee resolution addressing diagnosis: ${cqi.diagnosis}`,
      action_taken: cqi.action,
      effective_term: cqi.term || term,
    });
    setIsEscalateModalOpen(true);
  };

  const handleEscalateSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!targetCqiAction || !selectedRegId) return;
    try {
      await api.escalateCqiToBoS(targetCqiAction.id, escalateForm);
      setIsEscalateModalOpen(false);
      await fetchRevisions(selectedRegId);
      setActiveTab("bos");
    } catch (err: unknown) {
      alert(err instanceof Error ? err.message : "Failed to escalate to BoS");
    }
  };

  const handleCreateBosSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedRegId) return;
    try {
      await api.createCurriculumRevision(selectedRegId, {
        ...bosForm,
        course_id: bosForm.course_id === "" ? null : Number(bosForm.course_id),
        cqi_action_id: bosForm.cqi_action_id === "" ? null : Number(bosForm.cqi_action_id),
      });
      setIsBosModalOpen(false);
      await fetchRevisions(selectedRegId);
      setBosForm({
        course_id: "",
        cqi_action_id: "",
        meeting_no: "BoS-2026-02",
        meeting_date: new Date().toISOString().split("T")[0],
        agenda_item: "",
        revision_type: "Syllabus Content Addition",
        recommendation: "",
        action_taken: "",
        effective_term: term,
        status: "PROPOSED",
      });
    } catch (err: unknown) {
      alert(err instanceof Error ? err.message : "Failed to record BoS revision");
    }
  };

  const handleUpdateBosStatus = async (id: number, status: string) => {
    if (!selectedRegId) return;
    try {
      await api.patchCurriculumRevision(id, { status });
      await fetchRevisions(selectedRegId);
    } catch (err: unknown) {
      alert(err instanceof Error ? err.message : "Failed to update status");
    }
  };

  const filteredActions = actions.filter((a) => {
    if (filter === "all") return true;
    return a.status.toLowerCase() === filter.toLowerCase();
  });

  const filteredRevisions = revisions.filter((r) => {
    const matchesStatus = bosStatusFilter === "all" || r.status.toLowerCase() === bosStatusFilter.toLowerCase();
    const matchesCourse = bosCourseFilter === "all" || (r.course_id !== null && String(r.course_id) === bosCourseFilter);
    return matchesStatus && matchesCourse;
  });

  return (
    <div className="min-h-screen bg-[#f4f6fa] text-slate-800 p-6 md:p-10 relative overflow-hidden space-y-8">
      {/* Ambient Glow */}
      <div className="glow-effect top-10 left-1/3 !bg-[radial-gradient(circle,rgba(236,72,153,0.18)_0%,rgba(0,0,0,0)_70%)]"></div>

      <div className="max-w-6xl mx-auto space-y-6 relative z-10">
        {/* Top Header */}
        <header className="glass-panel p-6 rounded-3xl border border-slate-200 flex flex-col md:flex-row md:items-center justify-between gap-4 shadow-2xl">
          <div className="flex items-center gap-4">
            <div className="h-12 w-12 rounded-2xl bg-gradient-to-tr from-purple-600 via-pink-600 to-rose-600 flex items-center justify-center font-bold text-2xl text-white shadow-lg shadow-pink-600/30">
              ⚡
            </div>
            <div>
              <h1 className="text-2xl font-extrabold text-[#1e2432] tracking-tight">CQI & Curriculum Governance Hub</h1>
              <p className="text-xs text-slate-500 mt-0.5">
                Continuous Quality Improvement, Attainment Gap Remediation, and Board of Studies (BoS) Curriculum Revisions
              </p>
            </div>
          </div>

          {regulations.length > 0 && (
            <div className="flex flex-wrap items-center gap-3">
              <select
                value={selectedRegId || ""}
                onChange={(e) => handleRegChange(Number(e.target.value))}
                className="bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-xs font-bold text-[#423A8E] focus:outline-none focus:border-[#423A8E]"
              >
                {regulations.map((r) => (
                  <option key={r.id} value={r.id}>
                    Regulation {r.code} ({r.year})
                  </option>
                ))}
              </select>

              <select
                value={term}
                onChange={(e) => setTerm(e.target.value)}
                className="bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-xs text-[#1e2432] font-mono"
              >
                <option value="2026-ODD">2026 - ODD Term</option>
                <option value="2026-EVEN">2026 - EVEN Term</option>
              </select>

              {activeTab === "cqi" ? (
                <button
                  onClick={runAnalysis}
                  disabled={busy}
                  className="px-4 py-2 rounded-xl text-xs font-bold bg-gradient-to-r from-purple-600 to-pink-600 text-white shadow-lg shadow-purple-600/30 hover:opacity-95 transition-all disabled:opacity-50 flex items-center gap-1.5"
                >
                  <span>⚡</span>
                  <span>{busy ? "Analyzing..." : "Run AI CQI Engine"}</span>
                </button>
              ) : (
                <button
                  onClick={() => setIsBosModalOpen(true)}
                  className="px-4 py-2 rounded-xl text-xs font-bold bg-gradient-to-r from-indigo-600 to-purple-600 text-white shadow-lg shadow-indigo-600/30 hover:opacity-95 transition-all flex items-center gap-1.5"
                >
                  <span>+</span>
                  <span>Log BoS Recommendation</span>
                </button>
              )}
            </div>
          )}
        </header>

        {/* Tab Selector */}
        <div className="flex items-center gap-2 border-b border-slate-200 pb-2">
          <button
            type="button"
            onClick={() => {
              setActiveTab("cqi");
              router.push("/cqi");
            }}
            className={`px-4 py-2 rounded-xl text-xs font-bold transition-all flex items-center gap-2 cursor-pointer ${
              activeTab === "cqi"
                ? "bg-[#423A8E] text-white shadow-md shadow-purple-600/30"
                : "text-slate-500 hover:text-[#1e2432] bg-slate-50 border border-slate-200"
            }`}
          >
            <span>⚡ AI CQI Action Center</span>
            <span className="px-2 py-0.5 rounded-full text-[10px] bg-[#423A8E]/10 text-[#423A8E]">
              {actions.length}
            </span>
          </button>

          <button
            type="button"
            onClick={() => {
              setActiveTab("bos");
              router.push("/cqi/bos");
            }}
            className={`px-4 py-2 rounded-xl text-xs font-bold transition-all flex items-center gap-2 cursor-pointer ${
              activeTab === "bos"
                ? "bg-[#423A8E] text-white shadow-md shadow-purple-600/30"
                : "text-slate-500 hover:text-[#1e2432] bg-slate-50 border border-slate-200"
            }`}
          >
            <span>📋 Board of Studies (BoS) & Curriculum Revisions</span>
            <span className="px-2 py-0.5 rounded-full text-[10px] bg-[#423A8E]/10 text-[#423A8E]">
              {revisions.length}
            </span>
          </button>
        </div>

        {error && (
          <div className="p-4 rounded-2xl bg-[#DC3545]/10 border border-[#DC3545]/30 text-[#DC3545] text-xs font-bold">
            {error}
          </div>
        )}

        {/* TAB 1: AI CQI Action Center */}
        {activeTab === "cqi" && (
          <div className="space-y-6">
            {/* Filter Controls */}
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2 bg-slate-50 p-1.5 rounded-2xl border border-slate-200 text-xs font-bold">
                {["all", "draft", "approved", "rejected"].map((f) => (
                  <button
                    key={f}
                    onClick={() => setFilter(f)}
                    className={`px-3 py-1.5 rounded-xl capitalize transition-all ${
                      filter === f
                        ? "bg-[#423A8E] text-white shadow-md"
                        : "text-slate-500 hover:text-[#1e2432]"
                    }`}
                  >
                    {f}
                  </button>
                ))}
              </div>
            </div>

            {/* CQI Action Cards List */}
            {loading ? (
              <div className="space-y-4">
                {[1, 2].map((i) => (
                  <div key={i} className="h-40 glass-card rounded-3xl animate-pulse"></div>
                ))}
              </div>
            ) : filteredActions.length === 0 ? (
              <div className="glass-panel p-8 rounded-3xl border border-slate-200 text-center space-y-4 max-w-lg mx-auto">
                <div className="w-16 h-16 rounded-2xl bg-[#423A8E]/10 border border-[#423A8E]/30 flex items-center justify-center text-3xl mx-auto">
                  🤖
                </div>
                <h3 className="text-lg font-bold text-[#1e2432]">No CQI Action Plans Generated Yet</h3>
                <p className="text-xs text-slate-500">
                  Click &quot;Run AI CQI Engine&quot; above to analyze low-performing Course Outcomes and generate remedial action recommendations.
                </p>
                <button
                  onClick={runAnalysis}
                  disabled={busy}
                  className="px-5 py-2.5 rounded-xl text-xs font-bold bg-[#423A8E] text-white shadow-md"
                >
                  {busy ? "Running Analysis..." : "⚡ Run AI CQI Engine"}
                </button>
              </div>
            ) : (
              <div className="space-y-4">
                {filteredActions.map((action) => (
                  <CQIActionCard
                    key={action.id}
                    action={action}
                    onDecision={decide}
                    onEscalateToBoS={handleOpenEscalate}
                  />
                ))}
              </div>
            )}
          </div>
        )}

        {/* TAB 2: BoS Curriculum Revision Log */}
        {activeTab === "bos" && (
          <div className="space-y-6">
            {/* Filter Bar */}
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div className="flex items-center gap-2 bg-slate-50 p-1.5 rounded-2xl border border-slate-200 text-xs font-bold">
                {["all", "proposed", "bos_approved", "academic_council_ratified", "implemented"].map((s) => (
                  <button
                    key={s}
                    onClick={() => setBosStatusFilter(s)}
                    className={`px-3 py-1.5 rounded-xl uppercase text-[10px] tracking-wider transition-all ${
                      bosStatusFilter === s
                        ? "bg-[#423A8E] text-white shadow-md"
                        : "text-slate-500 hover:text-[#1e2432]"
                    }`}
                  >
                    {s.replace(/_/g, " ")}
                  </button>
                ))}
              </div>

              <div className="flex items-center gap-3">
                <select
                  value={bosCourseFilter}
                  onChange={(e) => setBosCourseFilter(e.target.value)}
                  className="bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-xs font-semibold text-slate-700 focus:outline-none"
                >
                  <option value="all">All Courses</option>
                  {courses.map((c) => (
                    <option key={c.id} value={String(c.id)}>
                      {c.code} — {c.title}
                    </option>
                  ))}
                </select>

                <button
                  onClick={() => setIsBosModalOpen(true)}
                  className="px-4 py-2 rounded-xl text-xs font-bold bg-[#423A8E] text-white hover:bg-[#352e75] shadow-md transition-all flex items-center gap-1.5"
                >
                  + Log BoS Decision
                </button>
              </div>
            </div>

            {/* Revisions List */}
            {filteredRevisions.length === 0 ? (
              <div className="glass-panel p-8 rounded-3xl border border-slate-200 text-center space-y-4 max-w-lg mx-auto">
                <div className="w-16 h-16 rounded-2xl bg-[#423A8E]/10 border border-[#423A8E]/30 flex items-center justify-center text-3xl mx-auto">
                  📋
                </div>
                <h3 className="text-lg font-bold text-[#1e2432]">No BoS Curriculum Revisions Logged</h3>
                <p className="text-xs text-slate-500">
                  Track Board of Studies decisions, syllabus updates, and pedagogical changes triggered by outcome attainment gap findings.
                </p>
                <button
                  onClick={() => setIsBosModalOpen(true)}
                  className="px-5 py-2.5 rounded-xl text-xs font-bold bg-[#423A8E] text-white shadow-md"
                >
                  + Log First BoS Recommendation
                </button>
              </div>
            ) : (
              <div className="space-y-4">
                {filteredRevisions.map((rev) => {
                  const statusColors: Record<string, string> = {
                    PROPOSED: "bg-amber-500/15 text-amber-700 border-amber-500/30",
                    BOS_APPROVED: "bg-[#0D6EFD]/10 text-[#0D6EFD] border-blue-500/30",
                    ACADEMIC_COUNCIL_RATIFIED: "bg-[#423A8E]/10 text-[#423A8E] border-[#423A8E]/30",
                    IMPLEMENTED: "bg-[#198754]/10 text-[#198754] border-[#198754]/30",
                  };
                  const badge = statusColors[rev.status] || "bg-slate-100 text-slate-700 border-slate-300";

                  return (
                    <div key={rev.id} className="glass-card rounded-2xl p-6 border border-slate-200 space-y-4">
                      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 pb-3">
                        <div className="flex items-center gap-3">
                          <span className="px-2.5 py-1 rounded-lg bg-[#423A8E]/10 text-[#423A8E] border border-[#423A8E]/30 font-mono font-bold text-xs">
                            {rev.meeting_no} ({rev.meeting_date})
                          </span>
                          {rev.course_code && (
                            <span className="px-2.5 py-1 rounded-lg bg-[#423A8E]/10 text-[#423A8E] border border-[#423A8E]/30 font-bold text-xs">
                              {rev.course_code}
                            </span>
                          )}
                          <span className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider border ${badge}`}>
                            {rev.status.replace(/_/g, " ")}
                          </span>
                        </div>

                        <div className="flex items-center gap-2">
                          <span className="text-[11px] font-mono text-slate-500">
                            Effective: <strong className="text-slate-800">{rev.effective_term}</strong>
                          </span>
                          <span className="text-[10px] px-2 py-0.5 rounded-md bg-slate-50 border border-slate-200 text-slate-500">
                            {rev.revision_type}
                          </span>
                        </div>
                      </div>

                      {/* Attainment Trigger Banner */}
                      {rev.cqi_target_code && (
                        <div className="p-3 rounded-xl bg-[#423A8E]/10 border border-[#423A8E]/30 flex items-center justify-between text-xs">
                          <div className="flex items-center gap-2">
                            <span className="text-[#423A8E] font-bold">🎯 Triggered by Attainment Shortfall:</span>
                            <span className="font-mono font-extrabold text-[#1e2432]">{rev.cqi_target_code}</span>
                            {rev.cqi_gap_observed !== null && rev.cqi_gap_target !== null && (
                              <span className="text-[#DC3545] font-mono">
                                (Observed L{rev.cqi_gap_observed.toFixed(2)} vs Target L{rev.cqi_gap_target.toFixed(2)})
                              </span>
                            )}
                          </div>
                          <span className="text-[10px] font-semibold text-[#423A8E] uppercase">
                            Direct Outcome Attainment Linkage
                          </span>
                        </div>
                      )}

                      {/* Agenda */}
                      <div>
                        <h4 className="text-sm font-bold text-[#1e2432] mb-1">{rev.agenda_item}</h4>
                      </div>

                      {/* Recommendation & Action Taken */}
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
                        <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 space-y-1">
                          <p className="text-[10px] font-bold uppercase text-slate-500 tracking-wider">
                            BoS Committee Recommendation
                          </p>
                          <p className="text-slate-800 leading-relaxed">{rev.recommendation}</p>
                        </div>

                        <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 space-y-1">
                          <p className="text-[10px] font-bold uppercase text-slate-500 tracking-wider">
                            Syllabus / Action Taken
                          </p>
                          <p className="text-[#198754]/90 leading-relaxed">{rev.action_taken}</p>
                        </div>
                      </div>

                      {/* Status Transition Action Buttons */}
                      <div className="pt-2 border-t border-slate-200 flex items-center justify-between gap-3 text-xs">
                        <span className="text-[11px] text-slate-500 font-semibold">
                          Workflow Transition:
                        </span>

                        <div className="flex items-center gap-2">
                          {rev.status === "PROPOSED" && (
                            <button
                              onClick={() => handleUpdateBosStatus(rev.id, "BOS_APPROVED")}
                              className="px-3 py-1 rounded-xl text-xs font-semibold bg-[#0D6EFD]/10 text-[#0D6EFD] border border-blue-500/30 hover:bg-blue-600/30 transition-all"
                            >
                              ✓ Approve at BoS
                            </button>
                          )}
                          {rev.status === "BOS_APPROVED" && (
                            <button
                              onClick={() => handleUpdateBosStatus(rev.id, "ACADEMIC_COUNCIL_RATIFIED")}
                              className="px-3 py-1 rounded-xl text-xs font-semibold bg-[#423A8E]/10 text-[#423A8E] border border-[#423A8E]/30 hover:bg-[#423A8E]/20 transition-all"
                            >
                              ✓ Ratify (Academic Council)
                            </button>
                          )}
                          {rev.status !== "IMPLEMENTED" && (
                            <button
                              onClick={() => handleUpdateBosStatus(rev.id, "IMPLEMENTED")}
                              className="px-3 py-1 rounded-xl text-xs font-semibold bg-[#198754]/10 text-[#198754] border border-[#198754]/30 hover:bg-emerald-600/30 transition-all"
                            >
                              🚀 Mark Implemented in Syllabus
                            </button>
                          )}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* Modal: Escalate CQI to BoS */}
        {isEscalateModalOpen && targetCqiAction && (
          <div className="fixed inset-0 bg-slate-50 backdrop-blur-sm z-50 flex items-center justify-center p-4">
            <div className="glass-panel max-w-lg w-full p-6 rounded-3xl border border-slate-200 shadow-2xl space-y-5">
              <div className="flex items-center justify-between border-b border-slate-200 pb-3">
                <div>
                  <h3 className="text-base font-bold text-[#1e2432]">Escalate Attainment Gap to BoS</h3>
                  <p className="text-xs text-slate-500">
                    Target: {targetCqiAction.target_code} (Observed: {targetCqiAction.observed_level.toFixed(2)} vs Target: {targetCqiAction.target_level.toFixed(2)})
                  </p>
                </div>
                <button onClick={() => setIsEscalateModalOpen(false)} className="text-slate-500 hover:text-[#1e2432] font-bold">
                  ✕
                </button>
              </div>

              <form onSubmit={handleEscalateSubmit} className="space-y-4 text-xs">
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">BoS Meeting No</label>
                    <input
                      type="text"
                      required
                      value={escalateForm.meeting_no}
                      onChange={(e) => setEscalateForm({ ...escalateForm, meeting_no: e.target.value })}
                      className="w-full px-3 py-2 rounded-xl bg-slate-50 border border-slate-300 text-[#1e2432] font-mono"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">Meeting Date</label>
                    <input
                      type="date"
                      required
                      value={escalateForm.meeting_date}
                      onChange={(e) => setEscalateForm({ ...escalateForm, meeting_date: e.target.value })}
                      className="w-full px-3 py-2 rounded-xl bg-slate-50 border border-slate-300 text-[#1e2432]"
                    />
                  </div>
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Agenda Item Title</label>
                  <input
                    type="text"
                    required
                    value={escalateForm.agenda_item}
                    onChange={(e) => setEscalateForm({ ...escalateForm, agenda_item: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl bg-slate-50 border border-slate-300 text-[#1e2432]"
                  />
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">Revision Type</label>
                    <select
                      value={escalateForm.revision_type}
                      onChange={(e) => setEscalateForm({ ...escalateForm, revision_type: e.target.value })}
                      className="w-full px-3 py-2 rounded-xl bg-slate-50 border border-slate-300 text-[#1e2432]"
                    >
                      <option value="Syllabus Content Addition">Syllabus Content Addition</option>
                      <option value="Bloom Level Realignment">Bloom Level Realignment</option>
                      <option value="Pedagogy & Teaching Method">Pedagogy & Teaching Method</option>
                      <option value="Lab Practical Restructure">Lab Practical Restructure</option>
                      <option value="Prerequisite Revision">Prerequisite Revision</option>
                      <option value="Credit / Hours Allocation">Credit / Hours Allocation</option>
                    </select>
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">Effective Term</label>
                    <input
                      type="text"
                      required
                      value={escalateForm.effective_term}
                      onChange={(e) => setEscalateForm({ ...escalateForm, effective_term: e.target.value })}
                      className="w-full px-3 py-2 rounded-xl bg-slate-50 border border-slate-300 text-[#1e2432] font-mono"
                    />
                  </div>
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 mb-1">BoS Committee Recommendation</label>
                  <textarea
                    required
                    rows={2}
                    value={escalateForm.recommendation}
                    onChange={(e) => setEscalateForm({ ...escalateForm, recommendation: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl bg-slate-50 border border-slate-300 text-[#1e2432]"
                  />
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Curriculum / Syllabus Action Taken</label>
                  <textarea
                    required
                    rows={2}
                    value={escalateForm.action_taken}
                    onChange={(e) => setEscalateForm({ ...escalateForm, action_taken: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl bg-slate-50 border border-slate-300 text-[#1e2432]"
                  />
                </div>

                <div className="flex justify-end gap-3 pt-2">
                  <button
                    type="button"
                    onClick={() => setIsEscalateModalOpen(false)}
                    className="px-4 py-2 rounded-xl bg-slate-100 text-slate-700 hover:bg-slate-200"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    className="px-5 py-2 rounded-xl font-bold bg-[#423A8E] text-white hover:bg-[#352e75] shadow-md"
                  >
                    Log to BoS Register
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}

        {/* Modal: New Manual BoS Revision */}
        {isBosModalOpen && (
          <div className="fixed inset-0 bg-slate-50 backdrop-blur-sm z-50 flex items-center justify-center p-4">
            <div className="glass-panel max-w-lg w-full p-6 rounded-3xl border border-slate-200 shadow-2xl space-y-5">
              <div className="flex items-center justify-between border-b border-slate-200 pb-3">
                <h3 className="text-base font-bold text-[#1e2432]">Record BoS Curriculum Revision Decision</h3>
                <button onClick={() => setIsBosModalOpen(false)} className="text-slate-500 hover:text-[#1e2432] font-bold">
                  ✕
                </button>
              </div>

              <form onSubmit={handleCreateBosSubmit} className="space-y-4 text-xs">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Target Course (Optional)</label>
                  <select
                    value={bosForm.course_id}
                    onChange={(e) => setBosForm({ ...bosForm, course_id: e.target.value === "" ? "" : Number(e.target.value) })}
                    className="w-full px-3 py-2 rounded-xl bg-slate-50 border border-slate-300 text-[#1e2432]"
                  >
                    <option value="">-- General Program Level / Select Course --</option>
                    {courses.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.code} — {c.title}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">BoS Meeting No</label>
                    <input
                      type="text"
                      required
                      placeholder="e.g. BoS-2026-02"
                      value={bosForm.meeting_no}
                      onChange={(e) => setBosForm({ ...bosForm, meeting_no: e.target.value })}
                      className="w-full px-3 py-2 rounded-xl bg-slate-50 border border-slate-300 text-[#1e2432] font-mono"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">Meeting Date</label>
                    <input
                      type="date"
                      required
                      value={bosForm.meeting_date}
                      onChange={(e) => setBosForm({ ...bosForm, meeting_date: e.target.value })}
                      className="w-full px-3 py-2 rounded-xl bg-slate-50 border border-slate-300 text-[#1e2432]"
                    />
                  </div>
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Agenda Item Title</label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. Syllabus restructuring for dynamic programming"
                    value={bosForm.agenda_item}
                    onChange={(e) => setBosForm({ ...bosForm, agenda_item: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl bg-slate-50 border border-slate-300 text-[#1e2432]"
                  />
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">Revision Type</label>
                    <select
                      value={bosForm.revision_type}
                      onChange={(e) => setBosForm({ ...bosForm, revision_type: e.target.value })}
                      className="w-full px-3 py-2 rounded-xl bg-slate-50 border border-slate-300 text-[#1e2432]"
                    >
                      <option value="Syllabus Content Addition">Syllabus Content Addition</option>
                      <option value="Bloom Level Realignment">Bloom Level Realignment</option>
                      <option value="Pedagogy & Teaching Method">Pedagogy & Teaching Method</option>
                      <option value="Lab Practical Restructure">Lab Practical Restructure</option>
                      <option value="Prerequisite Revision">Prerequisite Revision</option>
                      <option value="Credit / Hours Allocation">Credit / Hours Allocation</option>
                    </select>
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">Effective Term</label>
                    <input
                      type="text"
                      required
                      value={bosForm.effective_term}
                      onChange={(e) => setBosForm({ ...bosForm, effective_term: e.target.value })}
                      className="w-full px-3 py-2 rounded-xl bg-slate-50 border border-slate-300 text-[#1e2432] font-mono"
                    />
                  </div>
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 mb-1">BoS Committee Recommendation</label>
                  <textarea
                    required
                    rows={2}
                    placeholder="Enter formal BoS resolution and committee advice..."
                    value={bosForm.recommendation}
                    onChange={(e) => setBosForm({ ...bosForm, recommendation: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl bg-slate-50 border border-slate-300 text-[#1e2432]"
                  />
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Curriculum / Syllabus Action Taken</label>
                  <textarea
                    required
                    rows={2}
                    placeholder="Detailed syllabus updates, unit modifications, or lab exercise inclusions..."
                    value={bosForm.action_taken}
                    onChange={(e) => setBosForm({ ...bosForm, action_taken: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl bg-slate-50 border border-slate-300 text-[#1e2432]"
                  />
                </div>

                <div className="flex justify-end gap-3 pt-2">
                  <button
                    type="button"
                    onClick={() => setIsBosModalOpen(false)}
                    className="px-4 py-2 rounded-xl bg-slate-100 text-slate-700 hover:bg-slate-200"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    className="px-5 py-2 rounded-xl font-bold bg-[#423A8E] text-white hover:bg-[#352e75] shadow-md"
                  >
                    Save BoS Record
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
