"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { api } from "@/lib/api";

type AdmissionsStats = {
  tenant_id: number;
  total_students: number;
  total_departments: number;
  total_programs: number;
  total_regulations: number;
  total_courses: number;
  total_enrollments: number;
};

type StudentPreviewRow = {
  row: number;
  roll_no: string;
  name: string;
  email?: string | null;
  department?: string | null;
  regulation?: string | null;
  batch?: string | null;
  status: "NEW" | "UPDATE" | "ERROR";
  errors: string[];
};

type EnrollmentPreviewRow = {
  row: number;
  roll_no: string;
  course_code: string;
  term: string;
  status: "VALID" | "ERROR";
  errors: string[];
};

type ValidationResponse = {
  dry_run: boolean;
  can_commit: boolean;
  summary: {
    total_students_found: number;
    valid_students: number;
    students_to_create: number;
    students_to_update: number;
    invalid_students: number;
    total_enrollments_found: number;
    valid_enrollments: number;
    invalid_enrollments: number;
    created_students?: number;
    updated_students?: number;
    created_enrollments?: number;
  };
  students_preview: StudentPreviewRow[];
  enrollments_preview: EnrollmentPreviewRow[];
};

export default function AdmissionsPage() {
  const [user, setUser] = useState<any>(null);
  const [stats, setStats] = useState<AdmissionsStats | null>(null);
  const [loadingStats, setLoadingStats] = useState(true);

  // File Upload & Validation States
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [validating, setValidating] = useState(false);
  const [validationData, setValidationData] = useState<ValidationResponse | null>(null);
  const [uploadError, setUploadError] = useState<string | null>(null);

  // Active Tab in Preview
  const [activeTab, setActiveTab] = useState<"students" | "enrollments">("students");

  // Commit States
  const [committing, setCommitting] = useState(false);
  const [commitResult, setCommitResult] = useState<ValidationResponse | null>(null);

  useEffect(() => {
    api.me()
      .then((me) => setUser(me))
      .catch(() => {});

    api.getAdmissionsStats()
      .then((res) => setStats(res))
      .catch((e) => console.error("Failed to load admissions stats", e))
      .finally(() => setLoadingStats(false));
  }, []);

  async function handleFileSelect(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setSelectedFile(file);
    setUploadError(null);
    setCommitResult(null);
    setValidating(true);

    try {
      const result = await api.validateAdmissionsExcel(file);
      setValidationData(result);
    } catch (err: any) {
      setUploadError(err.message || "Failed to validate file. Please check Excel format.");
      setValidationData(null);
    } finally {
      setValidating(false);
    }
  }

  async function handleCommit(skipErrors = false) {
    if (!selectedFile) return;
    setCommitting(true);
    setUploadError(null);

    try {
      const res = await api.importAdmissionsExcel(selectedFile, skipErrors);
      setCommitResult(res);
      setValidationData(null);
      // Refresh stats
      const updatedStats = await api.getAdmissionsStats();
      setStats(updatedStats);
    } catch (err: any) {
      setUploadError(err.message || "Import transaction failed.");
    } finally {
      setCommitting(false);
    }
  }

  function handleReset() {
    setSelectedFile(null);
    setValidationData(null);
    setCommitResult(null);
    setUploadError(null);
  }

  return (
    <div className="space-y-8 max-w-7xl mx-auto p-4 md:p-8 text-slate-800 min-h-screen">
      {/* Top Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-slate-200 pb-6">
        <div>
          <div className="flex items-center gap-2 text-xs font-semibold text-[#423A8E] mb-2">
            <span>CAMPUS ERP &amp; INSTITUTIONAL SUITE</span>
            <span>•</span>
            <span>PHASE 1: ONBOARDING</span>
          </div>
          <h1 className="text-3xl font-extrabold tracking-tight text-[#1e2432] flex items-center gap-3">
            <span>📥</span> Admission &amp; Cohort Onboarding Hub
          </h1>
          <p className="text-xs text-slate-500 mt-1 max-w-2xl">
            Dynamic Multi-Tenant SaaS student admissions &amp; course enrollment engine. Onboard entire cohorts in
            seconds with pre-flight dry-run verification and automatic catalogue linking.
          </p>
        </div>

        {user && (
          <div className="flex items-center gap-3 bg-slate-50 border border-slate-200 p-3 rounded-2xl shadow-inner">
            <div className="h-9 w-9 rounded-xl bg-[#423A8E]/10 border border-[#423A8E]/30 flex items-center justify-center text-base font-bold text-[#423A8E]">
              🏛️
            </div>
            <div>
              <p className="text-xs font-extrabold text-[#1e2432]">{user.college_name || user.college_code || "College Portal"}</p>
              <p className="text-[10px] text-[#198754] font-semibold flex items-center gap-1">
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse"></span>
                Tenant ID #{user.college_id} • Isolated
              </p>
            </div>
          </div>
        )}
      </div>

      {/* Cohort Stats Ribbon */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        <div className="glass-panel p-4 rounded-2xl border border-slate-200 shadow-lg">
          <p className="text-[10px] uppercase font-bold text-slate-500 tracking-wider">Total Enrolled Students</p>
          <div className="flex items-baseline justify-between mt-1">
            <span className="text-2xl font-black text-[#1e2432]">{loadingStats ? "..." : stats?.total_students ?? 0}</span>
            <span className="text-xs text-[#423A8E]">🎓 Roster</span>
          </div>
        </div>

        <div className="glass-panel p-4 rounded-2xl border border-slate-200 shadow-lg">
          <p className="text-[10px] uppercase font-bold text-slate-500 tracking-wider">Active Course Enrollments</p>
          <div className="flex items-baseline justify-between mt-1">
            <span className="text-2xl font-black text-[#198754]">{loadingStats ? "..." : stats?.total_enrollments ?? 0}</span>
            <span className="text-xs text-[#198754]">📚 Term Sync</span>
          </div>
        </div>

        <div className="glass-panel p-4 rounded-2xl border border-slate-200 shadow-lg">
          <p className="text-[10px] uppercase font-bold text-slate-500 tracking-wider">Departments &amp; Programs</p>
          <div className="flex items-baseline justify-between mt-1">
            <span className="text-2xl font-black text-[#423A8E]">
              {loadingStats ? "..." : `${stats?.total_departments ?? 0} Dept / ${stats?.total_programs ?? 0} Prog`}
            </span>
            <span className="text-xs text-[#423A8E]">🏛️ Catalog</span>
          </div>
        </div>

        <div className="glass-panel p-4 rounded-2xl border border-slate-200 shadow-lg">
          <p className="text-[10px] uppercase font-bold text-slate-500 tracking-wider">Active Courses</p>
          <div className="flex items-baseline justify-between mt-1">
            <span className="text-2xl font-black text-amber-700">{loadingStats ? "..." : stats?.total_courses ?? 0}</span>
            <span className="text-xs text-amber-700">📖 Offerings</span>
          </div>
        </div>
      </div>

      {/* Main Workflow Area */}
      {!validationData && !commitResult && (
        <div className="grid grid-cols-1 md:grid-cols-12 gap-6">
          {/* Action Card 1: Download Dynamic Template */}
          <div className="md:col-span-5 glass-panel p-6 rounded-2xl border border-slate-200 flex flex-col justify-between space-y-6">
            <div className="space-y-3">
              <div className="h-10 w-10 rounded-xl bg-[#423A8E]/10 border border-[#423A8E]/30 flex items-center justify-center text-lg text-[#423A8E]">
                📄
              </div>
              <h2 className="text-lg font-bold text-[#1e2432]">Step 1: Get College Template</h2>
              <p className="text-xs text-slate-500 leading-relaxed">
                Download a custom multi-sheet Excel template tailored specifically to your college. It contains:
              </p>
              <ul className="text-xs text-slate-700 space-y-2 list-disc list-inside bg-white p-3 rounded-xl border border-slate-200">
                <li>
                  <strong className="text-[#423A8E]">Sheet 1:</strong> Student Admissions (Roll No, Name, Dept, Year, Batch).
                </li>
                <li>
                  <strong className="text-[#423A8E]">Sheet 2:</strong> Course Enrollments (Roll No to Course Code map).
                </li>
                <li>
                  <strong className="text-[#423A8E]">Sheet 3:</strong> Live College Reference Catalog (Exact codes for your college).
                </li>
              </ul>
            </div>

            <button
              type="button"
              onClick={() => api.downloadPath("/admissions/template", "CampusPulse_Admissions_Template.xlsx")}
              className="w-full py-3 px-4 rounded-xl bg-[#423A8E] hover:bg-[#352e75] text-white font-bold text-xs shadow-lg shadow-purple-600/20 text-center flex items-center justify-center gap-2 transition active:scale-95"
            >
              <span>📥</span> Download College Excel Template (.xlsx)
            </button>
          </div>

          {/* Action Card 2: Upload & Dry-Run Validator */}
          <div className="md:col-span-7 glass-panel p-6 rounded-2xl border border-slate-200 flex flex-col justify-between space-y-6">
            <div className="space-y-3">
              <div className="h-10 w-10 rounded-xl bg-[#198754]/10 border border-[#198754]/30 flex items-center justify-center text-lg text-[#198754]">
                ⚡
              </div>
              <h2 className="text-lg font-bold text-[#1e2432]">Step 2: Upload &amp; Verify Cohort</h2>
              <p className="text-xs text-slate-500 leading-relaxed">
                Upload your completed Excel workbook. The platform will run a safe, zero-write{" "}
                <strong className="text-[#198754]">Pre-Flight Dry Run</strong> to validate every row, check department
                and course codes, and preview records before committing to the database.
              </p>

              {/* Upload Dropzone */}
              <div className="border-2 border-dashed border-slate-300 hover:border-[#423A8E] rounded-2xl p-8 text-center transition bg-white relative group cursor-pointer">
                <input
                  type="file"
                  accept=".xlsx, .xls"
                  onChange={handleFileSelect}
                  disabled={validating}
                  className="absolute inset-0 opacity-0 cursor-pointer w-full h-full"
                />
                <div className="space-y-2">
                  <span className="text-3xl block group-hover:scale-110 transition-transform">
                    {validating ? "⏳" : "📊"}
                  </span>
                  <p className="text-xs font-bold text-slate-800">
                    {validating ? "Analyzing Excel data..." : "Click or drag & drop Excel workbook (.xlsx) here"}
                  </p>
                  <p className="text-[11px] text-slate-500">Supports multi-sheet student admissions &amp; course enrollments</p>
                </div>
              </div>

              {uploadError && (
                <div className="p-3 rounded-xl bg-[#DC3545]/10 border border-[#DC3545]/30 text-[#DC3545] text-xs font-medium">
                  ⚠️ {uploadError}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* STAGE 2: Interactive Pre-Flight Inspection Table */}
      {validationData && (
        <div className="space-y-6">
          {/* Summary Banner */}
          <div className="glass-panel p-5 rounded-2xl border border-slate-200 flex flex-col md:flex-row items-center justify-between gap-4">
            <div className="space-y-1">
              <div className="flex items-center gap-2">
                <span className="text-xl">🔍</span>
                <h3 className="text-base font-bold text-[#1e2432]">Pre-Flight Verification Summary</h3>
              </div>
              <p className="text-xs text-slate-500">
                Review below. No data has been modified in the database yet.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-3">
              <div className="px-3 py-1.5 rounded-xl bg-[#198754]/10 border border-[#198754]/30 text-[#198754] text-xs font-bold">
                ✓ {validationData.summary.valid_students} Valid Students ({validationData.summary.students_to_create} New, {validationData.summary.students_to_update} Updates)
              </div>
              <div className="px-3 py-1.5 rounded-xl bg-[#423A8E]/10 border border-[#423A8E]/30 text-[#423A8E] text-xs font-bold">
                ✓ {validationData.summary.valid_enrollments} Valid Enrollments
              </div>
              {(validationData.summary.invalid_students > 0 || validationData.summary.invalid_enrollments > 0) && (
                <div className="px-3 py-1.5 rounded-xl bg-[#DC3545]/10 border border-[#DC3545]/30 text-[#DC3545] text-xs font-bold">
                  ✕ {validationData.summary.invalid_students + validationData.summary.invalid_enrollments} Errors Detected
                </div>
              )}
            </div>
          </div>

          {/* Action Bar */}
          <div className="flex flex-col sm:flex-row items-center justify-between gap-3">
            {/* Tabs */}
            <div className="flex items-center bg-slate-50 border border-slate-200 p-1 rounded-xl">
              <button
                onClick={() => setActiveTab("students")}
                className={`px-4 py-1.5 rounded-lg text-xs font-bold transition ${
                  activeTab === "students" ? "bg-[#423A8E] text-white shadow" : "text-slate-500 hover:text-[#1e2432]"
                }`}
              >
                Students Roster ({validationData.students_preview.length})
              </button>
              <button
                onClick={() => setActiveTab("enrollments")}
                className={`px-4 py-1.5 rounded-lg text-xs font-bold transition ${
                  activeTab === "enrollments" ? "bg-[#423A8E] text-white shadow" : "text-slate-500 hover:text-[#1e2432]"
                }`}
              >
                Course Enrollments ({validationData.enrollments_preview.length})
              </button>
            </div>

            {/* Commit Controls */}
            <div className="flex items-center gap-2">
              <button
                onClick={handleReset}
                disabled={committing}
                className="px-3 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-xs transition"
              >
                Cancel / Re-upload
              </button>

              {validationData.can_commit ? (
                <button
                  onClick={() => handleCommit(false)}
                  disabled={committing}
                  className="px-4 py-2 rounded-xl bg-[#198754] hover:bg-[#157347] text-white font-extrabold text-xs shadow-lg shadow-emerald-600/30 flex items-center gap-2 transition active:scale-95"
                >
                  {committing ? "Committing to Database..." : "🚀 Commit & Onboard Cohort"}
                </button>
              ) : (
                <button
                  onClick={() => handleCommit(true)}
                  disabled={committing}
                  className="px-4 py-2 rounded-xl bg-amber-600 hover:bg-amber-500 text-white font-extrabold text-xs shadow-lg shadow-amber-600/30 flex items-center gap-2 transition active:scale-95"
                  title="Skips invalid rows and imports all valid rows"
                >
                  {committing ? "Importing..." : "⚡ Skip Errors & Commit Valid Rows"}
                </button>
              )}
            </div>
          </div>

          {/* Table 1: Students Preview */}
          {activeTab === "students" && (
            <div className="glass-panel rounded-2xl border border-slate-200 overflow-hidden shadow-xl">
              <div className="overflow-x-auto max-h-[500px]">
                <table className="w-full text-left text-xs text-slate-700">
                  <thead className="bg-white text-slate-500 uppercase text-[10px] tracking-wider sticky top-0 border-b border-slate-200">
                    <tr>
                      <th className="px-4 py-3">Row</th>
                      <th className="px-4 py-3">Status</th>
                      <th className="px-4 py-3">Roll No / USN</th>
                      <th className="px-4 py-3">Student Name</th>
                      <th className="px-4 py-3">Department</th>
                      <th className="px-4 py-3">Regulation</th>
                      <th className="px-4 py-3">Batch</th>
                      <th className="px-4 py-3">Issues / Notes</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200">
                    {validationData.students_preview.map((s, idx) => (
                      <tr key={idx} className="hover:bg-slate-100 transition">
                        <td className="px-4 py-2.5 text-slate-500 font-mono">#{s.row}</td>
                        <td className="px-4 py-2.5">
                          {s.status === "NEW" && (
                            <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-[#198754]/10 border border-[#198754]/30 text-[#198754]">
                              NEW
                            </span>
                          )}
                          {s.status === "UPDATE" && (
                            <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-[#423A8E]/10 border border-[#423A8E]/30 text-[#423A8E]">
                              UPDATE
                            </span>
                          )}
                          {s.status === "ERROR" && (
                            <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-[#DC3545]/10 border border-[#DC3545]/30 text-[#DC3545]">
                              ERROR
                            </span>
                          )}
                        </td>
                        <td className="px-4 py-2.5 font-extrabold text-[#1e2432] font-mono">{s.roll_no || "—"}</td>
                        <td className="px-4 py-2.5 font-medium">{s.name || "—"}</td>
                        <td className="px-4 py-2.5 text-slate-700 font-mono">{s.department || "—"}</td>
                        <td className="px-4 py-2.5 text-slate-700">{s.regulation || "—"}</td>
                        <td className="px-4 py-2.5 text-slate-500">{s.batch || "—"}</td>
                        <td className="px-4 py-2.5">
                          {s.errors.length > 0 ? (
                            <span className="text-[#DC3545] font-medium">{s.errors.join("; ")}</span>
                          ) : (
                            <span className="text-slate-500 text-[11px]">Ready</span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* Table 2: Enrollments Preview */}
          {activeTab === "enrollments" && (
            <div className="glass-panel rounded-2xl border border-slate-200 overflow-hidden shadow-xl">
              <div className="overflow-x-auto max-h-[500px]">
                <table className="w-full text-left text-xs text-slate-700">
                  <thead className="bg-white text-slate-500 uppercase text-[10px] tracking-wider sticky top-0 border-b border-slate-200">
                    <tr>
                      <th className="px-4 py-3">Row</th>
                      <th className="px-4 py-3">Status</th>
                      <th className="px-4 py-3">Student Roll No</th>
                      <th className="px-4 py-3">Target Course Code</th>
                      <th className="px-4 py-3">Academic Term</th>
                      <th className="px-4 py-3">Validation Issues</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200">
                    {validationData.enrollments_preview.map((e, idx) => (
                      <tr key={idx} className="hover:bg-slate-100 transition">
                        <td className="px-4 py-2.5 text-slate-500 font-mono">#{e.row}</td>
                        <td className="px-4 py-2.5">
                          {e.status === "VALID" ? (
                            <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-[#198754]/10 border border-[#198754]/30 text-[#198754]">
                              VALID
                            </span>
                          ) : (
                            <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-[#DC3545]/10 border border-[#DC3545]/30 text-[#DC3545]">
                              ERROR
                            </span>
                          )}
                        </td>
                        <td className="px-4 py-2.5 font-extrabold text-[#1e2432] font-mono">{e.roll_no}</td>
                        <td className="px-4 py-2.5 font-mono text-[#423A8E] font-bold">{e.course_code}</td>
                        <td className="px-4 py-2.5 text-slate-700">{e.term}</td>
                        <td className="px-4 py-2.5">
                          {e.errors.length > 0 ? (
                            <span className="text-[#DC3545] font-medium">{e.errors.join("; ")}</span>
                          ) : (
                            <span className="text-slate-500 text-[11px]">Ready for enrollment</span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      )}

      {/* STAGE 3: Success Banner */}
      {commitResult && (
        <div className="glass-panel p-8 rounded-3xl border border-[#198754]/30 bg-[#198754]/10 text-center space-y-6 shadow-2xl animate-fade-in">
          <div className="h-16 w-16 mx-auto rounded-2xl bg-[#198754]/10 border border-[#198754]/30 flex items-center justify-center text-3xl">
            🎉
          </div>
          <div className="space-y-2">
            <h2 className="text-2xl font-black text-[#1e2432]">Cohort Onboarding Successful!</h2>
            <p className="text-xs text-slate-700 max-w-md mx-auto">
              Your admissions file has been processed into the college database with multi-tenant isolation.
            </p>
          </div>

          <div className="flex flex-wrap items-center justify-center gap-4">
            <div className="bg-slate-50 border border-slate-200 p-4 rounded-2xl min-w-[150px]">
              <p className="text-2xl font-black text-[#198754]">{commitResult.summary.created_students}</p>
              <p className="text-[11px] text-slate-500 font-semibold uppercase">New Students</p>
            </div>
            <div className="bg-slate-50 border border-slate-200 p-4 rounded-2xl min-w-[150px]">
              <p className="text-2xl font-black text-[#423A8E]">{commitResult.summary.updated_students}</p>
              <p className="text-[11px] text-slate-500 font-semibold uppercase">Updated Students</p>
            </div>
            <div className="bg-slate-50 border border-slate-200 p-4 rounded-2xl min-w-[150px]">
              <p className="text-2xl font-black text-[#423A8E]">{commitResult.summary.created_enrollments}</p>
              <p className="text-[11px] text-slate-500 font-semibold uppercase">Course Enrollments</p>
            </div>
          </div>

          <div className="flex items-center justify-center gap-3 pt-4">
            <Link
              href="/students"
              className="px-5 py-2.5 rounded-xl bg-[#423A8E] hover:bg-[#352e75] text-white font-extrabold text-xs shadow-lg shadow-purple-600/30 transition"
            >
              🎓 View Students &amp; Roster ➔
            </Link>
            <Link
              href="/courses"
              className="px-5 py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 font-bold text-xs transition"
            >
              📚 Courses &amp; Matrix
            </Link>
            <button
              onClick={handleReset}
              className="px-4 py-2.5 rounded-xl bg-slate-50 hover:bg-slate-100 text-slate-500 font-semibold text-xs border border-slate-200 transition"
            >
              Upload Another File
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
