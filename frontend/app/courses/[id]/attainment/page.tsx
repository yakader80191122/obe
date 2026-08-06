"use client";
import { use, useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { AttainmentTable, type COAttainment } from "@/components/AttainmentTable";
import { api } from "@/lib/api";

type Course = {
  code: string;
  title: string;
  credits: number;
  semester: number;
};

export default function CourseAttainmentPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const courseId = Number(id);
  const [rows, setRows] = useState<COAttainment[] | null>(null);
  const [course, setCourse] = useState<Course | null>(null);
  const [selectedTerm, setSelectedTerm] = useState<string>("");
  const [error, setError] = useState<string | null>(null);

  function formatTerm(termCode: string, courseSem?: number) {
    if (!termCode) return "";
    const parts = termCode.split("-");
    if (parts.length !== 2) return termCode;
    const yearStart = Number(parts[0]);
    if (isNaN(yearStart)) return termCode;
    const isOdd = parts[1].toLowerCase() === "odd";
    
    let yearLabel = "";
    if (courseSem) {
      const studyYear = Math.ceil(courseSem / 2);
      const suffixes = ["th", "st", "nd", "rd", "th", "th", "th", "th", "th"];
      yearLabel = `${studyYear}${suffixes[studyYear] || "th"} Year — `;
    }
    return `${yearStart} - ${yearStart + 1} (${yearLabel}${isOdd ? "Odd Sem" : "Even Sem"})`;
  }

  const fetchAll = useCallback((): Promise<COAttainment[]> => 
    api.getCourseAttainment(courseId, selectedTerm || undefined), 
    [courseId, selectedTerm]
  );

  useEffect(() => {
    let active = true;
    setRows(null); // Clear previous row data while reloading
    fetchAll()
      .then((r) => { if (active) setRows(r); })
      .catch((e) => { if (active) setError(String(e)); });

    api.getCourse(courseId)
      .then((c) => { if (active) setCourse(c); })
      .catch(() => {});

    return () => { active = false; };
  }, [courseId, fetchAll]);

  return (
    <div className="min-h-screen bg-[#090d16] text-slate-100 p-6 md:p-10 relative overflow-hidden space-y-8">
      {/* Ambient Lighting */}
      <div className="glow-effect top-10 left-1/3 !bg-[radial-gradient(circle,rgba(59,130,246,0.18)_0%,rgba(0,0,0,0)_70%)]"></div>

      <div className="max-w-4xl mx-auto space-y-6 relative z-10">
        {/* Navigation Link Back */}
        <div>
          <Link
            href="/attainment"
            className="text-xs font-bold text-emerald-400 hover:text-emerald-300 flex items-center gap-1.5"
          >
            ← Back to Attainment Analysis
          </Link>
        </div>

        <header className="glass-panel p-6 rounded-3xl border border-slate-800 shadow-2xl flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center gap-4">
            <div className="h-12 w-12 rounded-2xl bg-gradient-to-tr from-emerald-500 via-teal-600 to-indigo-600 flex items-center justify-center font-bold text-2xl text-white shadow-lg shadow-emerald-500/30">
              📊
            </div>
            <div>
              <div className="flex items-center gap-2.5">
                <h1 className="text-xl font-extrabold text-white tracking-tight">
                  {course ? `${course.code} - Course Outcome Attainment` : "Course Outcome Attainment"}
                </h1>
              </div>
              <p className="text-xs text-slate-400 mt-1">
                {course ? `${course.title} • Semester ${course.semester} • ${course.credits} Credits` : "Direct Attainment Table"}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <label className="text-xs font-semibold text-slate-400">Cohort Academic Year:</label>
            <select
              value={selectedTerm}
              onChange={(e) => setSelectedTerm(e.target.value)}
              className="px-3 py-2 rounded-xl bg-slate-900 border border-slate-850 text-xs font-bold text-slate-200 focus:outline-none focus:border-emerald-500 cursor-pointer"
            >
              <option value="">All Cohorts (Cumulative)</option>
              {["2024-Odd", "2024-Even", "2025-Odd", "2025-Even", "2026-Odd", "2026-Even", "2027-Odd", "2027-Even"].map((t) => (
                <option key={t} value={t}>
                  {formatTerm(t, course?.semester)}
                </option>
              ))}
            </select>
          </div>
        </header>

        {/* Educational Explainer Banner */}
        <div className="p-5 rounded-3xl bg-emerald-500/10 border border-emerald-500/20 text-emerald-300 text-xs space-y-3">
          <div className="flex items-center gap-2 font-bold text-sm text-white">
            <span>💡</span>
            <h3>How is Course Attainment calculated?</h3>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 leading-relaxed">
            <div>
              <p className="font-bold text-white mb-0.5">📚 Credit Weighting ({course?.credits || 4} Credits):</p>
              <p className="text-slate-400">
                Credits represent the curricular weight. In the final degree-level PO rollup, this course's attainment is multiplied by its credits, ensuring core courses contribute proportionally.
              </p>
            </div>
            <div>
              <p className="font-bold text-white mb-0.5">🎯 Student Attainment Score:</p>
              <p className="text-slate-400">
                Calculated question-by-question. Shows the percentage of students meeting or exceeding the target marks for this outcome (e.g. 50% target threshold score).
              </p>
            </div>
          </div>
        </div>

        {/* Attainment Table Container */}
        <div className="glass-panel p-6 rounded-3xl border border-slate-800 space-y-4">
          <div className="flex items-center justify-between border-b border-slate-800 pb-3">
            <h2 className="text-sm font-bold text-white uppercase tracking-wider flex items-center gap-2">
              <span>📋</span> Course Outcomes Breakdown
            </h2>
          </div>

          {!rows ? (
            <div className="h-40 glass-card rounded-2xl animate-pulse flex items-center justify-center text-xs text-slate-400">
              Calculating CO attainments...
            </div>
          ) : rows.length === 0 ? (
            <div className="p-8 text-center text-xs text-slate-500 italic">
              No questions or marks recorded for this course yet.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <AttainmentTable rows={rows} />
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
