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
};

type Regulation = {
  id: number;
  code: string;
  year: number;
  program_id: number;
};

type Program = {
  id: number;
  name: string;
  department_id: number;
};

function CoursesCatalogBody() {
  const searchParams = useSearchParams();
  const initialRegId = searchParams.get("regulation_id") ? Number(searchParams.get("regulation_id")) : "";

  const [courses, setCourses] = useState<Course[]>([]);
  const [regulations, setRegulations] = useState<Regulation[]>([]);
  const [programs, setPrograms] = useState<Program[]>([]);
  const [loading, setLoading] = useState(true);
  const [academicYear, setAcademicYear] = useState("2026-2027");

  // Filtering State
  const [filterProgramId, setFilterProgramId] = useState<number | "">("");
  const [filterRegId, setFilterRegId] = useState<number | "">(initialRegId);
  const [filterSemester, setFilterSemester] = useState<number | "">("");

  // Modal State
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [selectedRegId, setSelectedRegId] = useState<number | "">(initialRegId);
  const [code, setCode] = useState("");
  const [title, setTitle] = useState("");
  const [credits, setCredits] = useState(4);
  const [part, setPart] = useState("part_iii");
  const [semester, setSemester] = useState(1);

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

  // Update selectedRegId in modal if filter changes
  useEffect(() => {
    if (filterRegId !== "") {
      setSelectedRegId(filterRegId);
    }
  }, [filterRegId]);

  async function loadData() {
    setLoading(true);
    try {
      const regList = await api.listRegulations().catch(() => []);
      const progList = await api.listPrograms().catch(() => []);
      setRegulations(regList);
      setPrograms(progList);

      if (regList.length > 0) {
        const cLists = await Promise.all(
          regList.map((r: Regulation) => api.listCourses(r.id).catch(() => []))
        );
        setCourses(cLists.flat());
      } else {
        setCourses([]);
      }
    } finally {
      setLoading(false);
    }
  }

  async function handleCreateCourse(e: React.FormEvent) {
    e.preventDefault();
    if (!selectedRegId || !code || !title) return;
    try {
      const newCourse = await api.createCourse(Number(selectedRegId), {
        code: code.toUpperCase(),
        title,
        credits: Number(credits),
        part,
        semester: Number(semester),
      });
      setCourses((prev) => [...prev, newCourse]);
      setCode("");
      setTitle("");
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
  const visibleRegulations = regulations.filter((r) => filterProgramId === "" || r.program_id === filterProgramId);

  // Filter courses by selected program, regulation, and semester
  const displayedCourses = courses.filter((c) => {
    const reg = regulations.find((r) => r.id === c.regulation_id);
    const matchesProg = filterProgramId === "" || (reg && reg.program_id === filterProgramId);
    const matchesReg = filterRegId === "" || c.regulation_id === filterRegId;
    const matchesSem = filterSemester === "" || c.semester === filterSemester;
    return matchesProg && matchesReg && matchesSem;
  });

  return (
    <div className="min-h-screen bg-[#090d16] text-slate-100 p-6 md:p-10 relative overflow-hidden space-y-8">
      {/* Ambient Glow */}
      <div className="glow-effect top-10 left-1/4 !bg-[radial-gradient(circle,rgba(59,130,246,0.18)_0%,rgba(0,0,0,0)_70%)]"></div>

      <div className="max-w-7xl mx-auto space-y-8 relative z-10">
        {/* Top Header */}
        <header className="flex flex-col md:flex-row md:items-center justify-between gap-4 glass-panel p-6 rounded-3xl border border-slate-800 shadow-2xl">
          <div className="flex items-center gap-4">
            <div className="h-12 w-12 rounded-2xl bg-gradient-to-tr from-purple-600 via-indigo-600 to-blue-600 flex items-center justify-center font-bold text-2xl text-white shadow-lg shadow-purple-600/30">
              📚
            </div>
            <div>
              <div className="flex items-center gap-2.5">
                <h1 className="text-2xl font-extrabold text-white tracking-tight">Course Catalog & CO-PO Matrices</h1>
                <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider bg-purple-500/15 border border-purple-500/30 text-purple-300">
                  📅 Academic Year {academicYear}
                </span>
              </div>
              <p className="text-xs text-slate-400 mt-0.5">
                Manage Course Outcomes (COs), Bloom Taxonomy Levels, and Articulation Matrices
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-4">
            {/* Program Filter Dropdown */}
            <div className="flex items-center gap-2">
              <label className="text-xs font-semibold text-slate-400">Program:</label>
              <select
                value={filterProgramId}
                onChange={(e) => handleProgramFilterChange(e.target.value === "" ? "" : Number(e.target.value))}
                className="px-3 py-1.5 rounded-xl bg-slate-900 border border-slate-800 text-xs font-bold text-slate-200 focus:outline-none focus:border-purple-500"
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
              <label className="text-xs font-semibold text-slate-400">Regulation:</label>
              <select
                value={filterRegId}
                onChange={(e) => setFilterRegId(e.target.value === "" ? "" : Number(e.target.value))}
                className="px-3 py-1.5 rounded-xl bg-slate-900 border border-slate-800 text-xs font-bold text-slate-200 focus:outline-none focus:border-purple-500"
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
              <label className="text-xs font-semibold text-slate-400">Semester:</label>
              <select
                value={filterSemester}
                onChange={(e) => setFilterSemester(e.target.value === "" ? "" : Number(e.target.value))}
                className="px-3 py-1.5 rounded-xl bg-slate-900 border border-slate-800 text-xs font-bold text-slate-200 focus:outline-none focus:border-purple-500"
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
              onClick={() => setIsModalOpen(true)}
              className="px-4 py-2.5 rounded-xl text-xs font-bold bg-purple-600 hover:bg-purple-500 text-white shadow-md shadow-purple-600/30 transition-all shrink-0 flex items-center gap-1.5"
            >
              + Create New Course
            </button>
          </div>
        </header>

        {/* Courses Grid */}
        {loading ? (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {[1, 2, 3].map((i) => (
              <div key={i} className="h-44 glass-card rounded-3xl animate-pulse"></div>
            ))}
          </div>
        ) : displayedCourses.length === 0 ? (
          <div className="glass-panel p-8 rounded-3xl border border-slate-800 text-center space-y-4 max-w-lg mx-auto">
            <div className="w-16 h-16 rounded-2xl bg-purple-500/10 border border-purple-500/30 flex items-center justify-center text-3xl mx-auto">
              📚
            </div>
            <h3 className="text-lg font-bold text-white">No Courses Found</h3>
            <p className="text-xs text-slate-400">
              No courses match the selected criteria. Create a course or select a different regulation.
            </p>
            <button
              onClick={() => setIsModalOpen(true)}
              className="px-5 py-2.5 rounded-xl text-xs font-bold bg-purple-600 text-white shadow-md"
            >
              + Create New Course
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {displayedCourses.map((c) => {
              const yrOfStudy = Math.ceil(c.semester / 2);
              const suffixes = ["", "st", "nd", "rd", "th", "th", "th", "th", "th"];
              return (
                <div key={c.id} className="glass-card p-6 rounded-3xl space-y-4 flex flex-col justify-between group">
                  <div>
                    <div className="flex items-center justify-between gap-2 mb-2">
                      <span className="text-xs font-mono font-extrabold text-purple-400 px-2.5 py-1 rounded-lg bg-purple-500/10 border border-purple-500/20">
                        {c.code}
                      </span>
                      <span className="text-[10px] font-bold text-slate-400 uppercase">
                        {yrOfStudy}{suffixes[yrOfStudy] || "th"} Year (Sem {c.semester}) • {c.credits} Credits
                      </span>
                    </div>
                    <h3 className="text-lg font-bold text-white group-hover:text-purple-300 transition-colors">
                      {c.title}
                    </h3>
                  </div>

                  <div className="pt-3 border-t border-slate-800/80 flex flex-wrap items-center justify-between gap-2 text-xs font-bold">
                    <Link
                      href={`/courses/${c.id}/matrix`}
                      className="px-2.5 py-1.5 rounded-xl bg-purple-600/20 text-purple-300 border border-purple-500/30 hover:bg-purple-600/30 transition-all flex items-center gap-1"
                    >
                      <span>🎯</span> Mapping
                    </Link>

                    <Link
                      href={`/courses/${c.id}/attainment`}
                      className="px-2.5 py-1.5 rounded-xl bg-slate-900 text-slate-300 hover:text-white border border-slate-800 transition-all flex items-center gap-1"
                    >
                      <span>📊</span> Attainment
                    </Link>

                    <Link
                      href={`/courses/${c.id}/course-file`}
                      className="px-2.5 py-1.5 rounded-xl bg-indigo-600/20 text-indigo-300 border border-indigo-500/30 hover:bg-indigo-600/30 transition-all flex items-center gap-1"
                    >
                      <span>📦</span> Course File
                    </Link>
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {/* Modal: Create Course */}
        {isModalOpen && (
          <div className="fixed inset-0 bg-black/70 backdrop-blur-sm z-50 flex items-center justify-center p-4">
            <div className="glass-panel max-w-md w-full p-6 rounded-3xl border border-slate-800 shadow-2xl space-y-6">
              <div className="flex items-center justify-between border-b border-slate-800 pb-3">
                <h3 className="text-base font-bold text-white">Create New Course</h3>
                <button onClick={() => setIsModalOpen(false)} className="text-slate-400 hover:text-white font-bold">
                  ✕
                </button>
              </div>

              <form onSubmit={handleCreateCourse} className="space-y-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-300 mb-1.5">Regulation</label>
                  <select
                    required
                    value={selectedRegId}
                    onChange={(e) => setSelectedRegId(Number(e.target.value))}
                    className="w-full px-4 py-2.5 rounded-xl bg-slate-900 border border-slate-700 text-xs text-white focus:outline-none focus:border-purple-500"
                  >
                    <option value="">-- Choose Regulation --</option>
                    {regulations.map((r) => (
                      <option key={r.id} value={r.id}>
                        {r.code} ({r.year})
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-300 mb-1.5">Course Code</label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. CS101"
                    value={code}
                    onChange={(e) => setCode(e.target.value)}
                    className="w-full px-4 py-2.5 rounded-xl bg-slate-900 border border-slate-700 text-xs text-white uppercase font-mono"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-300 mb-1.5">Course Title</label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. Programming in Python"
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    className="w-full px-4 py-2.5 rounded-xl bg-slate-900 border border-slate-700 text-xs text-white"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-300 mb-1.5">Course Part / Category</label>
                  <select
                    value={part}
                    onChange={(e) => setPart(e.target.value)}
                    className="w-full px-4 py-2.5 rounded-xl bg-slate-900 border border-slate-700 text-xs text-white focus:outline-none focus:border-purple-500"
                  >
                    <option value="part_i">Part I - Foundation / Language</option>
                    <option value="part_ii">Part II - English / Communication</option>
                    <option value="part_iii">Part III - Core Subjects / Electives</option>
                    <option value="part_iv">Part IV - Skill-based / Value Education</option>
                    <option value="part_v">Part V - Extension / Co-curricular</option>
                  </select>
                </div>

                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-semibold text-slate-300 mb-1.5">Credits</label>
                    <input
                      type="number"
                      required
                      min={1}
                      max={12}
                      value={credits}
                      onChange={(e) => setCredits(Number(e.target.value))}
                      className="w-full px-4 py-2.5 rounded-xl bg-slate-900 border border-slate-700 text-xs text-white font-mono"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-300 mb-1.5">Semester</label>
                    <input
                      type="number"
                      required
                      min={1}
                      max={8}
                      value={semester}
                      onChange={(e) => setSemester(Number(e.target.value))}
                      className="w-full px-4 py-2.5 rounded-xl bg-slate-900 border border-slate-700 text-xs text-white font-mono"
                    />
                  </div>
                </div>

                <div className="flex justify-end gap-3 pt-2">
                  <button
                    type="button"
                    onClick={() => setIsModalOpen(false)}
                    className="px-4 py-2 rounded-xl text-xs font-semibold bg-slate-800 text-slate-300 hover:bg-slate-700"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    className="px-5 py-2 rounded-xl text-xs font-semibold bg-purple-600 text-white hover:bg-purple-500 shadow-md"
                  >
                    Save Course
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
    <Suspense fallback={<div className="min-h-screen bg-[#090d16] flex items-center justify-center text-white">Loading Course Catalog...</div>}>
      <CoursesCatalogBody />
    </Suspense>
  );
}
