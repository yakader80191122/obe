"use client";

import { use, useEffect, useState } from "react";
import Link from "next/link";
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

type CourseFileSummary = {
  course_id: number;
  course_code: string;
  course_title: string;
  credits: number;
  semester: number;
  co_count: number;
  po_maps_count: number;
  assessment_count: number;
  marks_count: number;
  cqi_count: number;
  bos_count: number;
  notes_count: number;
  checklist: {
    syllabus: boolean;
    cos: boolean;
    matrices: boolean;
    assessments: boolean;
    marksheets: boolean;
    attainment: boolean;
    sample_scripts: boolean;
    cqi_and_notes: boolean;
  };
  is_audit_ready: boolean;
};

export default function CourseFilePage({
  params: paramsPromise,
}: {
  params: Promise<{ id: string }>;
}) {
  const params = use(paramsPromise);
  const courseId = Number(params.id);

  const [course, setCourse] = useState<Course | null>(null);
  const [summary, setSummary] = useState<CourseFileSummary | null>(null);
  const [term, setTerm] = useState("2026-ODD");
  const [loading, setLoading] = useState(true);
  const [downloading, setDownloading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    loadData();
  }, [courseId, term]);

  async function loadData() {
    setLoading(true);
    setError(null);
    try {
      const c = await api.getCourse(courseId);
      setCourse(c);

      const s = await api.getCourseFileSummary(courseId, term).catch(() => null);
      setSummary(s);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Failed to load course file details");
    } finally {
      setLoading(false);
    }
  }

  function handleDownload() {
    setDownloading(true);
    try {
      const url = api.courseFileZipUrl(courseId, term);
      const link = document.createElement("a");
      link.href = url;
      link.setAttribute("download", `CourseFile_${course?.code || "Course"}_${term}.zip`);
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
    } catch (err) {
      alert("Failed to initiate download");
    } finally {
      setTimeout(() => setDownloading(false), 2000);
    }
  }

  const checklistItems = [
    {
      key: "syllabus",
      title: "01. Syllabus & Course Specification",
      desc: "Course prerequisites, textbooks, weekly lecture plan, and objectives",
      ok: summary?.checklist.syllabus ?? true,
    },
    {
      key: "cos",
      title: "02. Course Outcomes (COs) & Bloom Taxonomy",
      desc: `${summary?.co_count ?? 0} COs defined with cognitive levels (K1–K6)`,
      ok: summary?.checklist.cos ?? false,
    },
    {
      key: "matrices",
      title: "03. CO-PO & CO-PSO Articulation Matrices",
      desc: `${summary?.po_maps_count ?? 0} mapping entries with correlation weights (1–3)`,
      ok: summary?.checklist.matrices ?? false,
    },
    {
      key: "assessments",
      title: "04. Assessments & Question Paper Blueprints",
      desc: `${summary?.assessment_count ?? 0} tests/exams with CO-mapped question papers`,
      ok: summary?.checklist.assessments ?? false,
    },
    {
      key: "marksheets",
      title: "05. Student Marksheets & Grade Records",
      desc: `${summary?.marks_count ?? 0} student question score entries recorded`,
      ok: summary?.checklist.marksheets ?? false,
    },
    {
      key: "attainment",
      title: "06. Direct Outcome Attainment & Gap Analysis",
      desc: "Blended internal and external direct attainment math",
      ok: summary?.checklist.attainment ?? false,
    },
    {
      key: "sample_scripts",
      title: "07. Sample Answer Scripts Performance Distribution",
      desc: "High (top 10%), Median, and Low (remediation) evaluation profiles",
      ok: summary?.checklist.sample_scripts ?? false,
    },
    {
      key: "cqi_and_notes",
      title: "08. CQI Action Plan, BoS Log & Faculty Notes",
      desc: `${summary?.cqi_count ?? 0} CQI gaps, ${summary?.bos_count ?? 0} BoS revisions, ${summary?.notes_count ?? 0} faculty notes`,
      ok: summary?.checklist.cqi_and_notes ?? false,
    },
  ];

  return (
    <div className="min-h-screen bg-[#f4f6fa] text-slate-800 p-6 md:p-10 relative overflow-hidden space-y-8">
      {/* Ambient Glow */}
      <div className="glow-effect top-10 left-1/3 !bg-[radial-gradient(circle,rgba(99,102,241,0.18)_0%,rgba(0,0,0,0)_70%)]"></div>

      <div className="max-w-6xl mx-auto space-y-6 relative z-10">
        {/* Navigation Breadcrumb */}
        <div className="flex items-center gap-2 text-xs text-slate-500">
          <Link href="/courses" className="hover:text-[#423A8E] transition-colors">
            ← Courses Catalog
          </Link>
          <span>/</span>
          <span className="text-[#1e2432] font-mono">{course?.code || "Course"}</span>
          <span>/</span>
          <span className="text-[#423A8E]">Course File Package</span>
        </div>

        {/* Top Header Card */}
        <header className="glass-panel p-6 rounded-3xl border border-slate-200 flex flex-col md:flex-row md:items-center justify-between gap-4 shadow-2xl">
          <div className="flex items-center gap-4">
            <div className="h-14 w-14 rounded-2xl bg-gradient-to-tr from-indigo-600 via-purple-600 to-pink-600 flex items-center justify-center font-bold text-3xl text-white shadow-lg shadow-purple-600/30">
              📦
            </div>
            <div>
              <div className="flex items-center gap-2.5">
                <h1 className="text-2xl font-extrabold text-[#1e2432] tracking-tight">
                  Auto-Generated Course File Package
                </h1>
                {summary?.is_audit_ready ? (
                  <span className="px-2.5 py-0.5 rounded-full text-[10px] font-extrabold uppercase bg-[#198754]/10 border border-[#198754]/30 text-[#198754]">
                    ✓ Audit Ready
                  </span>
                ) : (
                  <span className="px-2.5 py-0.5 rounded-full text-[10px] font-extrabold uppercase bg-amber-500/15 border border-amber-500/30 text-amber-700">
                    ⚠️ Incomplete
                  </span>
                )}
              </div>
              <p className="text-xs text-slate-500 mt-0.5">
                Single-click compilation of complete Course File ZIP bundle for NBA / NAAC audit binders
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <select
              value={term}
              onChange={(e) => setTerm(e.target.value)}
              className="bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-xs text-[#1e2432] font-mono"
            >
              <option value="2026-ODD">2026 - ODD Term</option>
              <option value="2026-EVEN">2026 - EVEN Term</option>
              <option value="2025-ODD">2025 - ODD Term</option>
              <option value="2025-EVEN">2025 - EVEN Term</option>
            </select>

            <button
              onClick={handleDownload}
              disabled={downloading || loading}
              className="px-5 py-2.5 rounded-xl text-xs font-extrabold bg-gradient-to-r from-purple-600 via-indigo-600 to-blue-600 text-white shadow-lg shadow-purple-600/30 hover:opacity-95 active:scale-95 transition-all disabled:opacity-50 flex items-center gap-2"
            >
              <span>{downloading ? "⏳" : "📥"}</span>
              <span>{downloading ? "Packaging ZIP..." : "Download Course File ZIP"}</span>
            </button>
          </div>
        </header>

        {error && (
          <div className="p-4 rounded-2xl bg-[#DC3545]/10 border border-[#DC3545]/30 text-[#DC3545] text-xs font-bold">
            {error}
          </div>
        )}

        {/* Course Meta Banner */}
        {course && (
          <div className="glass-card p-5 rounded-2xl border border-slate-200 grid grid-cols-2 sm:grid-cols-4 gap-4 text-xs">
            <div>
              <p className="text-[10px] uppercase font-bold text-slate-500">Course Code</p>
              <p className="font-mono font-extrabold text-[#423A8E] text-sm">{course.code}</p>
            </div>
            <div>
              <p className="text-[10px] uppercase font-bold text-slate-500">Title</p>
              <p className="font-bold text-[#1e2432] truncate">{course.title}</p>
            </div>
            <div>
              <p className="text-[10px] uppercase font-bold text-slate-500">Semester / Year</p>
              <p className="font-semibold text-slate-700">
                Semester {course.semester} ({Math.ceil(course.semester / 2)} Year)
              </p>
            </div>
            <div>
              <p className="text-[10px] uppercase font-bold text-slate-500">Credits / Category</p>
              <p className="font-semibold text-slate-700">
                {course.credits} Credits • {course.part.replace("_", " ").toUpperCase()}
              </p>
            </div>
          </div>
        )}

        {/* Audit Readiness Checklist */}
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-base font-bold text-[#1e2432]">NBA Criterion 2 & 3 Compliance Checklist</h2>
              <p className="text-xs text-slate-500">
                All 8 essential components compiled automatically into your binder archive
              </p>
            </div>

            <button
              onClick={handleDownload}
              disabled={downloading}
              className="text-xs font-bold text-[#423A8E] hover:text-[#423A8E] flex items-center gap-1"
            >
              <span>Single-Click Export ➔</span>
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {checklistItems.map((item, idx) => (
              <div
                key={idx}
                className="glass-card p-5 rounded-2xl border border-slate-200 flex items-start gap-3.5"
              >
                <div
                  className={`w-7 h-7 rounded-xl flex items-center justify-center shrink-0 text-xs font-bold ${
                    item.ok
                      ? "bg-[#198754]/10 text-[#198754] border border-[#198754]/30"
                      : "bg-amber-500/20 text-amber-700 border border-amber-500/30"
                  }`}
                >
                  {item.ok ? "✓" : "!"}
                </div>

                <div className="space-y-1 min-w-0">
                  <div className="flex items-center gap-2">
                    <h4 className="text-xs font-bold text-[#1e2432] truncate">{item.title}</h4>
                  </div>
                  <p className="text-[11px] text-slate-500 leading-relaxed">{item.desc}</p>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Package Architecture Breakdown Card */}
        <div className="glass-panel p-6 rounded-3xl border border-slate-200 space-y-4">
          <h3 className="text-sm font-bold text-[#1e2432] flex items-center gap-2">
            <span>📁</span> Compiled Folder Architecture Inside ZIP
          </h3>

          <div className="p-4 rounded-2xl bg-white font-mono text-[11px] text-slate-700 leading-relaxed overflow-x-auto border border-slate-200">
            <p className="text-[#423A8E] font-bold">CourseFile_{course?.code || "CS101"}_{term}/</p>
            <p className="pl-4 text-slate-500">├── 00_COURSE_FILE_INDEX_AND_AUDIT_COMPLIANCE.md</p>
            <p className="pl-4 text-slate-500">├── 01_Syllabus_and_Course_Overview/</p>
            <p className="pl-8 text-slate-500">└── Course_Information.md</p>
            <p className="pl-4 text-slate-500">├── 02_Course_Outcomes_and_Bloom_Taxonomy/</p>
            <p className="pl-8 text-slate-500">├── Course_Outcomes_Catalog.csv</p>
            <p className="pl-8 text-slate-500">└── CO_Bloom_Summary.md</p>
            <p className="pl-4 text-slate-500">├── 03_Articulation_Matrices/</p>
            <p className="pl-8 text-slate-500">├── CO_PO_Articulation_Matrix.csv</p>
            <p className="pl-8 text-slate-500">├── CO_PSO_Articulation_Matrix.csv</p>
            <p className="pl-8 text-slate-500">└── Articulation_Matrix_Summary.md</p>
            <p className="pl-4 text-slate-500">├── 04_Assessments_and_Question_Papers/</p>
            <p className="pl-8 text-slate-500">├── Assessments_Summary.csv</p>
            <p className="pl-8 text-slate-500">├── &lt;Assessment&gt;_Question_Paper.txt</p>
            <p className="pl-8 text-slate-500">└── &lt;Assessment&gt;_Questions_Blueprint.csv</p>
            <p className="pl-4 text-slate-500">├── 05_Student_Marksheets_and_Grades/</p>
            <p className="pl-8 text-slate-500">├── Marksheet_&lt;Assessment&gt;.csv</p>
            <p className="pl-8 text-slate-500">└── Consolidated_Student_Scores.csv</p>
            <p className="pl-4 text-slate-500">├── 06_Outcome_Attainment_Report/</p>
            <p className="pl-8 text-slate-500">├── CO_Direct_Attainment.csv</p>
            <p className="pl-8 text-slate-500">└── Attainment_Audit_Analysis.md</p>
            <p className="pl-4 text-slate-500">├── 07_Sample_Scripts_and_Evaluations/</p>
            <p className="pl-8 text-slate-500">├── Sample_Scripts_High_Medium_Low_Analysis.md</p>
            <p className="pl-8 text-slate-500">└── Performance_Distribution_Summary.csv</p>
            <p className="pl-4 text-slate-500">└── 08_CQI_Action_Plan_and_Faculty_Notes/</p>
            <p className="pl-8 text-slate-500">├── CQI_Action_Taken_Report_ATR.md</p>
            <p className="pl-8 text-slate-500">├── Faculty_Course_Notes.csv</p>
            <p className="pl-8 text-slate-500">└── BoS_Curriculum_Revision_Log.md</p>
          </div>

          <div className="flex justify-end pt-2">
            <button
              onClick={handleDownload}
              disabled={downloading}
              className="px-6 py-2.5 rounded-xl text-xs font-bold bg-gradient-to-r from-purple-600 to-indigo-600 text-white shadow-md shadow-purple-600/30 hover:opacity-95 transition-all flex items-center gap-2"
            >
              <span>{downloading ? "⏳ Generating..." : "📥 Download Course File Package (.zip)"}</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
