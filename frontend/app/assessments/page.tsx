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
  semester?: number;
};

export default function AssessmentsCatalogPage() {
  const [assessments, setAssessments] = useState<Assessment[]>([]);
  const [courses, setCourses] = useState<Course[]>([]);
  const [rubrics, setRubrics] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [academicYear, setAcademicYear] = useState("2026-2027");
  const [selectedSemFilter, setSelectedSemFilter] = useState<number | "all">("all");

  // Modal State (Multi-Course & Multi-Term Selection)
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [selectedCourseIds, setSelectedCourseIds] = useState<number[]>([]);
  const [selectedTerms, setSelectedTerms] = useState<string[]>(["2026-Odd"]);
  const [customTerm, setCustomTerm] = useState("");
  const [kind, setKind] = useState("internal_test");
  const [componentType, setComponentType] = useState("written");
  const [name, setName] = useState("CAT-1");
  const [useRubric, setUseRubric] = useState(false);
  const [selectedRubricId, setSelectedRubricId] = useState<number | "">("");
  const [isSubmitting, setIsSubmitting] = useState(false);

  // Dropdown Popover UI States
  const [isCourseDropdownOpen, setIsCourseDropdownOpen] = useState(false);
  const [isTermDropdownOpen, setIsTermDropdownOpen] = useState(false);
  const [courseSearch, setCourseSearch] = useState("");

  useEffect(() => {
    loadData();
    if (typeof window !== "undefined") {
      const year = localStorage.getItem("obe_academic_year") || "2026-2027";
      setAcademicYear(year);
      const startYr = year.split("-")[0] || "2026";
      setSelectedTerms([`${startYr}-Odd`]);

      const listener = () => {
        const updatedYear = localStorage.getItem("obe_academic_year") || "2026-2027";
        setAcademicYear(updatedYear);
        const updatedStart = updatedYear.split("-")[0] || "2026";
        setSelectedTerms([`${updatedStart}-Odd`]);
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
    if (selectedCourseIds.length === 0) {
      alert("Please select at least one course.");
      return;
    }
    if (selectedTerms.length === 0) {
      alert("Please select at least one academic term.");
      return;
    }
    if (!name.trim()) return;

    setIsSubmitting(true);
    try {
      const createdAsms: Assessment[] = [];
      for (const courseId of selectedCourseIds) {
        for (const t of selectedTerms) {
          const newAsm = await api.createAssessment(courseId, {
            kind,
            name,
            term: t,
            component_type: componentType === "written" ? null : componentType,
            rubric_id: useRubric && selectedRubricId ? Number(selectedRubricId) : null,
          });
          createdAsms.push(newAsm);
        }
      }
      setAssessments((prev) => [...prev, ...createdAsms]);
      setIsModalOpen(false);
      setIsCourseDropdownOpen(false);
      setIsTermDropdownOpen(false);
      setSelectedCourseIds([]);
      setUseRubric(false);
      setSelectedRubricId("");
      setComponentType("written");
    } catch (err: unknown) {
      alert(err instanceof Error ? err.message : "Failed to create assessments");
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <div className="min-h-screen bg-[#f4f6fa] text-slate-800 p-6 md:p-10 relative overflow-hidden space-y-8">
      {/* Ambient Lighting */}
      <div className="glow-effect top-10 left-1/3 !bg-[radial-gradient(circle,rgba(168,85,247,0.18)_0%,rgba(0,0,0,0)_70%)]"></div>

      <div className="max-w-7xl mx-auto space-y-8 relative z-10">
        {/* Top Header */}
        <header className="flex flex-col md:flex-row md:items-center justify-between gap-4 glass-panel p-6 rounded-3xl border border-slate-200 shadow-2xl">
          <div className="flex items-center gap-4">
            <div className="h-12 w-12 rounded-2xl bg-gradient-to-tr from-emerald-600 via-teal-600 to-indigo-600 flex items-center justify-center font-bold text-2xl text-white shadow-lg shadow-emerald-600/30">
              📝
            </div>
            <div>
              <div className="flex items-center gap-2.5">
                <h1 className="text-2xl font-extrabold text-[#1e2432] tracking-tight">Assessments & Marks Entry Grid</h1>
                <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider bg-[#198754]/10 border border-[#198754]/30 text-[#198754]">
                  📅 Academic Year {academicYear}
                </span>
              </div>
              <p className="text-xs text-slate-500 mt-0.5">
                Keyboard-Navigable Mark Entry Grids, Question Bloom Tagging, and Excel Bulk Imports
              </p>
            </div>
          </div>

          <button
            onClick={() => setIsModalOpen(true)}
            className="px-4 py-2.5 rounded-xl text-xs font-bold bg-[#198754] hover:bg-[#157347] text-white shadow-md shadow-emerald-600/30 transition-all shrink-0 flex items-center gap-1.5"
          >
            + Create Assessment
          </button>
        </header>

        {/* Semester Filter Tabs */}
        {!loading && courses.length > 0 && (
          <div className="flex items-center gap-2 overflow-x-auto pb-2 border-b border-slate-200 scrollbar-none">
            <button
              onClick={() => setSelectedSemFilter("all")}
              className={`px-3.5 py-1.5 rounded-xl text-xs font-bold transition-all shrink-0 cursor-pointer ${selectedSemFilter === "all"
                  ? "bg-[#198754] text-white shadow-md shadow-emerald-600/30"
                  : "bg-slate-50 border border-slate-200 text-slate-500 hover:text-[#1e2432]"
                }`}
            >
              All Semesters ({assessments.length})
            </button>
            {[1, 2, 3, 4, 5, 6, 7, 8].map((sem) => {
              const semAsmCount = assessments.filter((asm) => {
                const c = courses.find((item) => item.id === asm.course_id);
                return c?.semester === sem;
              }).length;
              if (semAsmCount === 0 && !courses.some((c) => c.semester === sem)) return null;
              return (
                <button
                  key={sem}
                  onClick={() => setSelectedSemFilter(sem)}
                  className={`px-3.5 py-1.5 rounded-xl text-xs font-bold transition-all shrink-0 cursor-pointer flex items-center gap-1.5 ${selectedSemFilter === sem
                      ? "bg-[#198754] text-white shadow-md shadow-emerald-600/30"
                      : "bg-slate-50 border border-slate-200 text-slate-500 hover:text-[#1e2432]"
                    }`}
                >
                  <span>Sem {sem}</span>
                  <span
                    className={`px-1.5 py-0.2 text-[10px] rounded-full font-mono ${selectedSemFilter === sem ? "bg-white/20 text-white" : "bg-slate-100 text-slate-500"
                      }`}
                  >
                    {semAsmCount}
                  </span>
                </button>
              );
            })}
          </div>
        )}

        {/* Assessments Grid grouped by Semester */}
        {loading ? (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {[1, 2, 3].map((i) => (
              <div key={i} className="h-44 glass-card rounded-3xl animate-pulse"></div>
            ))}
          </div>
        ) : assessments.length === 0 ? (
          <div className="glass-panel p-8 rounded-3xl border border-slate-200 text-center space-y-4 max-w-lg mx-auto">
            <div className="w-16 h-16 rounded-2xl bg-[#198754]/10 border border-[#198754]/30 flex items-center justify-center text-3xl mx-auto">
              📝
            </div>
            <h3 className="text-lg font-bold text-[#1e2432]">No Assessments Created Yet</h3>
            <p className="text-xs text-slate-500">
              Click "+ Create Assessment" or seed demo academic data from the Org Hierarchy page.
            </p>
            <button
              onClick={() => setIsModalOpen(true)}
              className="px-5 py-2.5 rounded-xl text-xs font-bold bg-[#198754] text-white shadow-md"
            >
              + Create Assessment
            </button>
          </div>
        ) : (
          <div className="space-y-10">
            {Object.entries(
              assessments
                .filter((asm) => {
                  if (selectedSemFilter === "all") return true;
                  const c = courses.find((item) => item.id === asm.course_id);
                  return c?.semester === selectedSemFilter;
                })
                .reduce((acc, asm) => {
                  const c = courses.find((item) => item.id === asm.course_id);
                  const semKey = c?.semester ? `Semester ${c.semester}` : "General / Other Semesters";
                  if (!acc[semKey]) acc[semKey] = [];
                  acc[semKey].push(asm);
                  return acc;
                }, {} as Record<string, Assessment[]>)
            ).map(([semTitle, asmList]) => (
              <div key={semTitle} className="space-y-4">
                <div className="flex items-center gap-3 pb-1 border-b border-slate-200">
                  <div className="h-7 w-7 rounded-lg bg-[#198754]/10 border border-[#198754]/30 flex items-center justify-center text-sm font-bold text-[#198754]">
                    🎓
                  </div>
                  <h2 className="text-base font-extrabold text-[#1e2432] tracking-wide">{semTitle}</h2>
                  <span className="text-[10px] font-extrabold px-2 py-0.5 rounded-full bg-slate-100 text-slate-500">
                    {asmList.length} {asmList.length === 1 ? "Assessment" : "Assessments"}
                  </span>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                  {asmList.map((asm) => {
                    const c = courses.find((item) => item.id === asm.course_id);
                    return (
                      <div key={asm.id} className="glass-card p-6 rounded-3xl space-y-4 flex flex-col justify-between group">
                        <div>
                          <div className="flex items-center justify-between gap-2 mb-2">
                            {asm.component_type && asm.component_type !== "written" ? (
                              <span className="text-[10px] font-bold text-[#423A8E] px-2.5 py-1 rounded-lg bg-[#423A8E]/10 border border-[#423A8E]/30 uppercase flex items-center gap-1">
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
                              <span className="text-xs font-mono font-extrabold text-[#198754] px-2.5 py-1 rounded-lg bg-[#198754]/10 border border-[#198754]/30">
                                {asm.kind}
                              </span>
                            )}
                            <div className="flex items-center gap-1.5">
                              {c?.semester && (
                                <span className="text-[10px] font-bold text-[#198754] bg-[#198754]/10 px-2 py-0.5 rounded-md border border-[#198754]/30">
                                  Sem {c.semester}
                                </span>
                              )}
                              <span className="text-[10px] font-bold text-slate-500 uppercase bg-slate-50 px-2 py-0.5 rounded-md border border-slate-200">
                                Term: {asm.term}
                              </span>
                            </div>
                          </div>
                          <h3 className="text-lg font-bold text-[#1e2432] group-hover:text-[#198754] transition-colors">
                            {asm.name}
                          </h3>
                          <p className="text-xs font-semibold text-slate-500 mt-1">
                            {c ? `${c.code} — ${c.title}` : `Course ID #${asm.course_id}`}
                          </p>
                        </div>

                        <div className="pt-3 border-t border-slate-200 flex items-center justify-between gap-2 text-xs font-bold w-full">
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
                            className="flex-1 px-3 py-2.5 rounded-xl bg-slate-50 border border-slate-200 text-slate-700 hover:text-[#1e2432] transition-all text-center flex items-center justify-center gap-1.5"
                          >
                            <span>📄</span> Gen Paper
                          </Link>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            ))}
          </div>
        )}

        {/* Modal: Create Assessment */}
        {isModalOpen && (
          <div className="fixed inset-0 bg-slate-50 backdrop-blur-sm z-50 flex items-center justify-center p-4">
            <div className="glass-panel max-w-md w-full p-6 rounded-3xl border border-slate-200 shadow-2xl space-y-6">
              <div className="flex items-center justify-between border-b border-slate-200 pb-3">
                <h3 className="text-base font-bold text-[#1e2432]">Create Assessment</h3>
                <button onClick={() => setIsModalOpen(false)} className="text-slate-500 hover:text-[#1e2432] font-bold cursor-pointer">
                  ✕
                </button>
              </div>

              <form onSubmit={handleCreateAssessment} className="space-y-4">
                {/* Multi-Select Course Dropdown */}
                <div className="space-y-1.5 relative">
                  <label className="block text-xs font-semibold text-slate-700">
                    Select Course(s) <span className="text-[#198754] font-bold">({selectedCourseIds.length} selected)</span>
                  </label>

                  {/* Dropdown Trigger Box */}
                  <div
                    onClick={() => {
                      setIsCourseDropdownOpen(!isCourseDropdownOpen);
                      setIsTermDropdownOpen(false);
                    }}
                    className="w-full px-4 py-2.5 rounded-xl bg-slate-50 border border-slate-300 text-xs text-[#1e2432] flex items-center justify-between cursor-pointer hover:border-[#198754]/30 transition-colors shadow-sm"
                  >
                    <div className="flex items-center gap-1.5 overflow-hidden text-ellipsis whitespace-nowrap">
                      {selectedCourseIds.length === 0 ? (
                        <span className="text-slate-500">-- Click to Select Courses --</span>
                      ) : (
                        <div className="flex items-center gap-1 overflow-hidden">
                          {courses
                            .filter((c) => selectedCourseIds.includes(c.id))
                            .slice(0, 2)
                            .map((c) => (
                              <span key={c.id} className="px-2 py-0.5 rounded-md bg-[#198754]/10 text-[#198754] font-bold text-[10px] shrink-0">
                                {c.code}
                              </span>
                            ))}
                          {selectedCourseIds.length > 2 && (
                            <span className="text-[10px] text-slate-500 font-bold">
                              +{selectedCourseIds.length - 2} more
                            </span>
                          )}
                        </div>
                      )}
                    </div>
                    <span className="text-slate-500 text-xs font-bold transition-transform">
                      {isCourseDropdownOpen ? "▲" : "▼"}
                    </span>
                  </div>

                  {/* Dropdown Popover Content */}
                  {isCourseDropdownOpen && (
                    <div className="absolute left-0 right-0 top-full mt-1.5 z-50 glass-panel p-3.5 rounded-2xl border border-slate-300 shadow-2xl space-y-3 bg-white">
                      <div className="flex items-center gap-2">
                        <input
                          type="text"
                          placeholder="Search course code or title..."
                          value={courseSearch}
                          onChange={(e) => setCourseSearch(e.target.value)}
                          className="flex-1 px-3 py-1.5 rounded-xl bg-white border border-slate-200 text-xs text-[#1e2432] placeholder:text-slate-500 focus:outline-none focus:border-emerald-500"
                        />
                        <button
                          type="button"
                          onClick={() => setSelectedCourseIds(courses.map((c) => c.id))}
                          className="px-2.5 py-1.5 rounded-lg bg-[#198754]/10 text-[#198754] border border-[#198754]/30 text-[10px] font-bold hover:bg-emerald-600/30 cursor-pointer"
                        >
                          All
                        </button>
                        <button
                          type="button"
                          onClick={() => setSelectedCourseIds([])}
                          className="px-2.5 py-1.5 rounded-lg bg-slate-100 text-slate-500 text-[10px] font-bold hover:text-[#1e2432] cursor-pointer"
                        >
                          Clear
                        </button>
                      </div>

                      <div className="max-h-52 overflow-y-auto space-y-3 pr-1 scrollbar-thin">
                        {[1, 2, 3, 4, 5, 6, 7, 8].map((sem) => {
                          const semCourses = courses.filter((c) => {
                            const matchSem = c.semester === sem;
                            if (!matchSem) return false;
                            if (!courseSearch.trim()) return true;
                            const query = courseSearch.toLowerCase();
                            return c.code.toLowerCase().includes(query) || c.title.toLowerCase().includes(query);
                          });
                          if (semCourses.length === 0) return null;
                          const allSemSelected = semCourses.every((c) => selectedCourseIds.includes(c.id));
                          return (
                            <div key={sem} className="space-y-1">
                              <div className="flex items-center justify-between border-b border-slate-200 pb-1">
                                <span className="text-[10px] font-bold text-[#198754] uppercase tracking-wider">
                                  Semester {sem}
                                </span>
                                <button
                                  type="button"
                                  onClick={() => {
                                    const semIds = semCourses.map((c) => c.id);
                                    if (allSemSelected) {
                                      setSelectedCourseIds((prev) => prev.filter((id) => !semIds.includes(id)));
                                    } else {
                                      setSelectedCourseIds((prev) => Array.from(new Set([...prev, ...semIds])));
                                    }
                                  }}
                                  className="text-[10px] text-slate-500 hover:text-[#1e2432] font-semibold cursor-pointer"
                                >
                                  {allSemSelected ? "Deselect" : "Select Sem"}
                                </button>
                              </div>
                              <div className="grid grid-cols-1 gap-1 pt-0.5">
                                {semCourses.map((c) => {
                                  const isChecked = selectedCourseIds.includes(c.id);
                                  return (
                                    <label
                                      key={c.id}
                                      className={`flex items-center gap-2 text-xs p-1.5 rounded-lg cursor-pointer transition-colors ${
                                        isChecked ? "bg-[#198754]/10 text-[#1e2432] font-medium" : "text-slate-700 hover:bg-slate-100"
                                      }`}
                                    >
                                      <input
                                        type="checkbox"
                                        checked={isChecked}
                                        onChange={(e) => {
                                          if (e.target.checked) {
                                            setSelectedCourseIds((prev) => [...prev, c.id]);
                                          } else {
                                            setSelectedCourseIds((prev) => prev.filter((id) => id !== c.id));
                                          }
                                        }}
                                        className="rounded bg-slate-50 border-slate-300 text-emerald-500 focus:ring-0 cursor-pointer"
                                      />
                                      <span>
                                        <strong className="text-[#198754]">{c.code}</strong> — {c.title}
                                      </span>
                                    </label>
                                  );
                                })}
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  )}
                </div>

                {/* Multi-Select Academic Term & Semester Dropdown */}
                <div className="space-y-1.5 relative">
                  <label className="block text-xs font-semibold text-slate-700">
                    Academic Term & Semester(s) <span className="text-[#198754] font-bold">({selectedTerms.length} selected)</span>
                  </label>

                  {/* Dropdown Trigger Box */}
                  <div
                    onClick={() => {
                      setIsTermDropdownOpen(!isTermDropdownOpen);
                      setIsCourseDropdownOpen(false);
                    }}
                    className="w-full px-4 py-2.5 rounded-xl bg-slate-50 border border-slate-300 text-xs text-[#1e2432] flex items-center justify-between cursor-pointer hover:border-[#198754]/30 transition-colors shadow-sm font-medium"
                  >
                    <div className="flex items-center gap-1.5 overflow-hidden text-ellipsis whitespace-nowrap">
                      {selectedTerms.length === 0 ? (
                        <span className="text-slate-500">-- Click to Select Terms / Semesters --</span>
                      ) : (
                        <div className="flex items-center gap-1 overflow-hidden">
                          {selectedTerms.slice(0, 2).map((t) => (
                            <span key={t} className="px-2 py-0.5 rounded-md bg-[#423A8E]/10 text-[#423A8E] font-bold text-[10px] shrink-0">
                              {t}
                            </span>
                          ))}
                          {selectedTerms.length > 2 && (
                            <span className="text-[10px] text-slate-500 font-bold">
                              +{selectedTerms.length - 2} more
                            </span>
                          )}
                        </div>
                      )}
                    </div>
                    <span className="text-slate-500 text-xs font-bold transition-transform">
                      {isTermDropdownOpen ? "▲" : "▼"}
                    </span>
                  </div>

                  {/* Dropdown Popover Content */}
                  {isTermDropdownOpen && (
                    <div className="absolute left-0 right-0 top-full mt-1.5 z-50 glass-panel p-3.5 rounded-2xl border border-slate-300 shadow-2xl space-y-3 bg-white">
                      <div className="text-[10px] font-bold text-slate-500 uppercase tracking-wider border-b border-slate-200 pb-1">
                        Select Term Periods & Semesters
                      </div>

                      <div className="space-y-1.5 max-h-44 overflow-y-auto pr-1 scrollbar-thin">
                        {[
                          { val: `${academicYear.split("-")[0] || "2026"}-Odd`, label: `${academicYear.split("-")[0] || "2026"}-Odd (Odd Semesters: 1, 3, 5, 7)` },
                          { val: `${academicYear.split("-")[0] || "2026"}-Even`, label: `${academicYear.split("-")[0] || "2026"}-Even (Even Semesters: 2, 4, 6, 8)` },
                          { val: "Semester 1", label: "Semester 1 (First Year Fall)" },
                          { val: "Semester 2", label: "Semester 2 (First Year Spring)" },
                          { val: "Semester 3", label: "Semester 3 (Second Year Fall)" },
                          { val: "Semester 4", label: "Semester 4 (Second Year Spring)" },
                          { val: "Semester 5", label: "Semester 5 (Third Year Fall)" },
                          { val: "Semester 6", label: "Semester 6 (Third Year Spring)" },
                          { val: "Semester 7", label: "Semester 7 (Final Year Fall)" },
                          { val: "Semester 8", label: "Semester 8 (Final Year Spring)" },
                        ].map((termOpt) => {
                          const isChecked = selectedTerms.includes(termOpt.val);
                          return (
                            <label
                              key={termOpt.val}
                              className={`flex items-center gap-2 text-xs p-1.5 rounded-lg cursor-pointer transition-colors ${
                                isChecked ? "bg-[#423A8E]/10 text-[#1e2432] font-medium" : "text-slate-700 hover:bg-slate-100"
                              }`}
                            >
                              <input
                                type="checkbox"
                                checked={isChecked}
                                onChange={(e) => {
                                  if (e.target.checked) {
                                    setSelectedTerms((prev) => [...prev, termOpt.val]);
                                  } else {
                                    if (selectedTerms.length > 1) {
                                      setSelectedTerms((prev) => prev.filter((t) => t !== termOpt.val));
                                    }
                                  }
                                }}
                                className="rounded bg-slate-50 border-slate-300 text-purple-500 focus:ring-0 cursor-pointer"
                              />
                              <span>{termOpt.label}</span>
                            </label>
                          );
                        })}
                      </div>

                      {/* Custom Term input */}
                      <div className="pt-2 border-t border-slate-200 flex items-center gap-2">
                        <input
                          type="text"
                          placeholder="Custom term (e.g. 2026-Summer)"
                          value={customTerm}
                          onChange={(e) => setCustomTerm(e.target.value)}
                          className="flex-1 px-3 py-1.5 rounded-xl bg-white border border-slate-200 text-xs text-[#1e2432] placeholder:text-slate-500 font-mono"
                        />
                        <button
                          type="button"
                          onClick={() => {
                            if (customTerm.trim() && !selectedTerms.includes(customTerm.trim())) {
                              setSelectedTerms((prev) => [...prev, customTerm.trim()]);
                              setCustomTerm("");
                            }
                          }}
                          className="px-3 py-1.5 rounded-xl bg-[#423A8E] hover:bg-[#352e75] text-xs font-bold text-white shadow-sm shrink-0 cursor-pointer"
                        >
                          + Add
                        </button>
                      </div>
                    </div>
                  )}
                </div>

                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1.5">Component Type</label>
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
                      className="w-full px-4 py-2.5 rounded-xl bg-slate-50 border border-slate-300 text-xs text-[#1e2432] focus:outline-none focus:border-[#423A8E] font-medium"
                    >
                      <option value="written">Written Exam (Question Paper)</option>
                      <option value="lab">🔬 Laboratory / Practical</option>
                      <option value="project">🛠️ Capstone / Design Project</option>
                      <option value="seminar">🎤 Seminar & Presentation</option>
                      <option value="internship">🏢 Internship / Training</option>
                      <option value="viva">🗣️ Viva-Voce</option>
                    </select>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1.5">Assessment Kind</label>
                    <select
                      value={kind}
                      onChange={(e) => setKind(e.target.value)}
                      className="w-full px-4 py-2.5 rounded-xl bg-slate-50 border border-slate-300 text-xs text-[#1e2432] focus:outline-none focus:border-emerald-500 font-medium"
                    >
                      <option value="internal_test">Continuous Assessment (CAT)</option>
                      <option value="assignment">Assignment / Coursework</option>
                      <option value="end_sem">Semester Exam</option>
                    </select>
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1.5">Assessment Name</label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. CAT-1, Midterm, or Lab Practical 1"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    className="w-full px-4 py-2.5 rounded-xl bg-slate-50 border border-slate-300 text-xs text-[#1e2432]"
                  />
                </div>

                <div className="space-y-3 p-3.5 rounded-2xl bg-white border border-slate-200">
                  <label className="flex items-center gap-2 text-xs font-bold text-slate-700 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={useRubric}
                      onChange={(e) => setUseRubric(e.target.checked)}
                      className="rounded bg-slate-50 border-slate-300 text-purple-600 focus:ring-0 cursor-pointer"
                    />
                    <span>Evaluate using Rubric template</span>
                  </label>

                  {useRubric && (
                    <div>
                      <label className="block text-[10px] text-slate-500 font-bold uppercase mb-1">Select Rubric Template</label>
                      <select
                        required={useRubric}
                        value={selectedRubricId}
                        onChange={(e) => setSelectedRubricId(e.target.value === "" ? "" : Number(e.target.value))}
                        className="w-full px-3 py-2 rounded-xl bg-slate-50 border border-slate-200 text-xs text-[#1e2432] focus:outline-none focus:border-[#423A8E]"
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
                    className="px-4 py-2 rounded-xl text-xs font-semibold bg-slate-100 text-slate-700 hover:bg-slate-200 cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={isSubmitting || selectedCourseIds.length === 0 || selectedTerms.length === 0}
                    className="px-5 py-2 rounded-xl text-xs font-semibold bg-[#198754] hover:bg-[#157347] disabled:opacity-50 text-white shadow-md cursor-pointer flex items-center gap-2"
                  >
                    {isSubmitting ? (
                      <span>Creating...</span>
                    ) : (
                      <span>
                        Save {selectedCourseIds.length * selectedTerms.length > 1 ? `(${selectedCourseIds.length * selectedTerms.length}) Assessments` : "Assessment"}
                      </span>
                    )}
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
