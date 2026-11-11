"use client";

import { useEffect, useState } from "react";
import { api } from "@/lib/api";

interface AtRiskStudent {
  student_id: number;
  roll_no: string;
  name: string;
  overall_pct: number;
  bloom_scores: Record<string, number>;
  weak_bloom_levels: string[];
}

interface HeatmapData {
  course_id: number;
  course_code: string;
  course_title: string;
  total_students: number;
  at_risk_count: number;
  at_risk_students: AtRiskStudent[];
  bloom_averages: Record<string, number>;
}

interface RemediationPlan {
  course_id: number;
  provider: string;
  teacher_action_plan: string[];
  student_study_topics: string[];
  student_practice_questions: { bloom?: string; question: string }[];
}

interface StudentProgress {
  student_id: number;
  roll_no: string;
  name: string;
  terms: {
    term: string;
    average_score_pct: number;
    courses: { course_id: number; course_code: string; course_title: string; score_pct: number }[];
  }[];
}

export default function RemediationPage() {
  const [regulations, setRegulations] = useState<{ id: number; code: string; year: number }[]>([]);
  const [regId, setRegId] = useState<number>(1);
  const [courses, setCourses] = useState<{ id: number; code: string; title: string }[]>([]);
  const [selectedCourseId, setSelectedCourseId] = useState<number | null>(null);

  const [heatmap, setHeatmap] = useState<HeatmapData | null>(null);
  const [remediation, setRemediation] = useState<RemediationPlan | null>(null);
  const [loadingConfig, setLoadingConfig] = useState(true);
  const [loadingHeatmap, setLoadingHeatmap] = useState(false);
  const [generatingAi, setGeneratingAi] = useState(false);
  const [activeTab, setActiveTab] = useState<"teacher" | "student">("teacher");

  // Cross-Semester Progress State
  const [searchStudentId, setSearchStudentId] = useState<string>("");
  const [studentProgress, setStudentProgress] = useState<StudentProgress | null>(null);
  const [loadingProgress, setLoadingProgress] = useState(false);

  const [error, setError] = useState("");

  useEffect(() => {
    setLoadingConfig(true);
    api.listRegulations()
      .then((regs) => {
        setRegulations(regs);
        if (regs.length > 0) {
          setRegId(regs[0].id);
        } else {
          setLoadingConfig(false);
        }
      })
      .catch(() => {
        setLoadingConfig(false);
      });
  }, []);

  useEffect(() => {
    if (regId) {
      loadCourses(regId);
    }
  }, [regId]);

  async function loadCourses(rId: number) {
    try {
      const data = await api.listCourses(rId);
      setCourses(data);
      if (data.length > 0) {
        setSelectedCourseId(data[0].id);
        await fetchHeatmap(data[0].id);
      } else {
        setCourses([]);
        setSelectedCourseId(null);
        setHeatmap(null);
      }
    } catch {
      setError("Failed to load courses. Please select a valid regulation.");
    } finally {
      setLoadingConfig(false);
    }
  }

  async function fetchHeatmap(courseId: number) {
    setLoadingHeatmap(true);
    setError("");
    setRemediation(null);
    try {
      const data = await api.getHeatmap(courseId);
      setHeatmap(data);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Failed to load heatmap data");
    } finally {
      setLoadingHeatmap(false);
    }
  }

  async function handleGenerateRemediation() {
    if (!selectedCourseId) return;
    setGeneratingAi(true);
    setError("");
    try {
      const data = await api.generateRemediation(selectedCourseId);
      setRemediation(data);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Failed to generate AI remediation suggestions");
    } finally {
      setGeneratingAi(false);
    }
  }

  async function handleSearchProgress(e: React.FormEvent) {
    e.preventDefault();
    if (!searchStudentId) return;
    setLoadingProgress(true);
    setStudentProgress(null);
    setError("");
    try {
      const data = await api.getStudentProgress(parseInt(searchStudentId, 10));
      setStudentProgress(data);
    } catch {
      setError("Student progress not found. Please check the Student ID.");
    } finally {
      setLoadingProgress(false);
    }
  }

  const bloomColorMap: Record<string, string> = {
    K1: "bg-[#0D6EFD]/10 text-[#0D6EFD] border-blue-500/30",
    K2: "bg-[#00CCCD]/15 text-[#008e90] border-cyan-500/30",
    K3: "bg-[#423A8E]/10 text-[#423A8E] border-[#423A8E]/30",
    K4: "bg-[#423A8E]/10 text-[#423A8E] border-[#423A8E]/30",
    K5: "bg-pink-500/15 text-pink-700 border-pink-500/30",
    K6: "bg-amber-500/15 text-amber-700 border-amber-500/30",
  };

  const bloomDescMap: Record<string, string> = {
    K1: "Remember",
    K2: "Understand",
    K3: "Apply",
    K4: "Analyze",
    K5: "Evaluate",
    K6: "Create",
  };

  return (
    <div className="min-h-screen bg-[#f4f6fa] text-slate-800 p-6 md:p-10 relative overflow-hidden space-y-8">
      {/* Ambient Lighting */}
      <div className="glow-effect top-10 right-1/4 !bg-[radial-gradient(circle,rgba(168,85,247,0.18)_0%,rgba(0,0,0,0)_70%)]"></div>
      <div className="glow-effect bottom-20 left-10 !bg-[radial-gradient(circle,rgba(6,182,212,0.18)_0%,rgba(0,0,0,0)_70%)]"></div>

      <div className="max-w-7xl mx-auto space-y-8 relative z-10">
        {/* Header */}
        <header className="flex flex-col md:flex-row md:items-center justify-between gap-4 glass-panel p-6 rounded-3xl border border-slate-200">
          <div className="flex items-center gap-4">
            <div className="h-12 w-12 rounded-2xl bg-gradient-to-tr from-pink-500 via-purple-600 to-indigo-600 flex items-center justify-center font-bold text-2xl text-white shadow-lg shadow-purple-600/30">
              🤖
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h1 className="text-2xl font-extrabold text-[#1e2432] tracking-tight">AI Diagnostics & Student Remediation</h1>
                <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider bg-[#423A8E]/10 border border-[#423A8E]/30 text-[#423A8E]">
                  Phase 2 AI Active
                </span>
              </div>
              <p className="text-xs text-slate-500 mt-0.5">
                Question-Level Failure Heatmaps (&lt;40% score), Dual-View Action Plans, and Cross-Semester Progress Tracking
              </p>
            </div>
          </div>

          {/* Regulation & Course Selector */}
          <div className="flex items-center gap-3">
            {regulations.length > 0 && (
              <div>
                <label className="block text-[10px] font-semibold text-slate-500 uppercase tracking-wider mb-1">Select Regulation</label>
                <select
                  value={regId}
                  onChange={(e) => setRegId(Number(e.target.value))}
                  className="px-4 py-1.5 rounded-xl bg-slate-50 border border-slate-300 text-xs text-[#1e2432] focus:border-[#423A8E] min-w-[150px]"
                >
                  {regulations.map((r) => (
                    <option key={r.id} value={r.id}>
                      {r.code} ({r.year})
                    </option>
                  ))}
                </select>
              </div>
            )}

            <div>
              <label className="block text-[10px] font-semibold text-slate-500 uppercase tracking-wider mb-1">Target Course</label>
              <select
                value={selectedCourseId ?? ""}
                onChange={(e) => {
                  const id = parseInt(e.target.value, 10);
                  setSelectedCourseId(id);
                  fetchHeatmap(id);
                }}
                className="px-4 py-1.5 rounded-xl bg-slate-50 border border-slate-300 text-xs text-[#1e2432] focus:border-[#423A8E]"
              >
                {courses.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.code} - {c.title}
                  </option>
                ))}
              </select>
            </div>
          </div>
        </header>

        {error && (
          <div className="p-4 rounded-2xl bg-[#DC3545]/10 border border-[#DC3545]/30 text-[#DC3545] text-sm font-medium">
            {error}
          </div>
        )}

        {/* Section 2.1 — Question-Level Failure Heatmap */}
        <div className="space-y-6">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-xl font-bold text-[#1e2432]">2.1 Question-Level Failure Heatmap (&lt;40% Score)</h2>
              <p className="text-xs text-slate-500">Bloom Taxonomy score breakdown for at-risk student cohorts</p>
            </div>

            {selectedCourseId && (
              <button
                onClick={handleGenerateRemediation}
                disabled={generatingAi}
                className="px-5 py-2.5 rounded-xl text-xs font-semibold bg-gradient-to-r from-purple-600 via-indigo-600 to-pink-600 text-white hover:opacity-95 shadow-lg shadow-purple-600/30 transition-all disabled:opacity-50 active:scale-95 flex items-center gap-2"
              >
                {generatingAi ? "Generating AI Plan..." : "✨ Auto-Generate AI Remediation Plan"}
              </button>
            )}
          </div>

          {loadingConfig || loadingHeatmap ? (
            <div className="glass-panel p-12 text-center text-slate-500 text-sm rounded-3xl animate-pulse space-y-4">
              <div className="h-4 bg-slate-100 rounded-full w-2/3 mx-auto"></div>
              <div className="h-4 bg-slate-100 rounded-full w-1/2 mx-auto"></div>
              <div className="pt-2 text-xs text-[#423A8E] font-bold uppercase tracking-wider">Analyzing Bloom Taxonomy Performance...</div>
            </div>
          ) : !heatmap ? (
            <div className="glass-panel p-12 text-center text-slate-550 text-sm rounded-3xl">
              No course selected or no assessment data available.
            </div>
          ) : (
            <div className="space-y-6">
              {/* Cohort Bloom Taxonomy Overview Metrics */}
              <div className="grid grid-cols-2 md:grid-cols-6 gap-4">
                {["K1", "K2", "K3", "K4", "K5", "K6"].map((bloomKey) => {
                  const avg = heatmap.bloom_averages[bloomKey] ?? heatmap.bloom_averages[bloomKey.toLowerCase()] ?? 100.0;
                  const isLow = avg < 50.0;
                  return (
                    <div key={bloomKey} className="glass-card p-4 rounded-2xl border border-slate-200 text-center flex flex-col justify-between min-h-[110px]">
                      <div>
                        <span className={`px-2.5 py-0.5 text-[9px] font-bold rounded-full border block w-max mx-auto mb-1 ${bloomColorMap[bloomKey]}`}>
                          {bloomKey}
                        </span>
                        <span className="text-[9px] text-slate-500 font-bold uppercase tracking-wider block">
                          {bloomDescMap[bloomKey]}
                        </span>
                      </div>
                      <h4 className={`text-xl font-extrabold my-1 ${isLow ? "text-[#DC3545]" : "text-[#198754]"}`}>
                        {avg}%
                      </h4>
                      <p className="text-[9px] text-slate-500">Cohort Average</p>
                    </div>
                  );
                })}
              </div>

              {/* At-Risk Students Heatmap Table */}
              <div className="glass-panel p-6 rounded-3xl border border-slate-200">
                <div className="flex items-center justify-between mb-4">
                  <h3 className="text-sm font-bold text-[#1e2432]">At-Risk Students ({heatmap.at_risk_count} / {heatmap.total_students})</h3>
                  <span className="text-xs text-[#DC3545] font-semibold bg-[#DC3545]/10 px-3 py-1 rounded-full border border-[#DC3545]/30">
                    Flagged: Overall &lt;40% or Bloom Deficit
                  </span>
                </div>

                {heatmap.at_risk_students.length === 0 ? (
                  <div className="text-center py-8 text-[#198754] text-sm font-medium">
                    🎉 Great news! No students currently fall below the 40% failure threshold for this course.
                  </div>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-sm">
                      <thead>
                        <tr className="border-b border-slate-200 text-slate-500 text-xs font-semibold uppercase tracking-wider">
                          <th className="py-3 px-4">Roll No</th>
                          <th className="py-3 px-4">Student Name</th>
                          <th className="py-3 px-4">Overall Score %</th>
                          <th className="py-3 px-4">Weak Bloom Deficits</th>
                          <th className="py-3 px-4 text-right">Actions</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-200">
                        {heatmap.at_risk_students.map((s) => (
                          <tr key={s.student_id} className="hover:bg-slate-100 transition-colors">
                            <td className="py-3 px-4 font-mono text-xs text-[#423A8E] font-bold">{s.roll_no}</td>
                            <td className="py-3 px-4 font-semibold text-[#1e2432]">{s.name}</td>
                            <td className="py-3 px-4">
                              <span className={`font-bold ${s.overall_pct < 40 ? "text-[#DC3545]" : "text-amber-700"}`}>
                                {s.overall_pct}%
                              </span>
                            </td>
                            <td className="py-3 px-4">
                              <div className="flex flex-wrap gap-1.5">
                                {s.weak_bloom_levels.map((b) => (
                                  <span key={b} className={`px-2 py-0.5 text-[10px] font-bold rounded-full border ${bloomColorMap[b.toUpperCase()] || "bg-[#DC3545]/10 text-[#DC3545]"}`}>
                                    {b.toUpperCase()} Deficit
                                  </span>
                                ))}
                              </div>
                            </td>
                            <td className="py-3 px-4 text-right">
                              <button
                                onClick={() => {
                                  setSearchStudentId(s.student_id.toString());
                                  api.getStudentProgress(s.student_id).then((data) => {
                                    setStudentProgress(data);
                                    setTimeout(() => {
                                      window.scrollTo({ top: document.body.scrollHeight, behavior: "smooth" });
                                    }, 100);
                                  });
                                }}
                                className="px-3 py-1 rounded-lg text-xs font-semibold bg-slate-100 hover:bg-slate-200 text-slate-700 border border-slate-300"
                              >
                                View Progress ➔
                              </button>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            </div>
          )}
        </div>

        {/* Section 2.2 — Dual-View AI Remediation Suggestions */}
        {remediation && (
          <div className="glass-panel p-8 rounded-3xl border border-[#423A8E]/30 space-y-6">
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-slate-200 pb-4">
              <div>
                <div className="flex items-center gap-2">
                  <h2 className="text-xl font-bold text-[#1e2432]">2.2 AI Remediation Action Plan</h2>
                  <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider bg-[#423A8E]/10 text-[#423A8E] border border-[#423A8E]/30">
                    Provider: {remediation.provider}
                  </span>
                </div>
                <p className="text-xs text-slate-500">Auto-generated recommendations tailored for teachers and students</p>
              </div>

              {/* Dual View Selector Tabs */}
              <div className="flex bg-slate-50 p-1.5 rounded-2xl border border-slate-200">
                <button
                  onClick={() => setActiveTab("teacher")}
                  className={`px-4 py-2 rounded-xl text-xs font-bold transition-all ${
                    activeTab === "teacher"
                      ? "bg-gradient-to-r from-purple-600 to-indigo-600 text-white shadow-md"
                      : "text-slate-500 hover:text-[#1e2432]"
                  }`}
                >
                  👩‍🏫 Teacher View (Action Plan)
                </button>
                <button
                  onClick={() => setActiveTab("student")}
                  className={`px-4 py-2 rounded-xl text-xs font-bold transition-all ${
                    activeTab === "student"
                      ? "bg-gradient-to-r from-purple-600 to-indigo-600 text-white shadow-md"
                      : "text-slate-500 hover:text-[#1e2432]"
                  }`}
                >
                  🎓 Student View (Study & Practice)
                </button>
              </div>
            </div>

            {/* Tab 1: Teacher View */}
            {activeTab === "teacher" && (
              <div className="space-y-4">
                <h3 className="text-sm font-bold text-[#423A8E]">Remedial Teaching Action Plan</h3>
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                  {remediation.teacher_action_plan.map((action, idx) => (
                    <div key={idx} className="glass-card p-5 rounded-2xl border border-[#423A8E]/30 flex gap-3 items-start">
                      <div className="w-8 h-8 rounded-xl bg-[#423A8E]/10 text-[#423A8E] font-bold flex items-center justify-center shrink-0">
                        {idx + 1}
                      </div>
                      <p className="text-xs text-slate-800 leading-relaxed">{action}</p>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Tab 2: Student View */}
            {activeTab === "student" && (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                <div className="glass-card p-6 rounded-2xl border border-slate-200 space-y-3">
                  <h3 className="text-sm font-bold text-[#008e90]">Suggested Review Topics</h3>
                  <ul className="space-y-2">
                    {remediation.student_study_topics.map((topic, idx) => (
                      <li key={idx} className="text-xs text-slate-700 flex items-center gap-2">
                        <span className="w-2 h-2 rounded-full bg-cyan-400"></span>
                        {topic}
                      </li>
                    ))}
                  </ul>
                </div>

                <div className="glass-card p-6 rounded-2xl border border-slate-200 space-y-3">
                  <h3 className="text-sm font-bold text-pink-700">Sample Practice Questions</h3>
                  <div className="space-y-3">
                    {remediation.student_practice_questions.map((q, idx) => (
                      <div key={idx} className="p-3 rounded-xl bg-slate-50 border border-slate-200 text-xs space-y-1">
                        {q.bloom && (
                          <span className={`px-2 py-0.5 text-[9px] font-bold rounded-full border ${bloomColorMap[q.bloom] || "bg-[#423A8E]/10 text-[#423A8E]"}`}>
                            {q.bloom}
                          </span>
                        )}
                        <p className="text-slate-800 mt-1">{q.question}</p>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            )}
          </div>
        )}

        {/* Section 2.3 — Cross-Semester Progress Tracking */}
        <div className="glass-panel p-8 rounded-3xl border border-slate-200 space-y-6">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div>
              <h2 className="text-xl font-bold text-[#1e2432]">2.3 Cross-Semester Progress Tracking (Sem 1 ➔ Sem 2)</h2>
              <p className="text-xs text-slate-500">Track student improvement across terms to measure remediation effectiveness</p>
            </div>

            <form onSubmit={handleSearchProgress} className="flex items-center gap-2">
              <input
                type="number"
                placeholder="Enter Student ID"
                value={searchStudentId}
                onChange={(e) => setSearchStudentId(e.target.value)}
                className="w-44 px-4 py-2 rounded-xl bg-slate-50 border border-slate-300 text-xs text-[#1e2432] focus:border-[#423A8E]"
              />
              <button
                type="submit"
                disabled={loadingProgress}
                className="px-4 py-2 rounded-xl text-xs font-semibold bg-slate-100 hover:bg-slate-200 text-slate-800 border border-slate-300 font-bold"
              >
                {loadingProgress ? "Searching..." : "Track Progress"}
              </button>
              {(studentProgress || error || searchStudentId) && (
                <button
                  type="button"
                  onClick={() => {
                    setStudentProgress(null);
                    setSearchStudentId("");
                    setError("");
                  }}
                  className="px-4 py-2 rounded-xl text-xs font-semibold bg-[#DC3545]/10 border border-[#DC3545]/30 text-[#DC3545] hover:bg-rose-500/25 transition-all font-bold"
                >
                  Clear
                </button>
              )}
            </form>
          </div>

          {studentProgress && (
            <div className="glass-card p-6 rounded-2xl border border-slate-200 space-y-4">
              <div className="flex items-center justify-between border-b border-slate-200 pb-3">
                <div>
                  <h3 className="text-base font-bold text-[#1e2432]">{studentProgress.name}</h3>
                  <p className="text-xs text-slate-500 font-mono">Roll No: {studentProgress.roll_no} | Student ID: #{studentProgress.student_id}</p>
                </div>
              </div>

              {studentProgress.terms.length === 0 ? (
                <div className="text-center py-6 text-slate-500 text-xs">
                  No historical term records found for this student.
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                  {studentProgress.terms.map((t, idx) => (
                    <div key={idx} className="p-4 rounded-2xl bg-slate-50 border border-slate-200 space-y-2">
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-bold text-[#423A8E]">{t.term}</span>
                        <span className="text-sm font-extrabold text-[#198754]">{t.average_score_pct}% Avg</span>
                      </div>

                      <div className="space-y-1 pt-2">
                        {t.courses.map((c) => (
                          <div key={c.course_id} className="flex justify-between text-[11px] text-slate-500">
                            <span>{c.course_code}</span>
                            <span className="font-semibold text-slate-800">{c.score_pct}%</span>
                          </div>
                        ))}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
