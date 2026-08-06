"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { api } from "@/lib/api";

type DashboardSummary = {
  departments_count: number;
  programs_count: number;
  courses_count: number;
  students_count: number;
  cqi_actions_count: number;
  overall_attainment: number;
  courses_summary: Array<{
    id: number;
    code: string;
    title: string;
    attainment: number;
    is_met: boolean;
  }>;
};

export default function CollegeDashboardPage() {
  const [summary, setSummary] = useState<DashboardSummary | null>(null);
  const [loading, setLoading] = useState(true);
  const [academicYear, setAcademicYear] = useState("2026-2027");

  useEffect(() => {
    loadDashboard();
    if (typeof window !== "undefined") {
      setAcademicYear(localStorage.getItem("obe_academic_year") || "2026-2027");
      const listener = () => {
        setAcademicYear(localStorage.getItem("obe_academic_year") || "2026-2027");
        loadDashboard();
      };
      window.addEventListener("academic_year_changed", listener);
      return () => window.removeEventListener("academic_year_changed", listener);
    }
  }, []);

  async function loadDashboard() {
    setLoading(true);
    try {
      const data = await api.getDashboardSummary().catch(() => null);
      setSummary(data);
    } finally {
      setLoading(false);
    }
  }

  const deptCount = summary ? summary.departments_count : 0;
  const progCount = summary ? summary.programs_count : 0;
  const courseCount = summary ? summary.courses_count : 0;
  const studentCount = summary ? summary.students_count : 0;
  const cqiCount = summary ? summary.cqi_actions_count : 0;
  const overallAttainment = summary ? summary.overall_attainment : 0.0;
  const coursesSummary = summary?.courses_summary || [];

  return (
    <div className="min-h-screen bg-[#090d16] text-slate-100 p-6 md:p-10 relative overflow-hidden space-y-8">
      {/* Ambient Lighting */}
      <div className="glow-effect top-10 left-1/3 !bg-[radial-gradient(circle,rgba(99,102,241,0.18)_0%,rgba(0,0,0,0)_70%)]"></div>
      <div className="glow-effect bottom-10 right-1/4 !bg-[radial-gradient(circle,rgba(168,85,247,0.18)_0%,rgba(0,0,0,0)_70%)]"></div>

      <div className="max-w-7xl mx-auto space-y-8 relative z-10">
        {/* Banner Card */}
        <div className="glass-panel p-8 rounded-3xl border border-indigo-500/30 bg-gradient-to-r from-indigo-950/40 via-purple-950/30 to-slate-900/80 shadow-2xl relative overflow-hidden flex flex-col md:flex-row items-start md:items-center justify-between gap-6">
          <div className="space-y-2 max-w-2xl">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-purple-500/15 border border-purple-500/30 text-purple-300 text-xs font-bold">
              <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse"></span>
              Live Database Calculations — Academic Year {academicYear}
            </div>
            <h1 className="text-3xl md:text-4xl font-extrabold text-white tracking-tight">
              Autonomous College Executive Dashboard
            </h1>
            <p className="text-sm text-slate-300 leading-relaxed">
              Real-time direct attainment loop monitoring, question-level Bloom taxonomy diagnostics, and automated AI Continuous Quality Improvement (CQI) reports.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3 shrink-0">
            <Link
              href="/org"
              className="px-4 py-2.5 rounded-xl text-xs font-bold bg-slate-900 border border-slate-700 hover:bg-slate-800 text-white transition-all shadow-md"
            >
              🏢 Manage Org
            </Link>
            <Link
              href="/assessments"
              className="px-4 py-2.5 rounded-xl text-xs font-bold bg-gradient-to-r from-purple-600 to-indigo-600 text-white shadow-lg shadow-purple-600/30 hover:opacity-95 transition-all"
            >
              📝 Enter Marks
            </Link>
          </div>
        </div>

        {/* Executive Real-Time Metrics Cards */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
          <div className="glass-card p-6 rounded-3xl space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-slate-400 uppercase tracking-wider">Departments</span>
              <div className="w-10 h-10 rounded-xl bg-blue-500/10 border border-blue-500/20 flex items-center justify-center text-blue-400 text-xl font-bold">
                🏢
              </div>
            </div>
            <p className="text-3xl font-extrabold text-white">{loading ? "..." : deptCount}</p>
            <p className="text-[11px] text-emerald-400 font-semibold flex items-center gap-1">
              <span>✓</span> Live Database Depts ({academicYear})
            </p>
          </div>

          <div className="glass-card p-6 rounded-3xl space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-slate-400 uppercase tracking-wider">Degree Programs</span>
              <div className="w-10 h-10 rounded-xl bg-purple-500/10 border border-purple-500/20 flex items-center justify-center text-purple-400 text-xl font-bold">
                🎓
              </div>
            </div>
            <p className="text-3xl font-extrabold text-white">{loading ? "..." : progCount}</p>
            <p className="text-[11px] text-purple-300 font-semibold flex items-center gap-1">
              <span>📚</span> UG & PG Curriculums ({courseCount} Courses)
            </p>
          </div>

          <div className="glass-card p-6 rounded-3xl space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-slate-400 uppercase tracking-wider font-mono">Real-Time Attainment</span>
              <div className="w-10 h-10 rounded-xl bg-emerald-500/10 border border-emerald-500/20 flex items-center justify-center text-emerald-400 text-xl font-bold">
                🎯
              </div>
            </div>
            <p className="text-3xl font-extrabold text-emerald-400 font-mono">
              {loading ? "..." : `${overallAttainment.toFixed(1)}%`}
            </p>
            <p className="text-[11px] text-emerald-400 font-semibold flex items-center gap-1">
              <span>▲ Live</span> Calculated from Database Marks
            </p>
          </div>

          <div className="glass-card p-6 rounded-3xl space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-slate-400 uppercase tracking-wider">AI CQI Action Plans</span>
              <div className="w-10 h-10 rounded-xl bg-indigo-500/10 border border-indigo-500/20 flex items-center justify-center text-indigo-400 text-xl font-bold">
                🤖
              </div>
            </div>
            <p className="text-3xl font-extrabold text-indigo-300">{loading ? "..." : `${cqiCount} Plans`}</p>
            <p className="text-[11px] text-cyan-400 font-semibold flex items-center gap-1">
              <span>⚡</span> IQAC Approval Center
            </p>
          </div>
        </div>

        {/* OBE Implementation Health & Setup Checklist */}
        <div className="glass-panel p-6 rounded-3xl border border-slate-800 space-y-4">
          <div className="flex items-center justify-between border-b border-slate-800 pb-3">
            <div>
              <h2 className="text-base font-extrabold text-white flex items-center gap-2">
                <span>📋</span> OBE Setup Health Checklist
              </h2>
              <p className="text-xs text-slate-400 mt-0.5">Track what academic setups or data inputs are missing in your plan</p>
            </div>
            <span className="text-[10px] font-bold text-slate-400 uppercase bg-slate-900 border border-slate-800 px-3 py-1 rounded-full">
              Real-Time Scan
            </span>
          </div>

          {loading ? (
            <div className="grid grid-cols-1 md:grid-cols-5 gap-4">
              {[1, 2, 3, 4, 5].map((i) => (
                <div key={i} className="h-20 bg-slate-900 rounded-2xl animate-pulse"></div>
              ))}
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-5 gap-4 text-xs">
              {/* Step 1: Departments */}
              <div className={`p-4 rounded-2xl border transition-all ${
                deptCount > 0 
                  ? "bg-emerald-500/10 border-emerald-500/30 text-emerald-300"
                  : "bg-slate-900/60 border-slate-800 text-slate-400"
              }`}>
                <div className="flex items-center justify-between mb-2">
                  <span className="font-bold text-sm">1. Departments</span>
                  <span>{deptCount > 0 ? "✅" : "❌"}</span>
                </div>
                <p className="text-[11px] text-slate-400">
                  {deptCount > 0 
                    ? `Configured ${deptCount} department(s)` 
                    : "Missing: Onboard departments under Org & Depts"}
                </p>
              </div>

              {/* Step 2: Programs */}
              <div className={`p-4 rounded-2xl border transition-all ${
                progCount > 0 
                  ? "bg-emerald-500/10 border-emerald-500/30 text-emerald-300"
                  : "bg-slate-900/60 border-slate-800 text-slate-400"
              }`}>
                <div className="flex items-center justify-between mb-2">
                  <span className="font-bold text-sm">2. Programs</span>
                  <span>{progCount > 0 ? "✅" : "❌"}</span>
                </div>
                <p className="text-[11px] text-slate-400">
                  {progCount > 0 
                    ? `Configured ${progCount} degree program(s)` 
                    : "Missing: Define program curriculums"}
                </p>
              </div>

              {/* Step 3: Courses */}
              <div className={`p-4 rounded-2xl border transition-all ${
                courseCount > 0 
                  ? "bg-emerald-500/10 border-emerald-500/30 text-emerald-300"
                  : "bg-slate-900/60 border-slate-800 text-slate-400"
              }`}>
                <div className="flex items-center justify-between mb-2">
                  <span className="font-bold text-sm">3. Course Catalog</span>
                  <span>{courseCount > 0 ? "✅" : "❌"}</span>
                </div>
                <p className="text-[11px] text-slate-400">
                  {courseCount > 0 
                    ? `Registered ${courseCount} course(s)` 
                    : "Missing: Register courses in catalog"}
                </p>
              </div>

              {/* Step 4: Students */}
              <div className={`p-4 rounded-2xl border transition-all ${
                studentCount > 0 
                  ? "bg-emerald-500/10 border-emerald-500/30 text-emerald-300"
                  : "bg-slate-900/60 border-slate-800 text-slate-400"
              }`}>
                <div className="flex items-center justify-between mb-2">
                  <span className="font-bold text-sm">4. Roster</span>
                  <span>{studentCount > 0 ? "✅" : "❌"}</span>
                </div>
                <p className="text-[11px] text-slate-400">
                  {studentCount > 0 
                    ? `Enrolled ${studentCount} student(s)` 
                    : "Missing: Upload student roster"}
                </p>
              </div>

              {/* Step 5: CQI Engine */}
              <div className={`p-4 rounded-2xl border transition-all ${
                cqiCount > 0 
                  ? "bg-emerald-500/10 border-emerald-500/30 text-emerald-300"
                  : "bg-slate-900/60 border-slate-800 text-slate-400"
              }`}>
                <div className="flex items-center justify-between mb-2">
                  <span className="font-bold text-sm">5. CQI AI Engine</span>
                  <span>{cqiCount > 0 ? "✅" : "⚠️"}</span>
                </div>
                <p className="text-[11px] text-slate-400">
                  {cqiCount > 0 
                    ? `Generated ${cqiCount} quality action(s)` 
                    : "Recommendation: Run AI gap diagnostics"}
                </p>
              </div>
            </div>
          )}
        </div>

        {/* Main Operational Hubs */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
          {/* Quick Access Modules */}
          <div className="glass-panel p-6 rounded-3xl border border-slate-800 space-y-5">
            <h2 className="text-base font-extrabold text-white flex items-center gap-2">
              <span>⚡</span> Quick Academic Modules
            </h2>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <Link href="/org" className="p-4 rounded-2xl bg-slate-900/80 border border-slate-800 hover:border-purple-500/40 transition-all group">
                <div className="text-2xl mb-2 group-hover:scale-110 transition-transform">🏢</div>
                <h3 className="text-sm font-bold text-white group-hover:text-purple-300">Org & Departments</h3>
                <p className="text-xs text-slate-400 mt-1">Configure departments, programs, and regulations.</p>
              </Link>

              <Link href="/courses" className="p-4 rounded-2xl bg-slate-900/80 border border-slate-800 hover:border-blue-500/40 transition-all group">
                <div className="text-2xl mb-2 group-hover:scale-110 transition-transform">📚</div>
                <h3 className="text-sm font-bold text-white group-hover:text-blue-300">Courses & CO-PO Matrix</h3>
                <p className="text-xs text-slate-400 mt-1">Manage COs, Bloom taxonomy, and articulation matrices.</p>
              </Link>

              <Link href="/assessments" className="p-4 rounded-2xl bg-slate-900/80 border border-slate-800 hover:border-emerald-500/40 transition-all group">
                <div className="text-2xl mb-2 group-hover:scale-110 transition-transform">📝</div>
                <h3 className="text-sm font-bold text-white group-hover:text-emerald-300">Assessments & Marks</h3>
                <p className="text-xs text-slate-400 mt-1">Enter marks, upload Excel sheets, and tag questions.</p>
              </Link>

              <Link href="/remediation" className="p-4 rounded-2xl bg-slate-900/80 border border-slate-800 hover:border-cyan-500/40 transition-all group">
                <div className="text-2xl mb-2 group-hover:scale-110 transition-transform">🤖</div>
                <h3 className="text-sm font-bold text-white group-hover:text-cyan-300">AI Student Remediation</h3>
                <p className="text-xs text-slate-400 mt-1">Diagnostic failure analysis & automated study plans.</p>
              </Link>
            </div>
          </div>

          {/* Live Academic Year Attainment Breakdown */}
          <div className="glass-panel p-6 rounded-3xl border border-slate-800 space-y-5">
            <div className="flex items-center justify-between border-b border-slate-800 pb-3">
              <h2 className="text-base font-extrabold text-white flex items-center gap-2">
                <span>📊</span> Live Course Attainment ({academicYear})
              </h2>
              <span className="text-xs font-bold text-emerald-400">Target: 70.0%</span>
            </div>

            {loading ? (
              <div className="space-y-3">
                {[1, 2].map((i) => (
                  <div key={i} className="h-10 bg-slate-900 rounded-xl animate-pulse"></div>
                ))}
              </div>
            ) : coursesSummary.length === 0 ? (
              <div className="p-6 text-center text-xs text-slate-400">
                No courses created yet. Create courses or seed demo data in the Org page.
              </div>
            ) : (
              <div className="space-y-4">
                {coursesSummary.map((c) => (
                  <div key={c.id} className="space-y-1.5">
                    <div className="flex justify-between text-xs font-bold">
                      <span className="text-slate-300">{c.code}: {c.title}</span>
                      <span className={c.is_met ? "text-emerald-400 font-mono" : "text-amber-400 font-mono"}>
                        {c.attainment.toFixed(1)}% {c.is_met ? "🟢" : "🔴"}
                      </span>
                    </div>
                    <div className="w-full bg-slate-900 rounded-full h-2 overflow-hidden border border-slate-800">
                      <div
                        className={`h-full rounded-full ${c.is_met ? "bg-emerald-500" : "bg-amber-500"}`}
                        style={{ width: `${Math.max(5, c.attainment)}%` }}
                      ></div>
                    </div>
                  </div>
                ))}
              </div>
            )}

            <div className="pt-2 flex justify-end">
              <Link href="/attainment" className="text-xs font-bold text-purple-400 hover:underline">
                View Full CO-PO Heatmap Matrix ➔
              </Link>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
