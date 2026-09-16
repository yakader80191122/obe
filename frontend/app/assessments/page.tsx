"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { api } from "@/lib/api";

type Assessment = {
  id: number;
  course_id: number;
  kind: string;
  name: string;
  term: string;
  rubric_id?: number | null;
  component_type?: string | null;
};

type Course = {
  id: number;
  code: string;
  title: string;
};

export default function AssessmentsCatalogPage() {
  const [assessments, setAssessments] = useState<Assessment[]>([]);
  const [courses, setCourses] = useState<Course[]>([]);
  const [rubrics, setRubrics] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [academicYear, setAcademicYear] = useState("2026-2027");

  // Modal State
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [selectedCourseId, setSelectedCourseId] = useState<number | "">("");
  const [kind, setKind] = useState("internal_test");
  const [componentType, setComponentType] = useState("written");
  const [name, setName] = useState("CAT-1");
  const [term, setTerm] = useState("2026-Odd");
  const [useRubric, setUseRubric] = useState(false);
  const [selectedRubricId, setSelectedRubricId] = useState<number | "">("");

  useEffect(() => {
    loadData();
    if (typeof window !== "undefined") {
      setAcademicYear(localStorage.getItem("obe_academic_year") || "2026-2027");
      const listener = () => {
        setAcademicYear(localStorage.getItem("obe_academic_year") || "2026-2027");
      };
      window.addEventListener("academic_year_changed", listener);
      return () => window.removeEventListener("academic_year_changed", listener);
    }
  }, []);

  async function loadData() {
    setLoading(true);
    try {
      const regList = await api.listRegulations().catch(() => []);
      const rubricList = await api.listRubrics().catch(() => []);
      setRubrics(rubricList);

      if (regList.length > 0) {
        const cLists = await Promise.all(
          regList.map((r: { id: number }) => api.listCourses(r.id).catch(() => []))
        );
        const allCourses: Course[] = cLists.flat();
        setCourses(allCourses);

        if (allCourses.length > 0) {
          const asmLists = await Promise.all(
            allCourses.map((c: Course) =>
              fetch(`${process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:8000"}/courses/${c.id}/assessments`, { credentials: "include" })
                .then((res) => (res.ok ? res.json() : []))
                .catch(() => [])
            )
          );
          setAssessments(asmLists.flat());
        }
      }
    } finally {
      setLoading(false);
    }
  }

  async function handleCreateAssessment(e: React.FormEvent) {
    e.preventDefault();
    if (!selectedCourseId || !name) return;
    try {
      const res = await fetch(
        `${process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:8000"}/courses/${selectedCourseId}/assessments`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          credentials: "include",
          body: JSON.stringify({
            kind,
            name,
            term,
            component_type: componentType === "written" ? null : componentType,
            rubric_id: useRubric && selectedRubricId ? Number(selectedRubricId) : null,
          }),
        }
      );
      if (!res.ok) throw new Error("Failed to create assessment");
      const newAsm = await res.json();
      setAssessments((prev) => [...prev, newAsm]);
      setIsModalOpen(false);
      setUseRubric(false);
      setSelectedRubricId("");
      setComponentType("written");
    } catch (err: unknown) {
      alert(err instanceof Error ? err.message : "Failed to create assessment");
    }
  }

  return (
    <div className="min-h-screen bg-[#090d16] text-slate-100 p-6 md:p-10 relative overflow-hidden space-y-8">
      {/* Ambient Lighting */}
      <div className="glow-effect top-10 left-1/3 !bg-[radial-gradient(circle,rgba(168,85,247,0.18)_0%,rgba(0,0,0,0)_70%)]"></div>

      <div className="max-w-7xl mx-auto space-y-8 relative z-10">
        {/* Top Header */}
        <header className="flex flex-col md:flex-row md:items-center justify-between gap-4 glass-panel p-6 rounded-3xl border border-slate-800 shadow-2xl">
          <div className="flex items-center gap-4">
            <div className="h-12 w-12 rounded-2xl bg-gradient-to-tr from-emerald-600 via-teal-600 to-indigo-600 flex items-center justify-center font-bold text-2xl text-white shadow-lg shadow-emerald-600/30">
              📝
            </div>
            <div>
              <div className="flex items-center gap-2.5">
                <h1 className="text-2xl font-extrabold text-white tracking-tight">Assessments & Marks Entry Grid</h1>
                <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider bg-emerald-500/15 border border-emerald-500/30 text-emerald-300">
                  📅 Academic Year {academicYear}
                </span>
              </div>
              <p className="text-xs text-slate-400 mt-0.5">
                Keyboard-Navigable Mark Entry Grids, Question Bloom Tagging, and Excel Bulk Imports
              </p>
            </div>
          </div>

          <button
            onClick={() => setIsModalOpen(true)}
            className="px-4 py-2.5 rounded-xl text-xs font-bold bg-emerald-600 hover:bg-emerald-500 text-white shadow-md shadow-emerald-600/30 transition-all shrink-0 flex items-center gap-1.5"
          >
            + Create Assessment
          </button>
        </header>

        {/* Assessments Grid */}
        {loading ? (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {[1, 2, 3].map((i) => (
              <div key={i} className="h-44 glass-card rounded-3xl animate-pulse"></div>
            ))}
          </div>
        ) : assessments.length === 0 ? (
          <div className="glass-panel p-8 rounded-3xl border border-slate-800 text-center space-y-4 max-w-lg mx-auto">
            <div className="w-16 h-16 rounded-2xl bg-emerald-500/10 border border-emerald-500/30 flex items-center justify-center text-3xl mx-auto">
              📝
            </div>
            <h3 className="text-lg font-bold text-white">No Assessments Created Yet</h3>
            <p className="text-xs text-slate-400">
              Click "+ Create Assessment" or seed demo academic data from the Org Hierarchy page.
            </p>
            <button
              onClick={() => setIsModalOpen(true)}
              className="px-5 py-2.5 rounded-xl text-xs font-bold bg-emerald-600 text-white shadow-md"
            >
              + Create Assessment
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {assessments.map((asm) => {
              const c = courses.find((item) => item.id === asm.course_id);
              return (
                <div key={asm.id} className="glass-card p-6 rounded-3xl space-y-4 flex flex-col justify-between group">
                  <div>
                    <div className="flex items-center justify-between gap-2 mb-2">
                      {asm.component_type && asm.component_type !== "written" ? (
                        <span className="text-[10px] font-bold text-purple-300 px-2.5 py-1 rounded-lg bg-purple-500/15 border border-purple-500/30 uppercase flex items-center gap-1">
                          <span>
                            {asm.component_type === "lab"
                              ? "🔬 Lab"
                              : asm.component_type === "project"
                              ? "🛠️ Project"
                              : asm.component_type === "seminar"
                              ? "🎤 Seminar"
                              : asm.component_type === "internship"
                              ? "🏢 Internship"
                              : asm.component_type === "viva"
                              ? "🗣️ Viva"
                              : asm.component_type}
                          </span>
                        </span>
                      ) : (
                        <span className="text-xs font-mono font-extrabold text-emerald-400 px-2.5 py-1 rounded-lg bg-emerald-500/10 border border-emerald-500/20">
                          {asm.kind}
                        </span>
                      )}
                      <span className="text-[10px] font-bold text-slate-400 uppercase">{asm.term}</span>
                    </div>
                    <h3 className="text-lg font-bold text-white group-hover:text-emerald-300 transition-colors">
                      {asm.name}
                    </h3>
                    <p className="text-xs font-semibold text-slate-400 mt-1">
                      {c ? `${c.code} — ${c.title}` : `Course ID #${asm.course_id}`}
                    </p>
                  </div>

                  <div className="pt-3 border-t border-slate-800/80 flex items-center justify-between gap-2 text-xs font-bold w-full">
                    {asm.rubric_id || (asm.component_type && asm.component_type !== "written") ? (
                      <Link
                        href={`/assessments/${asm.id}/rubric`}
                        className="flex-1 px-3 py-2.5 rounded-xl bg-gradient-to-r from-purple-600 to-indigo-600 text-white shadow-md shadow-purple-600/30 hover:opacity-95 transition-all text-center flex items-center justify-center gap-1.5"
                      >
                        <span>📋</span> Rubric Grid
                      </Link>
                    ) : (
                      <Link
                        href={`/assessments/${asm.id}/marks`}
                        className="flex-1 px-3 py-2.5 rounded-xl bg-gradient-to-r from-emerald-600 to-teal-600 text-white shadow-md shadow-emerald-600/30 hover:opacity-95 transition-all text-center flex items-center justify-center gap-1.5"
                      >
                        <span>📝</span> Marks
                      </Link>
                    )}
                    <Link
                      href={`/assessments/${asm.id}/paper`}
                      className="flex-1 px-3 py-2.5 rounded-xl bg-slate-900 border border-slate-800 text-slate-300 hover:text-white transition-all text-center flex items-center justify-center gap-1.5"
                    >
                      <span>📄</span> Gen Paper
                    </Link>
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {/* Modal: Create Assessment */}
        {isModalOpen && (
          <div className="fixed inset-0 bg-black/70 backdrop-blur-sm z-50 flex items-center justify-center p-4">
            <div className="glass-panel max-w-md w-full p-6 rounded-3xl border border-slate-800 shadow-2xl space-y-6">
              <div className="flex items-center justify-between border-b border-slate-800 pb-3">
                <h3 className="text-base font-bold text-white">Create Assessment</h3>
                <button onClick={() => setIsModalOpen(false)} className="text-slate-400 hover:text-white font-bold cursor-pointer">
                  ✕
                </button>
              </div>

              <form onSubmit={handleCreateAssessment} className="space-y-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-300 mb-1.5">Select Course</label>
                  <select
                    required
                    value={selectedCourseId}
                    onChange={(e) => setSelectedCourseId(Number(e.target.value))}
                    className="w-full px-4 py-2.5 rounded-xl bg-slate-900 border border-slate-700 text-xs text-white focus:outline-none focus:border-emerald-500"
                  >
                    <option value="">-- Choose Course --</option>
                    {courses.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.code} — {c.title}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-300 mb-1.5">Component Type</label>
                  <select
                    value={componentType}
                    onChange={(e) => {
                      const val = e.target.value;
                      setComponentType(val);
                      if (val !== "written") {
                        setUseRubric(true);
                        const match = rubrics.find((r) => r.component_type === val);
                        if (match) setSelectedRubricId(match.id);
                      }
                    }}
                    className="w-full px-4 py-2.5 rounded-xl bg-slate-900 border border-slate-700 text-xs text-white focus:outline-none focus:border-purple-500"
                  >
                    <option value="written">Written Examination (Standard Question Paper)</option>
                    <option value="lab">🔬 Laboratory / Practical Experiment</option>
                    <option value="project">🛠️ Capstone / Design Project</option>
                    <option value="seminar">🎤 Technical Seminar & Presentation</option>
                    <option value="internship">🏢 Industrial Internship / Training</option>
                    <option value="viva">🗣️ Comprehensive Viva-Voce</option>
                  </select>
                </div>

                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-semibold text-slate-300 mb-1.5">Assessment Kind</label>
                    <select
                      value={kind}
                      onChange={(e) => setKind(e.target.value)}
                      className="w-full px-4 py-2.5 rounded-xl bg-slate-900 border border-slate-700 text-xs text-white focus:outline-none focus:border-emerald-500"
                    >
                      <option value="internal_test">Continuous Assessment (CAT)</option>
                      <option value="assignment">Assignment / Coursework</option>
                      <option value="end_sem">Semester Exam</option>
                    </select>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-300 mb-1.5">Term</label>
                    <input
                      type="text"
                      required
                      placeholder="e.g. 2026-Odd"
                      value={term}
                      onChange={(e) => setTerm(e.target.value)}
                      className="w-full px-4 py-2.5 rounded-xl bg-slate-900 border border-slate-700 text-xs text-white font-mono"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-300 mb-1.5">Assessment Name</label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. Lab Practical Exam or Design Project Review 1"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    className="w-full px-4 py-2.5 rounded-xl bg-slate-900 border border-slate-700 text-xs text-white"
                  />
                </div>

                <div className="space-y-3 p-3.5 rounded-2xl bg-slate-950 border border-slate-850">
                  <label className="flex items-center gap-2 text-xs font-bold text-slate-300 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={useRubric}
                      onChange={(e) => setUseRubric(e.target.checked)}
                      className="rounded bg-slate-900 border-slate-700 text-purple-600 focus:ring-0 cursor-pointer"
                    />
                    <span>Evaluate using Rubric template</span>
                  </label>

                  {useRubric && (
                    <div>
                      <label className="block text-[10px] text-slate-400 font-bold uppercase mb-1">Select Rubric Template</label>
                      <select
                        required={useRubric}
                        value={selectedRubricId}
                        onChange={(e) => setSelectedRubricId(e.target.value === "" ? "" : Number(e.target.value))}
                        className="w-full px-3 py-2 rounded-xl bg-slate-900 border border-slate-800 text-xs text-white focus:outline-none focus:border-purple-500"
                      >
                        <option value="">-- Choose Rubric Template --</option>
                        {rubrics.map((r) => (
                          <option key={r.id} value={r.id}>
                            {r.name} ({r.component_type ? `${r.component_type.toUpperCase()} • ` : ""}{r.criteria?.length || 0} criteria)
                          </option>
                        ))}
                      </select>
                    </div>
                  )}
                </div>

                <div className="flex justify-end gap-3 pt-2">
                  <button
                    type="button"
                    onClick={() => setIsModalOpen(false)}
                    className="px-4 py-2 rounded-xl text-xs font-semibold bg-slate-800 text-slate-300 hover:bg-slate-700 cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    className="px-5 py-2 rounded-xl text-xs font-semibold bg-emerald-600 text-white hover:bg-emerald-500 shadow-md cursor-pointer"
                  >
                    Save Assessment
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
