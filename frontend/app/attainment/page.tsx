"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { api } from "@/lib/api";
import { type COAttainment } from "@/components/AttainmentTable";

type Course = {
  id: number;
  code: string;
  title: string;
  semester: number;
  credits: number;
  regulation_id: number;
};

export default function AttainmentOverviewPage() {
  const [courses, setCourses] = useState<Course[]>([]);
  const [regulations, setRegulations] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [academicYear, setAcademicYear] = useState("2026-2027");
  const [attainmentMap, setAttainmentMap] = useState<Record<number, COAttainment[]>>({});
  const [configMap, setConfigMap] = useState<Record<number, { target_level: number }>>({});
  const [showGuide, setShowGuide] = useState(false);

  async function loadData() {
    setLoading(true);
    try {
      const regList = await api.listRegulations().catch(() => []);
      setRegulations(regList);
      const configs = await Promise.all(
        regList.map((r: { id: number }) => api.getAttainmentConfig(r.id).catch(() => null))
      );
      const confMap: Record<number, { target_level: number }> = {};
      regList.forEach((r: { id: number }, idx: number) => {
        if (configs[idx]) {
          confMap[r.id] = { target_level: configs[idx].target_level };
        }
      });
      setConfigMap(confMap);

      if (regList.length > 0) {
        const cLists = await Promise.all(
          regList.map((r: { id: number }) => api.listCourses(r.id).catch(() => []))
        );
        const allCourses = cLists.flat();
        setCourses(allCourses);

        const attList = await Promise.all(
          allCourses.map((c: Course) => api.getCourseAttainment(c.id).catch(() => []))
        );
        const attMap: Record<number, COAttainment[]> = {};
        allCourses.forEach((c: Course, idx: number) => {
          attMap[c.id] = attList[idx];
        });
        setAttainmentMap(attMap);
      }
    } finally {
      setLoading(false);
    }
  }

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

  return (
    <div className="min-h-screen bg-[#090d16] text-slate-100 p-6 md:p-10 relative overflow-hidden space-y-8">
      {/* Ambient Lighting */}
      <div className="glow-effect top-10 left-1/3 !bg-[radial-gradient(circle,rgba(16,185,129,0.18)_0%,rgba(0,0,0,0)_70%)]"></div>

      <div className="max-w-7xl mx-auto space-y-8 relative z-10">
        {/* Top Header */}
        <header className="flex flex-col md:flex-row md:items-center justify-between gap-4 glass-panel p-6 rounded-3xl border border-slate-800 shadow-2xl">
          <div className="flex items-center gap-4">
            <div className="h-12 w-12 rounded-2xl bg-gradient-to-tr from-emerald-600 via-teal-600 to-indigo-600 flex items-center justify-center font-bold text-2xl text-white shadow-lg shadow-emerald-600/30">
              🎯
            </div>
            <div>
              <div className="flex items-center gap-2.5">
                <h1 className="text-2xl font-extrabold text-white tracking-tight">CO-PO Attainment Analysis</h1>
                <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider bg-emerald-500/15 border border-emerald-500/30 text-emerald-300">
                  📅 Academic Year {academicYear}
                </span>
              </div>
              <p className="text-xs text-slate-400 mt-0.5">
                Direct Outcome Attainment Calculation, NAAC/NBA Compliance Thresholds, and CO-PO Correlation Heatmaps
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <Link
              href="/surveys"
              className="px-4 py-2.5 rounded-2xl bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-500 hover:to-indigo-500 text-white text-xs font-bold shadow-lg shadow-blue-500/20 flex items-center gap-2"
            >
              <span>📋</span> Surveys Dashboard
            </Link>

            {regulations.length > 0 && (
              <Link
                href={`/regulations/${regulations[0].id}/attainment`}
                className="px-4 py-2.5 rounded-2xl bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-500 hover:to-teal-500 text-white text-xs font-bold shadow-lg shadow-emerald-500/20 flex items-center gap-2"
              >
                <span>🏆</span> PO / PEO / YoY Trends Suite
              </Link>
            )}

            <button
              onClick={() => setShowGuide(!showGuide)}
              className="px-4 py-2.5 rounded-2xl bg-slate-900 border border-slate-800 text-xs font-bold hover:bg-slate-850 hover:border-emerald-500/30 text-emerald-400 transition-all flex items-center gap-2 cursor-pointer"
            >
              <span>💡</span> {showGuide ? "Hide Guide" : "Calculation Guide"}
            </button>
          </div>
        </header>

        {/* Expandable Attainment & Credits Calculation Guide */}
        {showGuide && (
          <div className="glass-panel p-6 rounded-3xl border border-slate-800 shadow-2xl space-y-4 animate-fade-in bg-slate-900/40">
            <div className="flex items-center gap-2 border-b border-slate-800 pb-3">
              <span className="text-lg">💡</span>
              <h2 className="text-base font-bold text-white">OBE Attainment & Curricular Weighting Guide</h2>
            </div>
            
            <div className="grid grid-cols-1 md:grid-cols-3 gap-6 text-xs leading-relaxed">
              {/* Credits Section */}
              <div className="space-y-2 p-4 rounded-2xl bg-slate-900/60 border border-slate-800/80">
                <h3 className="font-bold text-emerald-300 flex items-center gap-1.5 text-sm">
                  <span>📚</span> Course Credits (e.g., 5 Credits)
                </h3>
                <p className="text-slate-400">
                  Credits measure a course's workload and contact hours (e.g., core math has 5 credits; lab has 2 credits).
                </p>
                <div className="text-[11px] text-slate-300 bg-slate-950 p-2 rounded-xl font-mono mt-2">
                  <strong>Role in Calculations:</strong> Credits act as weighting multipliers. Higher credit courses contribute more to Program Outcome (PO) rollup levels, matching NAAC guidelines.
                </div>
              </div>

              {/* Correlation Section */}
              <div className="space-y-2 p-4 rounded-2xl bg-slate-900/60 border border-slate-800/80">
                <h3 className="font-bold text-cyan-300 flex items-center gap-1.5 text-sm">
                  <span>🎯</span> Correlation Mappings (1, 2, 3)
                </h3>
                <p className="text-slate-400">
                  Determines how strongly a Course Outcome (CO) aligns with a Program Outcome (PO):
                </p>
                <ul className="list-disc list-inside space-y-1 text-slate-400 mt-1 pl-1">
                  <li><strong className="text-slate-300">3 (High):</strong> Essential core mapping.</li>
                  <li><strong className="text-slate-300">2 (Medium):</strong> Significant practice.</li>
                  <li><strong className="text-slate-300">1 (Low):</strong> Introductory concept.</li>
                </ul>
              </div>

              {/* Attainment Levels Section */}
              <div className="space-y-2 p-4 rounded-2xl bg-slate-900/60 border border-slate-800/80">
                <h3 className="font-bold text-purple-300 flex items-center gap-1.5 text-sm">
                  <span>📊</span> Attainment Target Levels (1 to 3)
                </h3>
                <p className="text-slate-400">
                  Raw scores are converted to a standard 3-point attainment scale (NAAC):
                </p>
                <ul className="list-disc list-inside space-y-1 text-slate-400 mt-1 pl-1">
                  <li><strong className="text-slate-300">Level 3 (High):</strong> ≥ 70% of students met target mark.</li>
                  <li><strong className="text-slate-300">Level 2 (Medium):</strong> ≥ 60% of students met target.</li>
                  <li><strong className="text-slate-300">Level 1 (Low):</strong> ≥ 50% of students met target.</li>
                </ul>
                <p className="text-slate-500 text-[10px] mt-1 italic">
                  A target of 2.00 means the course must achieve Moderate (Level 2) attainment.
                </p>
              </div>
            </div>
          </div>
        )}

        {/* Course Attainment Cards */}
        {loading ? (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {[1, 2, 3].map((i) => (
              <div key={i} className="h-48 glass-card rounded-3xl animate-pulse"></div>
            ))}
          </div>
        ) : courses.length === 0 ? (
          <div className="glass-panel p-8 rounded-3xl border border-slate-800 text-center space-y-4 max-w-lg mx-auto">
            <div className="w-16 h-16 rounded-2xl bg-emerald-500/10 border border-emerald-500/30 flex items-center justify-center text-3xl mx-auto">
              🎯
            </div>
            <h3 className="text-lg font-bold text-white">No Courses Available</h3>
            <p className="text-xs text-slate-400">
              Create courses and enter assessment marks to compute real-time CO-PO attainment.
            </p>
            <Link
              href="/courses"
              className="inline-block px-5 py-2.5 rounded-xl text-xs font-bold bg-emerald-600 text-white shadow-md"
            >
              Go to Courses Catalog ➔
            </Link>
          </div>
        ) : (
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
        {courses.map((c) => {
          const rows = attainmentMap[c.id] || [];
          const levels = rows.map((r) => r.level).filter((l) => l !== null);
          const targetLevel = configMap[c.regulation_id]?.target_level ?? 2.0;

          const hasData = levels.length > 0;
          const avgLevel = hasData ? levels.reduce((a, b) => a + b, 0) / levels.length : 0.0;
          const isMet = hasData && avgLevel >= targetLevel;
          const scorePct = hasData ? Math.min(100, Math.max(0, (avgLevel / targetLevel) * 100)) : 0.0;

          return (
            <div key={c.id} className="glass-card p-6 rounded-3xl space-y-4 flex flex-col justify-between group">
              <div>
                <div className="flex items-center justify-between gap-2 mb-2">
                  <span className="text-xs font-mono font-extrabold text-emerald-400 px-2.5 py-1 rounded-lg bg-emerald-500/10 border border-emerald-500/20">
                    {c.code}
                  </span>
                  <span
                    className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider border ${
                      !hasData
                        ? "bg-slate-500/15 text-slate-400 border-slate-500/30"
                        : isMet
                        ? "bg-emerald-500/15 text-emerald-400 border-emerald-500/30"
                        : "bg-rose-500/15 text-rose-400 border-rose-500/30"
                    }`}
                  >
                    {!hasData ? "No Data ⚪" : isMet ? "Target Met 🟢" : "Gap Detected 🔴"}
                  </span>
                </div>

                <h3 className="text-lg font-bold text-white group-hover:text-emerald-300 transition-colors">
                  {c.title}
                </h3>
                <p className="text-xs font-semibold text-slate-400 mt-1">
                  Semester {c.semester} • {c.credits} Credits
                </p>
              </div>

              {/* Progress Bar */}
              <div className="space-y-1.5">
                <div className="flex justify-between text-xs font-bold">
                  <span className="text-slate-400">Blended Attainment:</span>
                  <span className={!hasData ? "text-slate-400 font-mono" : isMet ? "text-emerald-400 font-mono" : "text-rose-400 font-mono"}>
                    {hasData ? `${avgLevel.toFixed(2)} / ${targetLevel.toFixed(2)}` : "No Evaluated COs"}
                  </span>
                </div>
                <div className="w-full bg-slate-900 rounded-full h-2 overflow-hidden border border-slate-800">
                  <div
                    className={`h-full rounded-full ${!hasData ? "bg-slate-700" : isMet ? "bg-emerald-500" : "bg-rose-500"}`}
                    style={{ width: `${scorePct}%` }}
                  ></div>
                </div>
              </div>

                  {/* Links */}
                  <div className="pt-3 border-t border-slate-800/80 flex items-center justify-between gap-2 text-xs font-bold">
                    <Link
                      href={`/courses/${c.id}/attainment`}
                      className="px-3 py-1.5 rounded-xl bg-emerald-600/20 text-emerald-300 border border-emerald-500/30 hover:bg-emerald-600/30 transition-all flex items-center gap-1"
                    >
                      <span>📊</span> Attainment Table
                    </Link>

                    <Link
                      href={`/courses/${c.id}/matrix`}
                      className="px-3 py-1.5 rounded-xl bg-slate-900 text-slate-300 hover:text-white border border-slate-800 transition-all"
                    >
                      🎯 Matrix
                    </Link>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
