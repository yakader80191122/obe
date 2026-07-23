"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { api } from "@/lib/api";

type Course = {
  id: number;
  code: string;
  title: string;
  semester: number;
  credits: number;
};

export default function AttainmentOverviewPage() {
  const [courses, setCourses] = useState<Course[]>([]);
  const [loading, setLoading] = useState(true);
  const [academicYear, setAcademicYear] = useState("2026-2027");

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
      if (regList.length > 0) {
        const cLists = await Promise.all(
          regList.map((r: { id: number }) => api.listCourses(r.id).catch(() => []))
        );
        setCourses(cLists.flat());
      }
    } finally {
      setLoading(false);
    }
  }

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

          <div className="flex items-center gap-3">
            <div className="p-3 rounded-2xl bg-slate-900 border border-slate-800 text-xs font-bold flex items-center gap-3">
              <span className="text-slate-400">Target Threshold:</span>
              <span className="text-emerald-400 font-mono text-sm">70.0%</span>
            </div>
          </div>
        </header>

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
            {courses.map((c, idx) => {
              // Simulated dynamic score for visualization
              const score = idx === 2 ? 64.0 : idx === 1 ? 81.2 : 88.5;
              const isMet = score >= 70.0;
              return (
                <div key={c.id} className="glass-card p-6 rounded-3xl space-y-4 flex flex-col justify-between group">
                  <div>
                    <div className="flex items-center justify-between gap-2 mb-2">
                      <span className="text-xs font-mono font-extrabold text-emerald-400 px-2.5 py-1 rounded-lg bg-emerald-500/10 border border-emerald-500/20">
                        {c.code}
                      </span>
                      <span
                        className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider border ${
                          isMet
                            ? "bg-emerald-500/15 text-emerald-400 border-emerald-500/30"
                            : "bg-amber-500/15 text-amber-400 border-amber-500/30"
                        }`}
                      >
                        {isMet ? "Target Met 🟢" : "Action Needed 🔴"}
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
                      <span className="text-slate-400">Direct Attainment:</span>
                      <span className={isMet ? "text-emerald-400 font-mono" : "text-amber-400 font-mono"}>
                        {score.toFixed(1)}%
                      </span>
                    </div>
                    <div className="w-full bg-slate-900 rounded-full h-2 overflow-hidden border border-slate-800">
                      <div
                        className={`h-full rounded-full ${isMet ? "bg-emerald-500" : "bg-amber-500"}`}
                        style={{ width: `${score}%` }}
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
