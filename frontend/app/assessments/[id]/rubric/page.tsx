"use client";

import { use, useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { api } from "@/lib/api";

type PerformanceLevel = {
  level: number;
  title: string;
  percentage: number;
  description: string;
};

type RubricCriterion = {
  id: number;
  question_id: number;
  name: string;
  description: string | null;
  max_marks: number;
  co_id: number;
  co_code?: string;
  bloom: string;
  performance_levels: PerformanceLevel[];
};

type Student = {
  id: number;
  roll_no: string;
  name: string;
};

type RubricCell = {
  question_id: number;
  student_id: number;
  marks: number;
  level?: number | null;
};

type RubricGridData = {
  assessment_id: number;
  assessment_name: string;
  component_type: string | null;
  rubric_id: number | null;
  rubric_name: string | null;
  criteria: RubricCriterion[];
  students: Student[];
  marks: RubricCell[];
};

const COMPONENT_ICONS: Record<string, string> = {
  lab: "🔬",
  project: "🛠️",
  seminar: "🎤",
  internship: "🏢",
  viva: "🗣️",
  assignment: "📝",
  internal_test: "✍️",
};

export default function RubricEvaluationGridPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = use(params);
  const assessmentId = Number(id);

  const [data, setData] = useState<RubricGridData | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [status, setStatus] = useState("");

  // Cell Popover state
  const [activeCell, setActiveCell] = useState<{
    student: Student;
    criterion: RubricCriterion;
  } | null>(null);

  // Student Scorecard Drawer state
  const [scorecardStudentIndex, setScorecardStudentIndex] = useState<number | null>(null);

  const loadGrid = useCallback(async () => {
    try {
      setLoading(true);
      const res = await api.getAssessmentRubricGrid(assessmentId);
      setData(res);
    } catch (err: any) {
      setStatus(`❌ Error loading rubric grid: ${err.message || String(err)}`);
    } finally {
      setLoading(false);
    }
  }, [assessmentId]);

  useEffect(() => {
    loadGrid();
  }, [loadGrid]);

  function getMark(questionId: number, studentId: number): number | undefined {
    const found = data?.marks.find((m) => m.question_id === questionId && m.student_id === studentId);
    return found?.marks;
  }

  function getStudentTotal(studentId: number): number {
    if (!data) return 0;
    return data.criteria.reduce((sum, c) => sum + (getMark(c.question_id, studentId) ?? 0), 0);
  }

  const maxTotal = data?.criteria.reduce((sum, c) => sum + c.max_marks, 0) || 0;

  async function handleSetScore(questionId: number, studentId: number, marks: number) {
    setSaving(true);
    try {
      await api.saveMarks(assessmentId, [{ question_id: questionId, student_id: studentId, marks }]);
      // Update local state optimistically
      setData((prev) => {
        if (!prev) return prev;
        const exists = prev.marks.some((m) => m.question_id === questionId && m.student_id === studentId);
        const updatedMarks = exists
          ? prev.marks.map((m) =>
              m.question_id === questionId && m.student_id === studentId ? { ...m, marks } : m
            )
          : [...prev.marks, { question_id: questionId, student_id: studentId, marks }];
        return { ...prev, marks: updatedMarks };
      });
      setStatus("✓ Saved live");
      setTimeout(() => setStatus(""), 2000);
    } catch (err: any) {
      alert(`Failed to save mark: ${err.message}`);
    } finally {
      setSaving(false);
    }
  }

  // Calculate cohort attainment preview
  const studentTotals = data?.students.map((s) => getStudentTotal(s.id)) || [];
  const validTotals = studentTotals.filter((t) => t > 0);
  const avgScore = validTotals.length ? validTotals.reduce((a, b) => a + b, 0) / validTotals.length : 0;
  const clearingCount = maxTotal > 0 ? validTotals.filter((t) => (t / maxTotal) >= 0.6).length : 0;
  const clearingPct = validTotals.length ? Math.round((clearingCount / validTotals.length) * 100) : 0;
  const attainmentLevel = clearingPct >= 70 ? 3 : clearingPct >= 60 ? 2 : clearingPct >= 50 ? 1 : 0;

  const currentStudent = scorecardStudentIndex !== null && data?.students ? data.students[scorecardStudentIndex] : null;

  return (
    <div className="min-h-screen bg-[#090d16] text-slate-100 p-6 md:p-10 relative overflow-hidden space-y-6">
      {/* Ambient Lighting */}
      <div className="glow-effect top-10 left-1/3 !bg-[radial-gradient(circle,rgba(168,85,247,0.18)_0%,rgba(0,0,0,0)_70%)]"></div>

      <div className="max-w-7xl mx-auto space-y-6 relative z-10">
        {/* Navigation Bar */}
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <Link
              href="/assessments"
              className="text-xs font-bold text-purple-400 hover:text-purple-300 flex items-center gap-1.5"
            >
              ← Assessments Catalog
            </Link>
            <span className="text-slate-600">/</span>
            <Link
              href={`/assessments/${assessmentId}/marks`}
              className="text-xs font-semibold text-slate-400 hover:text-slate-200"
            >
              Numerical Marks Grid
            </Link>
          </div>

          <div className="flex items-center gap-2">
            <span className="text-[11px] font-mono text-emerald-400 bg-emerald-500/10 border border-emerald-500/20 px-3 py-1 rounded-full flex items-center gap-1.5">
              <span>🎯</span>
              <span>Feeds directly into CO & PO Attainment</span>
            </span>
            <Link
              href={`/assessments/${assessmentId}/marks`}
              className="px-3.5 py-1.5 rounded-xl text-xs font-semibold bg-slate-900 border border-slate-800 hover:bg-slate-800 text-slate-300 transition-all cursor-pointer"
            >
              Switch to Standard Grid ✍️
            </Link>
          </div>
        </div>

        {/* Assessment & Rubric Info Header */}
        <header className="glass-panel p-6 rounded-3xl border border-slate-800 shadow-2xl flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="flex items-center gap-4">
            <div className="h-12 w-12 rounded-2xl bg-gradient-to-tr from-purple-600 via-indigo-600 to-pink-600 flex items-center justify-center font-bold text-2xl text-white shadow-lg shadow-purple-600/30">
              {COMPONENT_ICONS[data?.component_type || ""] || "📋"}
            </div>
            <div>
              <div className="flex items-center gap-2.5">
                <h1 className="text-2xl font-extrabold text-white tracking-tight">
                  {data?.assessment_name || "Assessment"}
                </h1>
                {data?.component_type && (
                  <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider bg-purple-500/15 border border-purple-500/30 text-purple-300">
                    {data.component_type} Evaluation
                  </span>
                )}
                <span className="px-2 py-0.5 rounded-full text-[10px] font-mono font-bold bg-slate-800 text-slate-300">
                  Total Scale: {maxTotal}m
                </span>
              </div>
              <p className="text-xs text-slate-400 mt-0.5">
                Objective criteria-based evaluation grid with 4-tier performance level descriptors (Exemplary, Proficient, Developing, Novice).
              </p>
            </div>
          </div>

          <div className="flex items-center gap-3">
            {data?.students && data.students.length > 0 && (
              <button
                onClick={() => setScorecardStudentIndex(0)}
                className="px-4 py-2.5 rounded-xl text-xs font-bold bg-gradient-to-r from-purple-600 to-indigo-600 hover:from-purple-500 hover:to-indigo-500 text-white shadow-lg shadow-purple-600/20 transition-all flex items-center gap-2 cursor-pointer"
              >
                <span>🔍 Open Student Scorecard</span>
              </button>
            )}
          </div>
        </header>

        {/* Live Attainment Contribution Banner */}
        <div className="grid grid-cols-1 sm:grid-cols-4 gap-4">
          <div className="p-4 rounded-2xl bg-slate-950 border border-slate-850 flex items-center justify-between">
            <div>
              <div className="text-[10px] font-bold text-slate-400 uppercase">Enrolled Evaluated</div>
              <div className="text-xl font-extrabold text-white font-mono mt-0.5">
                {validTotals.length} / {data?.students.length || 0}
              </div>
            </div>
            <span className="text-2xl">👥</span>
          </div>

          <div className="p-4 rounded-2xl bg-slate-950 border border-slate-850 flex items-center justify-between">
            <div>
              <div className="text-[10px] font-bold text-slate-400 uppercase">Average Score</div>
              <div className="text-xl font-extrabold text-purple-400 font-mono mt-0.5">
                {avgScore.toFixed(1)} / {maxTotal}m
              </div>
            </div>
            <span className="text-2xl">📊</span>
          </div>

          <div className="p-4 rounded-2xl bg-slate-950 border border-slate-850 flex items-center justify-between">
            <div>
              <div className="text-[10px] font-bold text-slate-400 uppercase">Threshold Clearance (≥60%)</div>
              <div className="text-xl font-extrabold text-blue-400 font-mono mt-0.5">
                {clearingPct}%
              </div>
            </div>
            <span className="text-2xl">🎯</span>
          </div>

          <div className="p-4 rounded-2xl bg-slate-950 border border-slate-850 flex items-center justify-between">
            <div>
              <div className="text-[10px] font-bold text-slate-400 uppercase">Calculated Attainment</div>
              <div className="text-xl font-extrabold text-emerald-400 font-mono mt-0.5">
                Level {attainmentLevel} / 3
              </div>
            </div>
            <span className="text-2xl">🏆</span>
          </div>
        </div>

        {/* Criteria-Based Scoring Grid Table */}
        {loading ? (
          <div className="p-12 glass-panel rounded-3xl border border-slate-800 text-center animate-pulse">
            <span className="text-slate-400 text-sm">Loading Rubric Evaluation Matrix...</span>
          </div>
        ) : !data || data.criteria.length === 0 ? (
          <div className="p-10 glass-panel rounded-3xl border border-slate-800 text-center space-y-3">
            <span className="text-3xl">📋</span>
            <h3 className="text-base font-bold text-white">No Rubric Criteria Assigned</h3>
            <p className="text-xs text-slate-400 max-w-md mx-auto">
              This assessment does not currently have rubric criteria configured. You can edit this assessment in the catalog to associate a rubric.
            </p>
            <Link
              href="/rubrics"
              className="inline-block px-4 py-2 rounded-xl text-xs font-bold bg-purple-600 text-white"
            >
              Browse Rubrics Catalog
            </Link>
          </div>
        ) : (
          <div className="glass-panel rounded-3xl border border-slate-800 overflow-hidden shadow-2xl space-y-3">
            <div className="p-4 border-b border-slate-800 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <span className="text-xs font-bold text-slate-300">Criteria Scoring Matrix</span>
                <span className="text-[10px] text-slate-500 font-mono">
                  Click any cell to score by 4-tier objective descriptor levels
                </span>
              </div>
              {saving && (
                <span className="text-[10px] text-purple-400 font-mono font-bold animate-pulse">
                  Saving marks...
                </span>
              )}
            </div>

            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-left text-xs">
                <thead>
                  <tr className="bg-slate-900/90 border-b border-slate-800 text-slate-300">
                    <th className="p-3.5 font-bold uppercase tracking-wider border-r border-slate-800 min-w-[180px] sticky left-0 bg-slate-900/95 z-10">
                      Student Details
                    </th>
                    {data.criteria.map((c) => (
                      <th
                        key={c.id}
                        className="p-3 text-center border-r border-slate-800 min-w-[160px] max-w-[200px]"
                      >
                        <div className="font-bold text-purple-300 truncate" title={c.name}>
                          {c.name}
                        </div>
                        <div className="flex items-center justify-center gap-1.5 mt-1">
                          <span className="text-[10px] font-mono font-bold px-1.5 py-0.5 rounded bg-purple-500/15 text-purple-400">
                            {c.co_code || `CO${c.co_id}`}
                          </span>
                          <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-slate-800 text-slate-400">
                            {c.bloom.toUpperCase()}
                          </span>
                          <span className="text-[10px] font-mono font-bold text-slate-200">
                            Max {c.max_marks}m
                          </span>
                        </div>
                      </th>
                    ))}
                    <th className="p-3.5 text-center font-bold uppercase tracking-wider min-w-[110px] bg-slate-900/95">
                      Total ({maxTotal}m)
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/60">
                  {data.students.length === 0 ? (
                    <tr>
                      <td
                        colSpan={data.criteria.length + 2}
                        className="p-8 text-center text-slate-500 text-xs"
                      >
                        No students enrolled in this course for this term.
                      </td>
                    </tr>
                  ) : (
                    data.students.map((student, sIdx) => {
                      const total = getStudentTotal(student.id);
                      const totalPct = maxTotal > 0 ? (total / maxTotal) * 100 : 0;
                      return (
                        <tr key={student.id} className="hover:bg-slate-800/20 transition-colors">
                          <td className="p-3.5 border-r border-slate-800 sticky left-0 bg-slate-900/80 z-10 backdrop-blur-sm">
                            <div className="font-mono font-bold text-white flex items-center justify-between">
                              <span>{student.roll_no}</span>
                              <button
                                onClick={() => setScorecardStudentIndex(sIdx)}
                                className="text-[10px] font-semibold text-purple-400 hover:text-purple-300 opacity-60 hover:opacity-100 cursor-pointer"
                                title="Open Scorecard"
                              >
                                🔍 Review
                              </button>
                            </div>
                            <div className="text-[11px] text-slate-400">{student.name}</div>
                          </td>

                          {data.criteria.map((crit) => {
                            const val = getMark(crit.question_id, student.id);
                            const hasValue = val !== undefined && val !== null;
                            const pct = hasValue && crit.max_marks > 0 ? (val / crit.max_marks) * 100 : 0;
                            const tierBadge =
                              pct >= 85
                                ? { text: "L4 Exemplary", bg: "bg-emerald-500/15 border-emerald-500/30 text-emerald-300" }
                                : pct >= 70
                                ? { text: "L3 Proficient", bg: "bg-blue-500/15 border-blue-500/30 text-blue-300" }
                                : pct >= 50
                                ? { text: "L2 Developing", bg: "bg-amber-500/15 border-amber-500/30 text-amber-300" }
                                : hasValue
                                ? { text: "L1 Novice", bg: "bg-rose-500/15 border-rose-500/30 text-rose-300" }
                                : null;

                            return (
                              <td
                                key={crit.id}
                                onClick={() => setActiveCell({ student, criterion: crit })}
                                className="p-2.5 text-center border-r border-slate-800/60 cursor-pointer hover:bg-purple-950/20 transition-colors group"
                              >
                                {hasValue ? (
                                  <div className="flex flex-col items-center gap-1">
                                    <span className="font-mono font-bold text-sm text-white group-hover:text-purple-300">
                                      {val} <span className="text-[10px] text-slate-500">/{crit.max_marks}</span>
                                    </span>
                                    {tierBadge && (
                                      <span
                                        className={`px-1.5 py-0.5 rounded text-[9px] font-bold border ${tierBadge.bg}`}
                                      >
                                        {tierBadge.text}
                                      </span>
                                    )}
                                  </div>
                                ) : (
                                  <span className="text-slate-600 text-[11px] group-hover:text-purple-400 font-mono">
                                    + Score
                                  </span>
                                )}
                              </td>
                            );
                          })}

                          <td className="p-3 text-center bg-slate-900/40">
                            <div className="font-mono font-bold text-sm text-white">
                              {total} <span className="text-[10px] text-slate-500">/{maxTotal}</span>
                            </div>
                            <span
                              className={`text-[10px] font-mono font-bold ${
                                totalPct >= 60 ? "text-emerald-400" : "text-amber-400"
                              }`}
                            >
                              {totalPct.toFixed(1)}%
                            </span>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* Modal / Popover: Single Criterion Evaluation with 4 Performance Tiers */}
        {activeCell && (
          <div className="fixed inset-0 bg-black/75 backdrop-blur-sm z-50 flex items-center justify-center p-4">
            <div className="glass-panel max-w-xl w-full p-6 rounded-3xl border border-slate-800 shadow-2xl space-y-5">
              <div className="flex items-center justify-between border-b border-slate-800 pb-3">
                <div>
                  <span className="text-[10px] font-bold uppercase text-purple-400">
                    Evaluate Criterion • {activeCell.student.roll_no}
                  </span>
                  <h3 className="text-base font-bold text-white">{activeCell.criterion.name}</h3>
                </div>
                <button
                  onClick={() => setActiveCell(null)}
                  className="text-slate-400 hover:text-white font-bold cursor-pointer"
                >
                  ✕
                </button>
              </div>

              <div className="space-y-3">
                <p className="text-xs text-slate-400">
                  Select an objective performance level descriptor to automatically assign marks, or enter custom marks below.
                </p>

                {/* 4 Performance Level Descriptor Cards */}
                <div className="space-y-2">
                  {activeCell.criterion.performance_levels.map((lvl) => {
                    const calculatedMarks = Math.round((activeCell.criterion.max_marks * (lvl.percentage / 100)) * 10) / 10;
                    const isSelected = getMark(activeCell.criterion.question_id, activeCell.student.id) === calculatedMarks;
                    return (
                      <div
                        key={lvl.level}
                        onClick={() => {
                          handleSetScore(activeCell.criterion.question_id, activeCell.student.id, calculatedMarks);
                          setActiveCell(null);
                        }}
                        className={`p-3.5 rounded-2xl border transition-all cursor-pointer flex items-start justify-between gap-3 ${
                          isSelected
                            ? "bg-purple-600/20 border-purple-500 shadow-md shadow-purple-600/20"
                            : "bg-slate-950 border-slate-800 hover:border-purple-500/50 hover:bg-slate-900"
                        }`}
                      >
                        <div className="space-y-1">
                          <div className="flex items-center gap-2">
                            <span
                              className={`text-[10px] font-bold px-2 py-0.5 rounded-full uppercase ${
                                lvl.level === 4
                                  ? "bg-emerald-500/20 text-emerald-300 border border-emerald-500/30"
                                  : lvl.level === 3
                                  ? "bg-blue-500/20 text-blue-300 border border-blue-500/30"
                                  : lvl.level === 2
                                  ? "bg-amber-500/20 text-amber-300 border border-amber-500/30"
                                  : "bg-rose-500/20 text-rose-300 border border-rose-500/30"
                              }`}
                            >
                              Level {lvl.level}: {lvl.title} ({lvl.percentage}%)
                            </span>
                          </div>
                          <p className="text-xs text-slate-300 leading-relaxed">{lvl.description}</p>
                        </div>
                        <div className="font-mono font-bold text-sm text-purple-300 shrink-0">
                          {calculatedMarks}m
                        </div>
                      </div>
                    );
                  })}
                </div>

                {/* Custom Marks Input */}
                <div className="p-3 rounded-2xl bg-slate-950 border border-slate-800 flex items-center justify-between">
                  <span className="text-xs text-slate-400">Or fine-tune custom numerical marks:</span>
                  <div className="flex items-center gap-2">
                    <input
                      type="number"
                      min={0}
                      max={activeCell.criterion.max_marks}
                      step={0.5}
                      defaultValue={getMark(activeCell.criterion.question_id, activeCell.student.id) ?? ""}
                      onBlur={(e) => {
                        const val = Number(e.target.value);
                        if (!isNaN(val)) {
                          handleSetScore(activeCell.criterion.question_id, activeCell.student.id, val);
                        }
                      }}
                      className="w-20 px-3 py-1.5 rounded-xl bg-slate-900 border border-slate-700 text-xs font-mono font-bold text-white text-center focus:outline-none focus:border-purple-500"
                    />
                    <span className="text-xs text-slate-500 font-mono">/ {activeCell.criterion.max_marks}</span>
                  </div>
                </div>
              </div>

              <div className="flex justify-end pt-2">
                <button
                  onClick={() => setActiveCell(null)}
                  className="px-4 py-2 rounded-xl text-xs font-semibold bg-slate-900 border border-slate-800 text-slate-300 hover:text-white cursor-pointer"
                >
                  Close
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Modal: Full Student Scorecard for Live Viva / Presentation Defense */}
        {currentStudent && data && (
          <div className="fixed inset-0 bg-black/80 backdrop-blur-md z-50 flex items-center justify-center p-4">
            <div className="glass-panel max-w-3xl w-full p-6 rounded-3xl border border-slate-800 shadow-2xl space-y-5 max-h-[90vh] overflow-y-auto">
              <div className="flex items-center justify-between border-b border-slate-800 pb-3">
                <div className="flex items-center gap-3">
                  <div className="h-10 w-10 rounded-xl bg-purple-600/20 border border-purple-500/30 flex items-center justify-center font-bold text-lg text-purple-300">
                    🎓
                  </div>
                  <div>
                    <h3 className="text-base font-bold text-white">{currentStudent.name}</h3>
                    <span className="text-xs font-mono text-purple-400">Roll No: {currentStudent.roll_no}</span>
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    disabled={scorecardStudentIndex! <= 0}
                    onClick={() => setScorecardStudentIndex(scorecardStudentIndex! - 1)}
                    className="px-3 py-1.5 rounded-xl bg-slate-900 border border-slate-800 text-xs font-bold disabled:opacity-30 cursor-pointer"
                  >
                    ← Previous
                  </button>
                  <span className="text-[11px] font-mono text-slate-400">
                    {scorecardStudentIndex! + 1} of {data.students.length}
                  </span>
                  <button
                    disabled={scorecardStudentIndex! >= data.students.length - 1}
                    onClick={() => setScorecardStudentIndex(scorecardStudentIndex! + 1)}
                    className="px-3 py-1.5 rounded-xl bg-slate-900 border border-slate-800 text-xs font-bold disabled:opacity-30 cursor-pointer"
                  >
                    Next →
                  </button>
                  <button
                    onClick={() => setScorecardStudentIndex(null)}
                    className="ml-2 text-slate-400 hover:text-white font-bold cursor-pointer"
                  >
                    ✕
                  </button>
                </div>
              </div>

              {/* Total Score Meter */}
              <div className="p-4 rounded-2xl bg-slate-950 border border-slate-800 flex items-center justify-between">
                <div>
                  <span className="text-xs text-slate-400">Total Scored by Student:</span>
                  <div className="text-2xl font-extrabold text-white font-mono mt-0.5">
                    {getStudentTotal(currentStudent.id)} <span className="text-xs text-slate-500">/ {maxTotal}m</span>
                  </div>
                </div>
                <div className="text-right">
                  <span className="text-xs text-slate-400">Clearance Status:</span>
                  <div
                    className={`text-sm font-bold font-mono mt-0.5 ${
                      maxTotal > 0 && (getStudentTotal(currentStudent.id) / maxTotal) >= 0.6
                        ? "text-emerald-400"
                        : "text-amber-400"
                    }`}
                  >
                    {maxTotal > 0 ? ((getStudentTotal(currentStudent.id) / maxTotal) * 100).toFixed(1) : 0}% (Target ≥60%)
                  </div>
                </div>
              </div>

              {/* Criteria Evaluation List */}
              <div className="space-y-4">
                {data.criteria.map((c) => {
                  const currentMark = getMark(c.question_id, currentStudent.id);
                  return (
                    <div key={c.id} className="p-4 rounded-2xl bg-slate-950 border border-slate-800 space-y-3">
                      <div className="flex items-center justify-between">
                        <div>
                          <strong className="text-sm text-white">{c.name}</strong>
                          <span className="text-xs font-mono text-purple-400 ml-2">({c.co_code} • {c.bloom.toUpperCase()})</span>
                        </div>
                        <div className="font-mono font-bold text-sm text-purple-300">
                          {currentMark ?? 0} / {c.max_marks}m
                        </div>
                      </div>

                      {/* 4 Tiers */}
                      <div className="grid grid-cols-1 sm:grid-cols-4 gap-2">
                        {c.performance_levels.map((lvl) => {
                          const targetScore = Math.round((c.max_marks * (lvl.percentage / 100)) * 10) / 10;
                          const isPicked = currentMark === targetScore;
                          return (
                            <button
                              type="button"
                              key={lvl.level}
                              onClick={() => handleSetScore(c.question_id, currentStudent.id, targetScore)}
                              className={`p-2.5 rounded-xl border text-left text-xs transition-all cursor-pointer flex flex-col justify-between ${
                                isPicked
                                  ? "bg-purple-600/30 border-purple-500 shadow-md"
                                  : "bg-slate-900 border-slate-800 hover:border-slate-700"
                              }`}
                            >
                              <div>
                                <span className="font-bold text-[10px] uppercase block text-purple-300">
                                  L{lvl.level} {lvl.title}
                                </span>
                                <span className="text-[10px] text-slate-400 line-clamp-2 mt-0.5">
                                  {lvl.description}
                                </span>
                              </div>
                              <span className="font-mono font-bold text-xs text-white pt-2 block text-right">
                                {targetScore}m
                              </span>
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  );
                })}
              </div>

              <div className="flex justify-end pt-2 border-t border-slate-800">
                <button
                  onClick={() => setScorecardStudentIndex(null)}
                  className="px-5 py-2 rounded-xl text-xs font-bold bg-purple-600 text-white hover:bg-purple-500"
                >
                  Done Grading
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
