"use client";

import { useEffect, useState, Suspense } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { api } from "@/lib/api";

type Course = {
  id: number;
  code: string;
  title: string;
  credits: number;
  part: string;
  semester: number;
  regulation_id: number;
  syllabus?: string | null;
};

type Regulation = {
  id: number;
  code: string;
  year: number;
  program_id: number;
  program_name?: string;
  level?: string;
  degree?: string;
};

type Program = {
  id: number;
  name: string;
  level?: string;
  degree?: string;
  department_id: number;
};

function CoursesCatalogBody() {
  const searchParams = useSearchParams();
  const urlProgParam = searchParams.get("program_id");
  const urlRegParam = searchParams.get("regulation_id");
  const initialProgId = urlProgParam ? Number(urlProgParam) : "";
  const initialRegId = urlRegParam ? Number(urlRegParam) : "";

  const [courses, setCourses] = useState<Course[]>([]);
  const [coCounts, setCoCounts] = useState<Record<number, number>>({});
  const [regulations, setRegulations] = useState<Regulation[]>([]);
  const [programs, setPrograms] = useState<Program[]>([]);
  const [loading, setLoading] = useState(true);
  const [academicYear, setAcademicYear] = useState("2026-2027");

  // Filtering State
  const [levelFilter, setLevelFilter] = useState<"ALL" | "UG" | "PG">("ALL");
  const [filterProgramId, setFilterProgramId] = useState<number | "">(initialProgId);
  const [filterRegId, setFilterRegId] = useState<number | "">(initialRegId);
  const [filterSemester, setFilterSemester] = useState<number | "">("");

  // Modal State (handles both Create and Edit Topics/Details)
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingCourse, setEditingCourse] = useState<Course | null>(null);
  const [selectedRegId, setSelectedRegId] = useState<number | "">(initialRegId);
  const [code, setCode] = useState("");
  const [title, setTitle] = useState("");
  const [credits, setCredits] = useState(4);
  const [part, setPart] = useState("part_iii");
  const [semester, setSemester] = useState(1);
  const [syllabus, setSyllabus] = useState("");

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

  // Sync URL query params (e.g., clicking Courses from /org program or regulation card)
  useEffect(() => {
    const nextProg = urlProgParam ? Number(urlProgParam) : "";
    const nextReg = urlRegParam ? Number(urlRegParam) : "";
    if (nextProg !== "") {
      setFilterProgramId(nextProg);
      setLevelFilter("ALL");
    }
    if (nextReg !== "") {
      setFilterRegId(nextReg);
      setSelectedRegId(nextReg);
      if (nextProg === "") {
        const reg = regulations.find((r) => r.id === nextReg);
        if (reg) setFilterProgramId(reg.program_id);
      }
    }
  }, [urlProgParam, urlRegParam, regulations]);

  // Keep modal Regulation default synced with selected Program / Regulation filters
  useEffect(() => {
    if (filterRegId !== "") {
      setSelectedRegId(filterRegId);
    } else if (filterProgramId !== "") {
      const progRegs = regulations.filter((r) => r.program_id === filterProgramId);
      setSelectedRegId(progRegs.length === 1 ? progRegs[0].id : "");
    }
  }, [filterRegId, filterProgramId, regulations]);

  async function loadData() {
    setLoading(true);
    try {
      const [regList, progList] = await Promise.all([
        api.listRegulations().catch(() => []),
        api.listPrograms().catch(() => []),
      ]);
      setRegulations(regList);
      setPrograms(progList);

      if (regList.length > 0) {
        const cLists = await Promise.all(
          regList.map((r: Regulation) => api.listCourses(r.id).catch(() => []))
        );
        const allCourses = cLists.flat();
        setCourses(allCourses);

        // Fetch CO counts for each course in the background
        Promise.all(allCourses.map((c) => api.listCos(c.id).catch(() => []))).then((coLists) => {
          const counts: Record<number, number> = {};
          allCourses.forEach((c, idx) => {
            counts[c.id] = coLists[idx]?.length || 0;
          });
          setCoCounts(counts);
        });
      } else {
        setCourses([]);
      }
    } finally {
      setLoading(false);
    }
  }

  function openCreateModal() {
    setEditingCourse(null);
    setCode("");
    setTitle("");
    setCredits(4);
    setPart("part_iii");
    setSemester(filterSemester !== "" ? Number(filterSemester) : 1);
    setSyllabus("");
    setIsModalOpen(true);
  }

  function openEditCourseModal(course: Course) {
    setEditingCourse(course);
    setSelectedRegId(course.regulation_id);
    setCode(course.code);
    setTitle(course.title);
    setCredits(course.credits);
    setPart(course.part);
    setSemester(course.semester);
    setSyllabus(course.syllabus || "");
    setIsModalOpen(true);
  }

  async function handleSaveCourse(e: React.FormEvent) {
    e.preventDefault();
    if (editingCourse) {
      try {
        const updated = await api.updateCourse(editingCourse.id, {
          title,
          credits: Number(credits),
          part,
          semester: Number(semester),
          syllabus,
        });
        setCourses((prev) => prev.map((c) => (c.id === editingCourse.id ? updated : c)));
        setEditingCourse(null);
        setIsModalOpen(false);
      } catch (err: unknown) {
        alert(err instanceof Error ? err.message : "Failed to update course");
      }
      return;
    }

    if (!selectedRegId || !code || !title) return;
    try {
      const newCourse = await api.createCourse(Number(selectedRegId), {
        code: code.toUpperCase(),
        title,
        credits: Number(credits),
        part,
        semester: Number(semester),
        syllabus: syllabus || undefined,
      });
      setCourses((prev) => [...prev, newCourse]);
      setCoCounts((prev) => ({ ...prev, [newCourse.id]: 0 }));
      setCode("");
      setTitle("");
      setSyllabus("");
      setIsModalOpen(false);
    } catch (err: unknown) {
      alert(err instanceof Error ? err.message : "Failed to create course");
    }
  }

  function handleProgramFilterChange(progId: number | "") {
    setFilterProgramId(progId);
    if (progId !== "") {
      const matchingRegs = regulations.filter((r) => r.program_id === progId);
      const isCurrentRegValid = matchingRegs.some((r) => r.id === filterRegId);
      if (!isCurrentRegValid) {
        setFilterRegId("");
      }
    }
  }

  // Get active semesters dynamically
  const activeSemesters = Array.from(new Set(courses.map((c) => c.semester))).sort((a, b) => a - b);

  // Filter regulations shown in dropdown based on program selection
  const visibleRegulations = regulations.filter((r) => {
    const matchesProg = filterProgramId === "" || r.program_id === filterProgramId;
    const matchesLevel = levelFilter === "ALL" || (r.level || "UG").toUpperCase() === levelFilter;
    return matchesProg && matchesLevel;
  });

  // Filter courses by selected level, program, regulation, and semester
  const displayedCourses = courses.filter((c) => {
    const reg = regulations.find((r) => r.id === c.regulation_id);
    const prog = programs.find((p) => p.id === reg?.program_id);
    const courseLevel = (reg?.level || prog?.level || "UG").toUpperCase();

    const matchesLevel = levelFilter === "ALL" || courseLevel === levelFilter;
    const matchesProg = filterProgramId === "" || (reg && reg.program_id === filterProgramId);
    const matchesReg = filterRegId === "" || c.regulation_id === filterRegId;
    const matchesSem = filterSemester === "" || c.semester === filterSemester;
    return matchesLevel && matchesProg && matchesReg && matchesSem;
  });

  return (
    <div className="min-h-screen bg-[#f4f6fa] text-slate-800 p-6 md:p-10 relative overflow-hidden space-y-8">
      {/* Ambient Glow */}
      <div className="glow-effect top-10 left-1/4 !bg-[radial-gradient(circle,rgba(59,130,246,0.18)_0%,rgba(0,0,0,0)_70%)]"></div>

      <div className="max-w-7xl mx-auto space-y-8 relative z-10">
        {/* Top Header */}
        <header className="flex flex-col md:flex-row md:items-center justify-between gap-4 glass-panel p-6 rounded-3xl border border-slate-200 shadow-2xl">
          <div className="flex items-center gap-4">
            <div className="h-12 w-12 rounded-2xl bg-gradient-to-tr from-purple-600 via-indigo-600 to-blue-600 flex items-center justify-center font-bold text-2xl text-white shadow-lg shadow-purple-600/30">
              📚
            </div>
            <div>
              <div className="flex items-center gap-2.5">
                <h1 className="text-2xl font-extrabold text-[#1e2432] tracking-tight">Course Catalog & CO-PO Matrices</h1>
                <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider bg-[#423A8E]/10 border border-[#423A8E]/30 text-[#423A8E]">
                  📅 Academic Year {academicYear}
                </span>
              </div>
              <p className="text-xs text-slate-500 mt-0.5">
                Manage Course Outcomes (COs), Bloom Taxonomy Levels, and Articulation Matrices
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-4">
            {/* Program Filter Dropdown */}
            <div className="flex items-center gap-2">
              <label className="text-xs font-semibold text-slate-500">Program:</label>
              <select
                value={filterProgramId}
                onChange={(e) => handleProgramFilterChange(e.target.value === "" ? "" : Number(e.target.value))}
                className="px-3 py-1.5 rounded-xl bg-slate-50 border border-slate-200 text-xs font-bold text-slate-800 focus:outline-none focus:border-[#423A8E]"
              >
                <option value="">All Programs</option>
                {programs.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </select>
            </div>

            {/* Regulation Filter Dropdown */}
            <div className="flex items-center gap-2">
              <label className="text-xs font-semibold text-slate-500">Regulation:</label>
              <select
                value={filterRegId}
                onChange={(e) => setFilterRegId(e.target.value === "" ? "" : Number(e.target.value))}
                className="px-3 py-1.5 rounded-xl bg-slate-50 border border-slate-200 text-xs font-bold text-slate-800 focus:outline-none focus:border-[#423A8E]"
              >
                <option value="">All Regulations</option>
                {visibleRegulations.map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.code} ({r.year})
                  </option>
                ))}
              </select>
            </div>

            {/* Semester Filter Dropdown */}
            <div className="flex items-center gap-2">
              <label className="text-xs font-semibold text-slate-500">Semester:</label>
              <select
                value={filterSemester}
                onChange={(e) => setFilterSemester(e.target.value === "" ? "" : Number(e.target.value))}
                className="px-3 py-1.5 rounded-xl bg-slate-50 border border-slate-200 text-xs font-bold text-slate-800 focus:outline-none focus:border-[#423A8E]"
              >
                <option value="">All Semesters</option>
                {activeSemesters.map((sem) => (
                  <option key={sem} value={sem}>
                    Semester {sem}
                  </option>
                ))}
              </select>
            </div>

            <button
              onClick={openCreateModal}
              className="px-4 py-2.5 rounded-xl text-xs font-bold bg-[#423A8E] hover:bg-[#352e75] text-white shadow-md shadow-purple-600/30 transition-all shrink-0 flex items-center gap-1.5"
            >
              + Create New Course
            </button>
          </div>
        </header>

        {filterProgramId !== "" && (
          <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-3 rounded-2xl bg-[#423A8E]/10 border border-[#423A8E]/25 text-xs">
            <div className="flex items-center gap-2 font-bold text-[#423A8E]">
              <span>🎯</span>
              <span>
                Showing courses only for{" "}
                {programs.find((p) => p.id === filterProgramId)?.name || `Program #${filterProgramId}`}
                {filterRegId !== "" &&
                  ` • ${regulations.find((r) => r.id === filterRegId)?.code || ""}`}
              </span>
            </div>
            <button
              type="button"
              onClick={() => {
                setFilterProgramId("");
                setFilterRegId("");
                setFilterSemester("");
              }}
              className="px-3 py-1 rounded-lg bg-white border border-slate-300 text-slate-700 hover:text-[#1e2432] font-bold"
            >
              Show All Programs
            </button>
          </div>
        )}

        {/* Academic Level Navigation Tabs */}
        <div className="flex items-center gap-2 border-b border-slate-200">
          <button
            onClick={() => { setLevelFilter("ALL"); setFilterRegId(""); }}
            className={`px-5 py-2.5 text-xs font-bold rounded-t-xl transition-all border-b-2 flex items-center gap-2 ${
              levelFilter === "ALL"
                ? "border-[#423A8E] text-[#423A8E] bg-[#423A8E]/10"
                : "border-transparent text-slate-500 hover:text-slate-800"
            }`}
          >
            <span>📚</span> All Courses ({courses.length})
          </button>

          <button
            onClick={() => { setLevelFilter("UG"); setFilterRegId(""); }}
            className={`px-5 py-2.5 text-xs font-bold rounded-t-xl transition-all border-b-2 flex items-center gap-2 ${
              levelFilter === "UG"
                ? "border-blue-500 text-[#0D6EFD] bg-[#0D6EFD]/10"
                : "border-transparent text-slate-500 hover:text-slate-800"
            }`}
          >
            <span>🎓</span> Undergraduate (UG)
            <span className="px-2 py-0.5 rounded-full text-[10px] bg-slate-100 text-slate-700 font-mono">
              {courses.filter(c => {
                const reg = regulations.find(r => r.id === c.regulation_id);
                return (reg?.level || "UG").toUpperCase() === "UG";
              }).length}
            </span>
          </button>

          <button
            onClick={() => { setLevelFilter("PG"); setFilterRegId(""); }}
            className={`px-5 py-2.5 text-xs font-bold rounded-t-xl transition-all border-b-2 flex items-center gap-2 ${
              levelFilter === "PG"
                ? "border-[#423A8E] text-[#423A8E] bg-[#423A8E]/10"
                : "border-transparent text-slate-500 hover:text-slate-800"
            }`}
          >
            <span>🔬</span> Postgraduate (PG)
            <span className="px-2 py-0.5 rounded-full text-[10px] bg-slate-100 text-slate-700 font-mono">
              {courses.filter(c => {
                const reg = regulations.find(r => r.id === c.regulation_id);
                return (reg?.level || "").toUpperCase() === "PG";
              }).length}
            </span>
          </button>
        </div>

        {/* Courses Grid */}
        {loading ? (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {[1, 2, 3].map((i) => (
              <div key={i} className="h-44 glass-card rounded-3xl animate-pulse"></div>
            ))}
          </div>
        ) : displayedCourses.length === 0 ? (
          <div className="glass-panel p-8 rounded-3xl border border-slate-200 text-center space-y-4 max-w-lg mx-auto">
            <div className="w-16 h-16 rounded-2xl bg-[#423A8E]/10 border border-[#423A8E]/30 flex items-center justify-center text-3xl mx-auto">
              📚
            </div>
            <h3 className="text-lg font-bold text-[#1e2432]">No Courses Found</h3>
            <p className="text-xs text-slate-500">
              No courses match the selected criteria. Create a course or select a different regulation.
            </p>
            <button
              onClick={openCreateModal}
              className="px-5 py-2.5 rounded-xl text-xs font-bold bg-[#423A8E] text-white shadow-md"
            >
              + Create New Course
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {displayedCourses.map((c) => {
              const yrOfStudy = Math.ceil(c.semester / 2);
              const suffixes = ["", "st", "nd", "rd", "th", "th", "th", "th", "th"];
              const reg = regulations.find((r) => r.id === c.regulation_id);
              const prog = programs.find((p) => p.id === reg?.program_id);
              const isPG = (reg?.level || prog?.level || "").toUpperCase() === "PG";
              const count = coCounts[c.id] ?? 0;

              return (
                <div key={c.id} className="glass-card p-6 rounded-3xl space-y-4 flex flex-col justify-between group">
                  <div>
                    <div className="flex items-center justify-between gap-2 mb-2">
                      <div className="flex items-center gap-2">
                        <span className="text-xs font-mono font-extrabold text-[#423A8E] px-2.5 py-1 rounded-lg bg-[#423A8E]/10 border border-[#423A8E]/30">
                          {c.code}
                        </span>
                        <span
                          className={`px-2 py-0.5 rounded-md text-[9px] font-black uppercase tracking-wider ${
                            isPG
                              ? "bg-[#423A8E]/10 text-[#423A8E] border border-[#423A8E]/30"
                              : "bg-[#0D6EFD]/10 text-[#0D6EFD] border border-[#0D6EFD]/30"
                          }`}
                        >
                          {isPG ? "PG" : "UG"}
                        </span>
                      </div>
                      <span className="text-[10px] font-bold text-slate-500 uppercase">
                        {yrOfStudy}{suffixes[yrOfStudy] || "th"} Year (Sem {c.semester}) • {c.credits} Cr
                      </span>
                    </div>

                    <h3 className="text-lg font-bold text-[#1e2432] group-hover:text-[#423A8E] transition-colors">
                      {c.title}
                    </h3>

                    <div className="flex items-center justify-between text-xs text-slate-500 mt-2">
                      <span className="text-[11px] text-slate-500 truncate max-w-[180px]">
                        {reg?.code || "Regulation"} • {prog?.name || "Program"}
                      </span>
                      <span
                        className={`text-[10px] font-mono font-bold px-2 py-0.5 rounded-full ${
                          count > 0
                            ? "bg-[#198754]/10 text-[#198754] border border-[#198754]/30"
                            : "bg-amber-500/10 text-amber-700 border border-amber-500/30"
                        }`}
                      >
                        {count > 0 ? `${count} COs defined` : "0 COs"}
                      </span>
                    </div>

                    {c.syllabus && (
                      <p
                        className="mt-2.5 text-[11px] text-slate-600 bg-slate-50 border border-slate-200 rounded-xl px-2.5 py-1.5 line-clamp-2"
                        title={c.syllabus}
                      >
                        <span className="font-bold text-slate-700">Topics: </span>
                        {c.syllabus}
                      </p>
                    )}
                  </div>

                  <div className="pt-3 border-t border-slate-200 flex flex-wrap items-center justify-between gap-2 text-xs font-bold">
                    <Link
                      href={`/courses/${c.id}/matrix`}
                      className="px-2.5 py-1.5 rounded-xl bg-[#423A8E]/10 text-[#423A8E] border border-[#423A8E]/30 hover:bg-[#423A8E]/20 transition-all flex items-center gap-1"
                    >
                      <span>🎯</span> CO Matrix
                    </Link>

                    <Link
                      href={`/courses/${c.id}/attainment`}
                      className="px-2.5 py-1.5 rounded-xl bg-slate-50 text-slate-700 hover:text-[#1e2432] border border-slate-200 transition-all flex items-center gap-1"
                    >
                      <span>📊</span> Attainment
                    </Link>

                    <Link
                      href={`/courses/${c.id}/course-file`}
                      className="px-2.5 py-1.5 rounded-xl bg-[#423A8E]/10 text-[#423A8E] border border-[#423A8E]/30 hover:bg-[#423A8E]/20 transition-all flex items-center gap-1"
                    >
                      <span>📦</span> Course File
                    </Link>

                    <button
                      type="button"
                      onClick={() => openEditCourseModal(c)}
                      className="px-2.5 py-1.5 rounded-xl bg-slate-100 text-slate-700 hover:bg-slate-200 border border-slate-200 transition-all flex items-center gap-1"
                      title="Edit semester or unit-wise syllabus topics"
                    >
                      <span>✏️</span> Topics
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {/* Modal: Create or Edit Course & Syllabus Topics */}
        {isModalOpen && (
          <div className="fixed inset-0 bg-slate-900/40 backdrop-blur-sm z-50 flex items-center justify-center p-4">
            <div className="glass-panel max-w-md w-full p-6 rounded-3xl border border-slate-200 shadow-2xl space-y-5 max-h-[92vh] overflow-y-auto bg-white">
              <div className="flex items-center justify-between border-b border-slate-200 pb-3">
                <h3 className="text-base font-bold text-[#1e2432]">
                  {editingCourse ? `Edit Course • ${editingCourse.code}` : "Create New Course"}
                </h3>
                <button
                  type="button"
                  onClick={() => {
                    setEditingCourse(null);
                    setIsModalOpen(false);
                  }}
                  className="text-slate-500 hover:text-[#1e2432] font-bold"
                >
                  ✕
                </button>
              </div>

              <form onSubmit={handleSaveCourse} className="space-y-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1.5">Regulation</label>
                  <select
                    required
                    disabled={editingCourse !== null}
                    value={selectedRegId}
                    onChange={(e) => setSelectedRegId(Number(e.target.value))}
                    className="w-full px-4 py-2.5 rounded-xl bg-slate-50 border border-slate-300 text-xs text-[#1e2432] focus:outline-none focus:border-[#423A8E] disabled:opacity-60"
                  >
                    <option value="">-- Choose Regulation --</option>
                    {(filterProgramId !== "" ? visibleRegulations : regulations).map((r) => {
                      const prog = programs.find((p) => p.id === r.program_id);
                      const lvl = (r.level || prog?.level || "UG").toUpperCase();
                      return (
                        <option key={r.id} value={r.id}>
                          [{lvl}] {r.code} - {r.program_name || prog?.name || "Program"} ({r.year})
                        </option>
                      );
                    })}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1.5">Course Code</label>
                  <input
                    type="text"
                    required
                    disabled={editingCourse !== null}
                    placeholder="e.g. CS101"
                    value={code}
                    onChange={(e) => setCode(e.target.value)}
                    className="w-full px-4 py-2.5 rounded-xl bg-slate-50 border border-slate-300 text-xs text-[#1e2432] uppercase font-mono disabled:opacity-60"
                  />
                  <p className="text-[10px] text-slate-500 mt-1">
                    You can reuse the same code across different Semesters (e.g., Sem 1 &amp; Sem 3) with separate syllabus topics.
                  </p>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1.5">Course Title</label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. Programming in Python"
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    className="w-full px-4 py-2.5 rounded-xl bg-slate-50 border border-slate-300 text-xs text-[#1e2432]"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1.5">Course Part / Category</label>
                  <select
                    value={part}
                    onChange={(e) => setPart(e.target.value)}
                    className="w-full px-4 py-2.5 rounded-xl bg-slate-50 border border-slate-300 text-xs text-[#1e2432] focus:outline-none focus:border-[#423A8E]"
                  >
                    <option value="part_i">Part I - Foundation / Language</option>
                    <option value="part_ii">Part II - English / Communication</option>
                    <option value="part_iii">Part III - Core Subjects / Electives</option>
                    <option value="part_iv">Part IV - Skill-based / Value Education</option>
                    <option value="part_v">Part V - Extension Activities (NCC / NSS / Sports)</option>
                  </select>
                </div>

                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1.5">Credits</label>
                    <input
                      type="number"
                      required
                      min={1}
                      max={12}
                      value={credits}
                      onChange={(e) => setCredits(Number(e.target.value))}
                      className="w-full px-4 py-2.5 rounded-xl bg-slate-50 border border-slate-300 text-xs text-[#1e2432] font-mono"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1.5">Semester</label>
                    <input
                      type="number"
                      required
                      min={1}
                      max={12}
                      value={semester}
                      onChange={(e) => setSemester(Number(e.target.value))}
                      className="w-full px-4 py-2.5 rounded-xl bg-slate-50 border border-slate-300 text-xs text-[#1e2432] font-mono"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                    Syllabus / Unit Topics (Optional)
                  </label>
                  <textarea
                    rows={3}
                    placeholder="e.g. Unit I: Matrices & Determinants; Unit II: Differential Equations..."
                    value={syllabus}
                    onChange={(e) => setSyllabus(e.target.value)}
                    className="w-full px-4 py-2.5 rounded-xl bg-slate-50 border border-slate-300 text-xs text-[#1e2432]"
                  />
                </div>

                <div className="flex justify-end gap-3 pt-2">
                  <button
                    type="button"
                    onClick={() => {
                      setEditingCourse(null);
                      setIsModalOpen(false);
                    }}
                    className="px-4 py-2 rounded-xl text-xs font-semibold bg-slate-100 text-slate-700 hover:bg-slate-200"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    className="px-5 py-2 rounded-xl text-xs font-semibold bg-[#423A8E] text-white hover:bg-[#352e75] shadow-md"
                  >
                    {editingCourse ? "Update Course" : "Save Course"}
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

export default function CoursesCatalogPage() {
  return (
    <Suspense fallback={<div className="min-h-screen bg-[#f4f6fa] flex items-center justify-center text-[#1e2432]">Loading Course Catalog...</div>}>
      <CoursesCatalogBody />
    </Suspense>
  );
}
