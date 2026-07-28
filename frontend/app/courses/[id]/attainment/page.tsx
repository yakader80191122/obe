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
  const [error, setError] = useState<string | null>(null);

  const fetchAll = useCallback((): Promise<COAttainment[]> => api.getCourseAttainment(courseId), [courseId]);

  useEffect(() => {
    let active = true;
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

        {/* Top Header Card */}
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
        </header>

        {error && (
          <div className="p-4 rounded-2xl bg-rose-500/10 border border-rose-500/30 text-rose-300 text-xs font-bold">
            Failed to load: {error}
          </div>
        )}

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
