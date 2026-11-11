"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { api } from "@/lib/api";
import { type COAttainment } from "@/components/AttainmentTable";
import { FormulaConfigPanel } from "@/components/FormulaConfigPanel";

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
  const [configMap, setConfigMap] = useState<Record<number, any>>({});
  const [activeTab, setActiveTab] = useState<"overview" | "config">("overview");
  const [selectedRegId, setSelectedRegId] = useState<number | null>(null);
  const [showGuide, setShowGuide] = useState(false);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const regList = await api.listRegulations().catch(() => []);
      setRegulations(regList);
      setSelectedRegId((prev) => prev ?? regList[0]?.id ?? null);
      const configs = await Promise.all(
        regList.map((r: { id: number }) => api.getAttainmentConfig(r.id).catch(() => null))
      );
      const confMap: Record<number, any> = {};
      regList.forEach((r: { id: number }, idx: number) => {
        if (configs[idx]) {
          confMap[r.id] = configs[idx];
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
  }, []);

  useEffect(() => {
    loadData();
    if (typeof window !== "undefined") {
      setAcademicYear(localStorage.getItem("obe_academic_year") || "2026-2027");
      if (window.location.search.includes("tab=config")) {
        setActiveTab("config");
      }
      const listener = () => {
        setAcademicYear(localStorage.getItem("obe_academic_year") || "2026-2027");
      };
      window.addEventListener("academic_year_changed", listener);
      return () => window.removeEventListener("academic_year_changed", listener);
    }
  }, [loadData]);

  return (
    <div className="min-h-screen bg-[#f4f6fa] text-slate-800 p-6 md:p-10 relative overflow-hidden space-y-8">
      {/* Ambient Lighting */}
      <div className="glow-effect top-10 left-1/3 !bg-[radial-gradient(circle,rgba(16,185,129,0.18)_0%,rgba(0,0,0,0)_70%)]"></div>

      <div className="max-w-7xl mx-auto space-y-8 relative z-10">
        {/* Top Header */}
        <header className="flex flex-col md:flex-row md:items-center justify-between gap-4 glass-panel p-6 rounded-3xl border border-slate-200 shadow-2xl">
          <div className="flex items-center gap-4">
            <div className="h-12 w-12 rounded-2xl bg-gradient-to-tr from-emerald-600 via-teal-600 to-indigo-600 flex items-center justify-center font-bold text-2xl text-white shadow-lg shadow-emerald-600/30">
              🎯
            </div>
            <div>
              <div className="flex items-center gap-2.5">
                <h1 className="text-2xl font-extrabold text-[#1e2432] tracking-tight">CO-PO Attainment Analysis</h1>
                <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider bg-[#198754]/10 border border-[#198754]/30 text-[#198754]">
                  📅 Academic Year {academicYear}
                </span>
              </div>
              <p className="text-xs text-slate-500 mt-0.5">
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
              className="px-4 py-2.5 rounded-2xl bg-slate-50 border border-slate-200 text-xs font-bold hover:bg-slate-100 hover:border-[#198754]/30 text-[#198754] transition-all flex items-center gap-2 cursor-pointer"
            >
              <span>💡</span> {showGuide ? "Hide Guide" : "Calculation Guide"}
            </button>
          </div>
        </header>

        {/* Sub-Navigation Tabs: Overview vs Configure Formulas */}
        <div className="flex flex-wrap items-center gap-2 border-b border-slate-200 pb-3">
          <button
            type="button"
            onClick={() => setActiveTab("overview")}
            className={`px-5 py-2.5 rounded-2xl text-xs font-bold transition-all cursor-pointer ${
              activeTab === "overview"
                ? "bg-[#198754] text-white shadow-md"
                : "bg-slate-50 text-slate-500 hover:text-[#1e2432] border border-slate-200"
            }`}
          >
            📊 Course Attainment Overview
          </button>
          <button
            type="button"
            onClick={() => setActiveTab("config")}
            className={`px-5 py-2.5 rounded-2xl text-xs font-bold transition-all cursor-pointer ${
              activeTab === "config"
                ? "bg-[#423A8E] text-white shadow-md"
                : "bg-slate-50 text-slate-500 hover:text-[#1e2432] border border-slate-200"
            }`}
          >
            ⚙️ Configure Formulas
          </button>
        </div>

        {/* Expandable Attainment & Credits Calculation Guide */}
        {activeTab === "config" ? (
          <FormulaConfigPanel
            regulationId={selectedRegId}
            regulations={regulations}
            onRegulationChange={(rid) => setSelectedRegId(rid)}
            onSaved={() => {
              loadData();
            }}
          />
        ) : (
          <>
            {showGuide && (
          <div className="glass-panel p-6 rounded-3xl border border-slate-200 shadow-2xl space-y-4 animate-fade-in ">
            <div className="flex items-center gap-2 border-b border-slate-200 pb-3">
              <span className="text-lg">💡</span>
              <h2 className="text-base font-bold text-[#1e2432]">OBE Attainment & Curricular Weighting Guide</h2>
            </div>
            
            <div className="grid grid-cols-1 md:grid-cols-3 gap-6 text-xs leading-relaxed">
              {/* Credits Section */}
              <div className="space-y-2 p-4 rounded-2xl bg-slate-50 border border-slate-200">
                <h3 className="font-bold text-[#198754] flex items-center gap-1.5 text-sm">
                  <span>📚</span> Course Credits (e.g., 5 Credits)
                </h3>
                <p className="text-slate-500">
                  Credits measure a course's workload and contact hours (e.g., core math has 5 credits; lab has 2 credits).
                </p>
                <div className="text-[11px] text-slate-700 bg-white p-2 rounded-xl font-mono mt-2">
                  <strong>Role in Calculations:</strong> Credits act as weighting multipliers. Higher credit courses contribute more to Program Outcome (PO) rollup levels, matching NAAC guidelines.
                </div>
              </div>

              {/* Correlation Section */}
              <div className="space-y-2 p-4 rounded-2xl bg-slate-50 border border-slate-200">
                <h3 className="font-bold text-[#008e90] flex items-center gap-1.5 text-sm">
                  <span>🎯</span> Correlation Mappings (1, 2, 3)
                </h3>
                <p className="text-slate-500">
                  Determines how strongly a Course Outcome (CO) aligns with a Program Outcome (PO):
                </p>
                <ul className="list-disc list-inside space-y-1 text-slate-500 mt-1 pl-1">
                  <li><strong className="text-slate-700">3 (High):</strong> Essential core mapping.</li>
                  <li><strong className="text-slate-700">2 (Medium):</strong> Significant practice.</li>
                  <li><strong className="text-slate-700">1 (Low):</strong> Introductory concept.</li>
                </ul>
              </div>

              {/* Attainment Levels Section */}
              <div className="space-y-2 p-4 rounded-2xl bg-slate-50 border border-slate-200">
                <h3 className="font-bold text-[#423A8E] flex items-center gap-1.5 text-sm">
                  <span>📊</span> Attainment Target Levels (1 to 3)
                </h3>
                <p className="text-slate-500">
                  Raw scores are converted to a standard 3-point attainment scale (NAAC):
                </p>
                <ul className="list-disc list-inside space-y-1 text-slate-500 mt-1 pl-1">
                  <li><strong className="text-slate-700">Level 3 (High):</strong> ≥ 70% of students met target mark.</li>
                  <li><strong className="text-slate-700">Level 2 (Medium):</strong> ≥ 60% of students met target.</li>
                  <li><strong className="text-slate-700">Level 1 (Low):</strong> ≥ 50% of students met target.</li>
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
          <div className="glass-panel p-8 rounded-3xl border border-slate-200 text-center space-y-4 max-w-lg mx-auto">
            <div className="w-16 h-16 rounded-2xl bg-[#198754]/10 border border-[#198754]/30 flex items-center justify-center text-3xl mx-auto">
              🎯
            </div>
            <h3 className="text-lg font-bold text-[#1e2432]">No Courses Available</h3>
            <p className="text-xs text-slate-500">
              Create courses and enter assessment marks to compute real-time CO-PO attainment.
            </p>
            <Link
              href="/courses"
              className="inline-block px-5 py-2.5 rounded-xl text-xs font-bold bg-[#198754] text-white shadow-md"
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
                  <span className="text-xs font-mono font-extrabold text-[#198754] px-2.5 py-1 rounded-lg bg-[#198754]/10 border border-[#198754]/30">
                    {c.code}
                  </span>
                  <span
                    className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider border ${
                      !hasData
                        ? "bg-slate-500/15 text-slate-500 border-slate-500/30"
                        : isMet
                        ? "bg-[#198754]/10 text-[#198754] border-[#198754]/30"
                        : "bg-[#DC3545]/10 text-[#DC3545] border-[#DC3545]/30"
                    }`}
                  >
                    {!hasData ? "No Data ⚪" : isMet ? "Target Met 🟢" : "Gap Detected 🔴"}
                  </span>
                </div>

                <h3 className="text-lg font-bold text-[#1e2432] group-hover:text-[#198754] transition-colors">
                  {c.title}
                </h3>
                <p className="text-xs font-semibold text-slate-500 mt-1">
                  Semester {c.semester} • {c.credits} Credits
                </p>
                {configMap[c.regulation_id] && (
                  <p className="text-[10px] font-mono text-[#423A8E] mt-1">
                    {configMap[c.regulation_id].method === "average" ? "Mean%" : `Pass≥${configMap[c.regulation_id].target_pct}%`}{" "}
                    ({configMap[c.regulation_id].direct_scale === "continuous" ? "0–3 Linear" : "0/1/2/3"}) • CIE/SEE{" "}
                    {Math.round(configMap[c.regulation_id].internal_weight * 100)}/{Math.round(configMap[c.regulation_id].external_weight * 100)}
                  </p>
                )}
              </div>

              {/* Progress Bar */}
              <div className="space-y-1.5">
                <div className="flex justify-between text-xs font-bold">
                  <span className="text-slate-500">Blended Attainment:</span>
                  <span className={!hasData ? "text-slate-500 font-mono" : isMet ? "text-[#198754] font-mono" : "text-[#DC3545] font-mono"}>
                    {hasData ? `${avgLevel.toFixed(2)} / ${targetLevel.toFixed(2)}` : "No Evaluated COs"}
                  </span>
                </div>
                <div className="w-full bg-slate-50 rounded-full h-2 overflow-hidden border border-slate-200">
                  <div
                    className={`h-full rounded-full ${!hasData ? "bg-slate-200" : isMet ? "bg-emerald-500" : "bg-rose-500"}`}
                    style={{ width: `${scorePct}%` }}
                  ></div>
                </div>
              </div>

                  {/* Links */}
                  <div className="pt-3 border-t border-slate-200 flex items-center justify-between gap-2 text-xs font-bold">
                    <Link
                      href={`/courses/${c.id}/attainment`}
                      className="px-3 py-1.5 rounded-xl bg-[#198754]/10 text-[#198754] border border-[#198754]/30 hover:bg-emerald-600/30 transition-all flex items-center gap-1"
                    >
                      <span>📊</span> Attainment Table
                    </Link>

                    <Link
                      href={`/courses/${c.id}/matrix`}
                      className="px-3 py-1.5 rounded-xl bg-slate-50 text-slate-700 hover:text-[#1e2432] border border-slate-200 transition-all"
                    >
                      🎯 Matrix
                    </Link>
                  </div>
                </div>
              );
            })}
          </div>
        )}
          </>
        )}
      </div>
    </div>
  );
}
