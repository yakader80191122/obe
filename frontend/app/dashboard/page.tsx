"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { api } from "@/lib/api";
import { TenantSaasBanner } from "@/components/TenantSaasBanner";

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
  const [me, setMe] = useState<any>(null);
  const [selfDossier, setSelfDossier] = useState<any>(null);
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
      const meRes = await api.me().catch(() => null);
      setMe(meRes);
      const scope = meRes?.portal_scope?.toUpperCase();
      if (scope === "STUDENT" || scope === "PARENT") {
        if (meRes?.linked_student_id) {
          const d = await api.getStudent360(meRes.linked_student_id).catch(() => null);
          setSelfDossier(d);
        }
        setSummary(null);
      } else {
        const data = await api.getDashboardSummary().catch(() => null);
        setSummary(data);
      }
    } finally {
      setLoading(false);
    }
  }

  const scopeUpper = me?.portal_scope?.toUpperCase();
  const isSelfPortal = scopeUpper === "STUDENT" || scopeUpper === "PARENT";

  if (isSelfPortal) {
    const stu = selfDossier?.student || {};
    const campus = selfDossier?.campus_summary || {};
    const att = campus.attendance || {};
    const fin = campus.finance || {};
    const checklist = selfDossier?.checklist_completion || {};
    const sid = me?.linked_student_id;

    return (
      <div className="min-h-screen bg-[#f4f6fa] text-[#1e2432] p-6 md:p-8 space-y-6">
        <div className="max-w-6xl mx-auto space-y-6">
          <div className="bg-white p-7 rounded-2xl border border-slate-200 shadow-sm flex flex-col md:flex-row items-start md:items-center justify-between gap-6">
            <div className="space-y-2 max-w-2xl">
              <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-[#423A8E]/10 border border-[#423A8E]/20 text-[#423A8E] text-xs font-bold">
                <span>🎓</span>
                {scopeUpper === "PARENT" ? "Parent / Guardian Self-Service Portal" : "Student Self-Service Portal"} • {academicYear}
              </div>
              <h1 className="text-2xl md:text-3xl font-extrabold text-[#1e2432] tracking-tight">
                Welcome{stu.name ? `, ${stu.name}` : ""}!
              </h1>
              <p className="text-xs md:text-sm text-slate-500">
                {stu.roll_no ? `Roll No: ${stu.roll_no}` : me?.email}
                {stu.program_name ? ` • ${stu.program_name}` : ""}
                {stu.department_name ? ` • ${stu.department_name}` : ""}
              </p>
            </div>
            {sid && (
              <div className="flex flex-wrap gap-2">
                <Link
                  href={`/students/${sid}?tab=campus`}
                  className="px-4 py-2.5 rounded-xl text-xs font-bold bg-[#423A8E] hover:bg-[#352e75] text-white shadow-sm"
                >
                  📊 View My Attendance &amp; Campus 360°
                </Link>
                <Link
                  href={`/students/${sid}`}
                  className="px-4 py-2.5 rounded-xl text-xs font-bold bg-white border border-slate-300 text-[#423A8E] hover:border-[#423A8E]"
                >
                  🪪 My Profile &amp; Docs
                </Link>
              </div>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
            <div className="p-5 rounded-2xl bg-[#198754] text-white shadow-md space-y-1">
              <span className="text-xs font-extrabold uppercase text-white/85">Attendance Standing</span>
              <p className="text-3xl font-black">{loading ? "..." : `${att.percentage ?? 100}%`}</p>
              <p className="text-[11px] font-bold text-white/90">
                Present: {att.present_count ?? 0} | Absent: {att.absent_count ?? 0} (of {att.sessions_total ?? 0})
              </p>
            </div>

            <div className="p-5 rounded-2xl bg-[#FFC107] text-slate-950 shadow-md space-y-1">
              <span className="text-xs font-extrabold uppercase text-slate-900/80">Fee Balance Due</span>
              <p className="text-3xl font-black">₹ {(fin.balance ?? 0).toLocaleString()}</p>
              <p className="text-[11px] font-bold text-slate-900/80">Status: {fin.status || "NO_DUES"}</p>
            </div>

            <div className="p-5 rounded-2xl bg-[#0D6EFD] text-white shadow-md space-y-1">
              <span className="text-xs font-extrabold uppercase text-white/85">Verified Documents</span>
              <p className="text-3xl font-black">
                {checklist.mandatory_verified ?? 0} / {checklist.mandatory_total ?? 0}
              </p>
              <p className="text-[11px] font-bold text-white/90">{checklist.pct ?? 100}% Vault Complete</p>
            </div>

            <div className="p-5 rounded-2xl bg-[#423A8E] text-white shadow-md space-y-1">
              <span className="text-xs font-extrabold uppercase text-white/85">Enrolled Courses</span>
              <p className="text-3xl font-black">{campus.enrollments_count ?? 0}</p>
              <p className="text-[11px] font-bold text-white/90">
                {campus.placement_offers_count ?? 0} Placement Offer(s)
              </p>
            </div>
          </div>

          <div className="glass-panel p-6 rounded-2xl space-y-4">
            <h2 className="text-base font-extrabold text-[#1e2432]">Quick Self-Service Links</h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 text-xs">
              {sid && (
                <Link href={`/students/${sid}?tab=campus`} className="p-4 rounded-xl bg-slate-50 border border-slate-200 hover:border-[#423A8E] hover:bg-white transition">
                  <div className="text-xl mb-1.5">⏱️</div>
                  <p className="font-bold text-[#1e2432]">Present / Absent &amp; Semester Log</p>
                  <p className="text-slate-500 mt-0.5">Inspect day-by-day attendance, slot &amp; course eligibility.</p>
                </Link>
              )}
              <Link href="/timetable" className="p-4 rounded-xl bg-slate-50 border border-slate-200 hover:border-[#423A8E] hover:bg-white transition">
                <div className="text-xl mb-1.5">🗓️</div>
                <p className="font-bold text-[#1e2432]">Timetable &amp; Electives</p>
                <p className="text-slate-500 mt-0.5">View weekly class schedule &amp; CBCS elective registration.</p>
              </Link>
              <Link href="/campus-services" className="p-4 rounded-xl bg-slate-50 border border-slate-200 hover:border-[#423A8E] hover:bg-white transition">
                <div className="text-xl mb-1.5">🚌</div>
                <p className="font-bold text-[#1e2432]">Hostel, Bus &amp; Gatepass</p>
                <p className="text-slate-500 mt-0.5">Check room/bus allocation or submit leave gatepass.</p>
              </Link>
              <Link href="/library" className="p-4 rounded-xl bg-slate-50 border border-slate-200 hover:border-[#423A8E] hover:bg-white transition">
                <div className="text-xl mb-1.5">📚</div>
                <p className="font-bold text-[#1e2432]">Library Catalog</p>
                <p className="text-slate-500 mt-0.5">Search books, reservations &amp; issued items.</p>
              </Link>
              <Link href="/welfare" className="p-4 rounded-xl bg-slate-50 border border-slate-200 hover:border-[#423A8E] hover:bg-white transition">
                <div className="text-xl mb-1.5">🤝</div>
                <p className="font-bold text-[#1e2432]">Welfare &amp; Support Desk</p>
                <p className="text-slate-500 mt-0.5">Submit trackable or anonymous student help tickets.</p>
              </Link>
              {sid && (
                <Link href={`/students/${sid}?tab=documents`} className="p-4 rounded-xl bg-slate-50 border border-slate-200 hover:border-[#423A8E] hover:bg-white transition">
                  <div className="text-xl mb-1.5">🗂️</div>
                  <p className="font-bold text-[#1e2432]">Certificate &amp; Docs Vault</p>
                  <p className="text-slate-500 mt-0.5">Upload required ID proofs, TC &amp; marksheets for verification.</p>
                </Link>
              )}
            </div>
          </div>
        </div>
      </div>
    );
  }

  const deptCount = summary ? summary.departments_count : 0;
  const progCount = summary ? summary.programs_count : 0;
  const courseCount = summary ? summary.courses_count : 0;
  const studentCount = summary ? summary.students_count : 0;
  const cqiCount = summary ? summary.cqi_actions_count : 0;
  const overallAttainment = summary ? summary.overall_attainment : 0.0;
  const coursesSummary = summary?.courses_summary || [];

  return (
    <div className="min-h-screen bg-[#f4f6fa] text-[#1e2432] p-6 md:p-8 relative overflow-hidden space-y-6">
      <div className="max-w-7xl mx-auto space-y-6 relative z-10">
        {/* Breeze Welcome Banner Card */}
        <div className="bg-white p-7 rounded-2xl border border-slate-200 shadow-sm flex flex-col md:flex-row items-start md:items-center justify-between gap-6">
          <div className="space-y-2 max-w-2xl">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-[#423A8E]/10 border border-[#423A8E]/20 text-[#423A8E] text-xs font-bold">
              <span className="w-2 h-2 rounded-full bg-[#198754] animate-pulse"></span>
              Live Database Calculations — Academic Year {academicYear}
            </div>
            <h1 className="text-2xl md:text-3xl font-extrabold text-[#1e2432] tracking-tight">
              Hi, welcome back! Institution Executive Dashboard
            </h1>
            <p className="text-xs md:text-sm text-slate-500 leading-relaxed">
              Real-time outcome-based direct attainment monitoring, question-level Bloom taxonomy diagnostics, and unified School/College ERP operations.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3 shrink-0">
            <Link
              href="/org"
              className="px-4 py-2.5 rounded-xl text-xs font-bold bg-white border border-slate-300 hover:border-[#423A8E] text-[#423A8E] transition-all shadow-xs"
            >
              🏢 Manage Org
            </Link>
            <Link
              href="/assessments"
              className="px-4 py-2.5 rounded-xl text-xs font-bold bg-[#423A8E] hover:bg-[#352e75] text-white shadow-md shadow-[#423A8E]/20 transition-all"
            >
              📝 Enter Marks
            </Link>
            <Link
              href="/users"
              className="px-4 py-2.5 rounded-xl text-xs font-extrabold bg-[#00CCCD] hover:bg-[#00b5b6] text-slate-950 shadow-sm transition-all"
            >
              👥 Roles &amp; Users
            </Link>
          </div>
        </div>

        <TenantSaasBanner />

        {/* Signature Breeze Supporting Vibrant KPI Cards (#FFC107, #DC3545, #0D6EFD, #198754) */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
          {/* Card 1: Amber Gold #FFC107 */}
          <div className="p-5 rounded-2xl bg-[#FFC107] text-slate-950 shadow-md shadow-[#FFC107]/20 space-y-2 relative overflow-hidden">
            <div className="flex items-center justify-between">
              <span className="text-xs font-extrabold uppercase tracking-wider text-slate-900/80">Departments / Wings</span>
              <div className="w-10 h-10 rounded-full bg-black/15 flex items-center justify-center text-lg">
                🏢
              </div>
            </div>
            <p className="text-3xl font-black tracking-tight">{loading ? "..." : deptCount}</p>
            <p className="text-[11px] font-bold text-slate-900/80 flex items-center gap-1">
              <span>✓</span> Live Active Depts ({academicYear})
            </p>
          </div>

          {/* Card 2: Crimson Red #DC3545 */}
          <div className="p-5 rounded-2xl bg-[#DC3545] text-white shadow-md shadow-[#DC3545]/20 space-y-2 relative overflow-hidden">
            <div className="flex items-center justify-between">
              <span className="text-xs font-extrabold uppercase tracking-wider text-white/90">Programs &amp; Grades</span>
              <div className="w-10 h-10 rounded-full bg-white/20 flex items-center justify-center text-lg">
                🎓
              </div>
            </div>
            <p className="text-3xl font-black tracking-tight">{loading ? "..." : progCount}</p>
            <p className="text-[11px] font-bold text-white/90 flex items-center gap-1">
              <span>📚</span> Curriculums ({courseCount} Courses)
            </p>
          </div>

          {/* Card 3: Bright Royal Blue #0D6EFD */}
          <div className="p-5 rounded-2xl bg-[#0D6EFD] text-white shadow-md shadow-[#0D6EFD]/20 space-y-2 relative overflow-hidden">
            <div className="flex items-center justify-between">
              <span className="text-xs font-extrabold uppercase tracking-wider text-white/90">Overall Attainment</span>
              <div className="w-10 h-10 rounded-full bg-white/20 flex items-center justify-center text-lg">
                🎯
              </div>
            </div>
            <p className="text-3xl font-black font-mono tracking-tight">
              {loading ? "..." : `${overallAttainment.toFixed(1)}%`}
            </p>
            <p className="text-[11px] font-bold text-white/90 flex items-center gap-1">
              <span>▲</span> Calculated from Assessment Marks
            </p>
          </div>

          {/* Card 4: Forest Emerald #198754 */}
          <div className="p-5 rounded-2xl bg-[#198754] text-white shadow-md shadow-[#198754]/20 space-y-2 relative overflow-hidden">
            <div className="flex items-center justify-between">
              <span className="text-xs font-extrabold uppercase tracking-wider text-white/90">AI CQI Action Plans</span>
              <div className="w-10 h-10 rounded-full bg-white/20 flex items-center justify-center text-lg">
                🤖
              </div>
            </div>
            <p className="text-3xl font-black tracking-tight">{loading ? "..." : `${cqiCount} Plans`}</p>
            <p className="text-[11px] font-bold text-white/90 flex items-center gap-1">
              <span>⚡</span> Enrolled Roster: {studentCount} Students
            </p>
          </div>
        </div>

        {/* OBE Implementation Health & Setup Checklist */}
        <div className="glass-panel p-6 rounded-2xl space-y-4">
          <div className="flex items-center justify-between border-b border-slate-200 pb-3">
            <div>
              <h2 className="text-base font-extrabold text-[#1e2432] flex items-center gap-2">
                <span>📋</span> Institutional Setup Health Checklist
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">Track foundational configuration &amp; academic data readiness</p>
            </div>
            <span className="text-[10px] font-extrabold text-[#423A8E] uppercase bg-[#423A8E]/10 border border-[#423A8E]/20 px-3 py-1 rounded-full">
              Real-Time Scan
            </span>
          </div>

          {loading ? (
            <div className="grid grid-cols-1 md:grid-cols-5 gap-4">
              {[1, 2, 3, 4, 5].map((i) => (
                <div key={i} className="h-20 bg-slate-100 rounded-xl animate-pulse"></div>
              ))}
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-5 gap-4 text-xs">
              <div className={`p-4 rounded-xl border transition-all ${deptCount > 0 ? "bg-[#198754]/8 border-[#198754]/30 text-[#198754]" : "bg-slate-50 border-slate-200 text-slate-500"}`}>
                <div className="flex items-center justify-between mb-1.5">
                  <span className="font-bold text-sm">1. Departments</span>
                  <span>{deptCount > 0 ? "✅" : "❌"}</span>
                </div>
                <p className="text-[11px] text-slate-600">
                  {deptCount > 0 ? `Configured ${deptCount} department(s)` : "Missing: Onboard departments under Org"}
                </p>
              </div>

              <div className={`p-4 rounded-xl border transition-all ${progCount > 0 ? "bg-[#198754]/8 border-[#198754]/30 text-[#198754]" : "bg-slate-50 border-slate-200 text-slate-500"}`}>
                <div className="flex items-center justify-between mb-1.5">
                  <span className="font-bold text-sm">2. Programs</span>
                  <span>{progCount > 0 ? "✅" : "❌"}</span>
                </div>
                <p className="text-[11px] text-slate-600">
                  {progCount > 0 ? `Configured ${progCount} program(s)` : "Missing: Define program curriculums"}
                </p>
              </div>

              <div className={`p-4 rounded-xl border transition-all ${courseCount > 0 ? "bg-[#198754]/8 border-[#198754]/30 text-[#198754]" : "bg-slate-50 border-slate-200 text-slate-500"}`}>
                <div className="flex items-center justify-between mb-1.5">
                  <span className="font-bold text-sm">3. Course Catalog</span>
                  <span>{courseCount > 0 ? "✅" : "❌"}</span>
                </div>
                <p className="text-[11px] text-slate-600">
                  {courseCount > 0 ? `Registered ${courseCount} course(s)` : "Missing: Register courses"}
                </p>
              </div>

              <div className={`p-4 rounded-xl border transition-all ${studentCount > 0 ? "bg-[#198754]/8 border-[#198754]/30 text-[#198754]" : "bg-slate-50 border-slate-200 text-slate-500"}`}>
                <div className="flex items-center justify-between mb-1.5">
                  <span className="font-bold text-sm">4. Roster</span>
                  <span>{studentCount > 0 ? "✅" : "❌"}</span>
                </div>
                <p className="text-[11px] text-slate-600">
                  {studentCount > 0 ? `Enrolled ${studentCount} student(s)` : "Missing: Upload student roster"}
                </p>
              </div>

              <div className={`p-4 rounded-xl border transition-all ${cqiCount > 0 ? "bg-[#198754]/8 border-[#198754]/30 text-[#198754]" : "bg-[#FFC107]/15 border-[#FFC107]/40 text-amber-800"}`}>
                <div className="flex items-center justify-between mb-1.5">
                  <span className="font-bold text-sm">5. CQI AI Engine</span>
                  <span>{cqiCount > 0 ? "✅" : "⚠️"}</span>
                </div>
                <p className="text-[11px] text-slate-600">
                  {cqiCount > 0 ? `Generated ${cqiCount} quality action(s)` : "Run AI gap diagnostics"}
                </p>
              </div>
            </div>
          )}
        </div>

        {/* Main Operational Hubs */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div className="glass-panel p-6 rounded-2xl space-y-5">
            <h2 className="text-base font-extrabold text-[#1e2432] flex items-center gap-2">
              <span>⚡</span> Quick Academic Modules
            </h2>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <Link href="/org" className="p-4 rounded-xl bg-slate-50 border border-slate-200 hover:border-[#423A8E] hover:bg-white transition-all group">
                <div className="text-2xl mb-2 group-hover:scale-110 transition-transform">🏢</div>
                <h3 className="text-sm font-bold text-[#1e2432] group-hover:text-[#423A8E]">Org &amp; Institution Mode</h3>
                <p className="text-xs text-slate-500 mt-1">Switch School / College preset, departments, programs &amp; regulations.</p>
              </Link>

              <Link href="/courses" className="p-4 rounded-xl bg-slate-50 border border-slate-200 hover:border-[#0D6EFD] hover:bg-white transition-all group">
                <div className="text-2xl mb-2 group-hover:scale-110 transition-transform">📚</div>
                <h3 className="text-sm font-bold text-[#1e2432] group-hover:text-[#0D6EFD]">Courses &amp; CO-PO Matrix</h3>
                <p className="text-xs text-slate-500 mt-1">Manage COs, Bloom taxonomy, and articulation matrices.</p>
              </Link>

              <Link href="/assessments" className="p-4 rounded-xl bg-slate-50 border border-slate-200 hover:border-[#198754] hover:bg-white transition-all group">
                <div className="text-2xl mb-2 group-hover:scale-110 transition-transform">📝</div>
                <h3 className="text-sm font-bold text-[#1e2432] group-hover:text-[#198754]">Assessments &amp; Marks</h3>
                <p className="text-xs text-slate-500 mt-1">Enter marks, upload Excel sheets, and tag questions.</p>
              </Link>

              <Link href="/remediation" className="p-4 rounded-xl bg-slate-50 border border-slate-200 hover:border-[#00CCCD] hover:bg-white transition-all group">
                <div className="text-2xl mb-2 group-hover:scale-110 transition-transform">🤖</div>
                <h3 className="text-sm font-bold text-[#1e2432] group-hover:text-[#008e90]">AI Student Remediation</h3>
                <p className="text-xs text-slate-500 mt-1">Diagnostic failure analysis &amp; automated study plans.</p>
              </Link>
            </div>
          </div>

          <div className="glass-panel p-6 rounded-2xl space-y-5">
            <div className="flex items-center justify-between border-b border-slate-200 pb-3">
              <h2 className="text-base font-extrabold text-[#1e2432] flex items-center gap-2">
                <span>📊</span> Live Course Attainment ({academicYear})
              </h2>
              <span className="text-xs font-extrabold text-[#198754] bg-[#198754]/10 px-2.5 py-0.5 rounded-full">
                Target: 70.0%
              </span>
            </div>

            {loading ? (
              <div className="space-y-3">
                {[1, 2].map((i) => (
                  <div key={i} className="h-10 bg-slate-100 rounded-xl animate-pulse"></div>
                ))}
              </div>
            ) : coursesSummary.length === 0 ? (
              <div className="p-6 text-center text-xs text-slate-500">
                No courses created yet. Create courses or seed demo data in the Org page.
              </div>
            ) : (
              <div className="space-y-4">
                {coursesSummary.map((c) => (
                  <div key={c.id} className="space-y-1.5">
                    <div className="flex justify-between text-xs font-bold">
                      <span className="text-slate-700">{c.code}: {c.title}</span>
                      <span className={c.is_met ? "text-[#198754] font-mono" : "text-[#DC3545] font-mono"}>
                        {c.attainment.toFixed(1)}% {c.is_met ? "✓" : "• Below Target"}
                      </span>
                    </div>
                    <div className="w-full bg-slate-100 rounded-full h-2.5 overflow-hidden border border-slate-200">
                      <div
                        className={`h-full rounded-full ${c.is_met ? "bg-[#423A8E]" : "bg-[#FFC107]"}`}
                        style={{ width: `${Math.max(5, c.attainment)}%` }}
                      ></div>
                    </div>
                  </div>
                ))}
              </div>
            )}

            <div className="pt-2 flex justify-end">
              <Link href="/attainment" className="text-xs font-extrabold text-[#423A8E] hover:text-[#0D6EFD] hover:underline">
                View Full CO-PO Heatmap Matrix ➔
              </Link>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
