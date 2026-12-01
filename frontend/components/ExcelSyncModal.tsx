"use client";

import React, { useState, useEffect } from "react";
import { api, apiFetchRaw } from "@/lib/api";

interface ExcelSyncModalProps {
  isOpen: boolean;
  onClose: () => void;
  defaultModule?: "students" | "courses" | "marks" | "copo";
  assessmentId?: number;
  courseId?: number;
  onSuccess?: () => void;
}

export function ExcelSyncModal({
  isOpen,
  onClose,
  defaultModule = "students",
  assessmentId,
  courseId,
  onSuccess,
}: ExcelSyncModalProps) {
  const [selectedModule, setSelectedModule] = useState<"students" | "courses" | "marks" | "copo">(defaultModule);
  const [selectedSemester, setSelectedSemester] = useState<number | undefined>(2); // Default to Semester 2
  
  const [targetAssessmentId, setTargetAssessmentId] = useState<string>(assessmentId ? String(assessmentId) : "");
  const [targetCourseId, setTargetCourseId] = useState<string>(courseId ? String(courseId) : "");
  
  const [courseOptions, setCourseOptions] = useState<Array<{ id: number; code: string; title: string; semester?: number }>>([]);
  const [assessmentOptions, setAssessmentOptions] = useState<Array<{ id: number; name: string; course_code: string; term: string; semester?: number }>>([]);
  const [loadingOptions, setLoadingOptions] = useState(false);

  const [file, setFile] = useState<File | null>(null);
  const [isSyncing, setIsSyncing] = useState(false);
  const [syncResult, setSyncResult] = useState<{
    created?: number;
    updated?: number;
    upserted?: number;
    total_processed?: number;
    errors?: string[];
  } | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    setSelectedModule(defaultModule);
    if (assessmentId) setTargetAssessmentId(String(assessmentId));
    if (courseId) setTargetCourseId(String(courseId));
  }, [isOpen, defaultModule, assessmentId, courseId]);

  useEffect(() => {
    if (!isOpen) return;
    setLoadingOptions(true);
    Promise.all([
      api.listExcelCourseOptions(selectedSemester).catch(() => []),
      api.listExcelAssessmentOptions(selectedSemester).catch(() => []),
    ])
      .then(([cOpts, aOpts]) => {
        setCourseOptions(cOpts || []);
        setAssessmentOptions(aOpts || []);
        if (cOpts && cOpts.length > 0) {
          setTargetCourseId(String(cOpts[0].id));
        } else {
          setTargetCourseId("");
        }
        if (aOpts && aOpts.length > 0) {
          setTargetAssessmentId(String(aOpts[0].id));
        } else {
          setTargetAssessmentId("");
        }
      })
      .finally(() => setLoadingOptions(false));
  }, [isOpen, selectedSemester]);

  if (!isOpen) return null;

  const handleDownloadTemplate = async () => {
    setErrorMsg(null);
    try {
      if (selectedModule === "students") {
        await api.downloadPath("/sync/excel/templates/students", "students_template.xlsx");
      } else if (selectedModule === "courses") {
        await api.downloadPath("/sync/excel/templates/courses", "courses_template.xlsx");
      } else if (selectedModule === "copo") {
        if (!targetCourseId) {
          setErrorMsg("Please select a Semester course to download its CO-PO matrix template.");
          return;
        }
        await api.downloadPath(`/sync/excel/templates/copo-matrix/${Number(targetCourseId)}`, `copo_matrix_course_${targetCourseId}.xlsx`);
      } else if (selectedModule === "marks") {
        if (!targetAssessmentId) {
          setErrorMsg("Please select an Assessment to download its marks template.");
          return;
        }
        await api.downloadPath(`/assessments/${targetAssessmentId}/marks/template`, `marks_template_${targetAssessmentId}.xlsx`);
      }
    } catch (err: any) {
      setErrorMsg(err?.message || "Failed to download template.");
    }
  };

  const handleSync = async () => {
    if (!file) {
      setErrorMsg("Please select an Excel (.xlsx) file first.");
      return;
    }
    setIsSyncing(true);
    setErrorMsg(null);
    setSyncResult(null);

    try {
      let res: any;
      if (selectedModule === "students") {
        res = await api.uploadStudentsExcel(file);
      } else if (selectedModule === "courses") {
        res = await api.uploadCoursesExcel(file);
      } else if (selectedModule === "marks") {
        if (!targetAssessmentId) {
          throw new Error("Target Assessment selection is required for syncing marks.");
        }
        const fd = new FormData();
        fd.append("file", file);
        const response = await apiFetchRaw(`/assessments/${targetAssessmentId}/marks/import`, {
          method: "POST",
          body: fd,
        });
        if (!response.ok) {
          const errData = await response.json();
          throw new Error(errData.detail || "Failed to import marks");
        }
        res = await response.json();
        res.created = res.upserted;
        res.success = true;
      }
      setSyncResult(res);
      if (onSuccess && res?.success) {
        onSuccess();
      }
    } catch (err: any) {
      setErrorMsg(err.message || "Failed to sync Excel file.");
    } finally {
      setIsSyncing(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-50 backdrop-blur-md p-4">
      <div className="bg-slate-50 border border-slate-200 text-[#1e2432] rounded-2xl shadow-2xl max-w-xl w-full p-6 space-y-6">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-slate-200 pb-4">
          <div className="flex items-center space-x-3">
            <div className="h-10 w-10 rounded-xl bg-[#198754]/10 border border-[#198754]/30 flex items-center justify-center text-xl text-[#198754]">
              ⚡
            </div>
            <div>
              <h2 className="text-lg font-extrabold text-[#1e2432]">Excel Sync Hub</h2>
              <p className="text-xs text-slate-500">Bulk import & sync system data via Excel spreadsheets</p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="text-slate-500 hover:text-[#1e2432] text-xl p-1 rounded-lg hover:bg-slate-100 transition"
          >
            ✕
          </button>
        </div>

        {/* Semester Filter Bar */}
        <div className="flex items-center justify-between bg-slate-100 p-2.5 rounded-xl border border-slate-200">
          <span className="text-xs font-bold text-slate-700 flex items-center gap-1.5">
            <span>📅 Filter by Semester:</span>
          </span>
          <div className="flex items-center gap-1">
            {[undefined, 1, 2, 3, 4, 5, 6].map((sem) => (
              <button
                key={sem ?? "all"}
                type="button"
                onClick={() => setSelectedSemester(sem)}
                className={`px-2.5 py-1 rounded-lg text-xs font-bold transition ${
                  selectedSemester === sem
                    ? "bg-[#423A8E] text-white shadow"
                    : "bg-slate-50 text-slate-500 hover:text-[#1e2432]"
                }`}
              >
                {sem === undefined ? "All" : `Sem ${sem}`}
              </button>
            ))}
          </div>
        </div>

        {/* 4 Module Selection Grid */}
        <div className="space-y-2">
          <label className="text-[11px] font-bold text-slate-500 uppercase tracking-wider">Select Sync Module</label>
          <div className="grid grid-cols-2 gap-2.5">
            {/* Students */}
            <button
              type="button"
              onClick={() => { setSelectedModule("students"); setSyncResult(null); setFile(null); setErrorMsg(null); }}
              className={`p-3 rounded-xl border text-xs font-bold transition flex items-center space-x-2.5 ${
                selectedModule === "students"
                  ? "bg-[#423A8E]/10 border-[#423A8E] text-[#423A8E] shadow-md"
                  : "bg-slate-100 border-slate-200 text-slate-500 hover:border-slate-300 hover:text-slate-800"
              }`}
            >
              <span className="text-base">🎓</span>
              <span>Students Roster</span>
            </button>

            {/* Courses */}
            <button
              type="button"
              onClick={() => { setSelectedModule("courses"); setSyncResult(null); setFile(null); setErrorMsg(null); }}
              className={`p-3 rounded-xl border text-xs font-bold transition flex items-center space-x-2.5 ${
                selectedModule === "courses"
                  ? "bg-[#423A8E]/10 border-[#423A8E] text-[#423A8E] shadow-md"
                  : "bg-slate-100 border-slate-200 text-slate-500 hover:border-slate-300 hover:text-slate-800"
              }`}
            >
              <span className="text-base">📚</span>
              <span>Courses Catalog</span>
            </button>

            {/* Assessment Marks */}
            <button
              type="button"
              onClick={() => { setSelectedModule("marks"); setSyncResult(null); setFile(null); setErrorMsg(null); }}
              className={`p-3 rounded-xl border text-xs font-bold transition flex items-center space-x-2.5 ${
                selectedModule === "marks"
                  ? "bg-[#423A8E]/10 border-[#423A8E] text-[#423A8E] shadow-md"
                  : "bg-slate-100 border-slate-200 text-slate-500 hover:border-slate-300 hover:text-slate-800"
              }`}
            >
              <span className="text-base">📝</span>
              <span>Assessment Marks</span>
            </button>

            {/* CO-PO Matrix */}
            <button
              type="button"
              onClick={() => { setSelectedModule("copo"); setSyncResult(null); setFile(null); setErrorMsg(null); }}
              className={`p-3 rounded-xl border text-xs font-bold transition flex items-center space-x-2.5 ${
                selectedModule === "copo"
                  ? "bg-[#423A8E]/10 border-[#423A8E] text-[#423A8E] shadow-md"
                  : "bg-slate-100 border-slate-200 text-slate-500 hover:border-slate-300 hover:text-slate-800"
              }`}
            >
              <span className="text-base">🎯</span>
              <span>CO-PO Matrix</span>
            </button>
          </div>
        </div>

        {/* Dynamic Context Selectors filtered by Semester */}
        {selectedModule === "marks" && (
          <div className="space-y-1.5 bg-slate-100 p-3.5 rounded-xl border border-slate-300">
            <div className="flex items-center justify-between">
              <label className="text-[11px] font-extrabold text-[#423A8E] uppercase tracking-wider">
                Select Assessment {selectedSemester ? `(Sem ${selectedSemester} Courses)` : ""}
              </label>
              <span className="text-[10px] text-slate-500">{assessmentOptions.length} available</span>
            </div>
            {loadingOptions ? (
              <div className="text-xs text-slate-500 animate-pulse">Filtering assessments...</div>
            ) : assessmentOptions.length > 0 ? (
              <select
                value={targetAssessmentId}
                onChange={(e) => setTargetAssessmentId(e.target.value)}
                className="w-full bg-slate-50 border border-slate-300 rounded-xl px-3 py-2 text-xs text-[#1e2432] focus:outline-none focus:border-[#423A8E] font-semibold"
              >
                {assessmentOptions.map((asm) => (
                  <option key={asm.id} value={asm.id}>
                    {asm.course_code}: {asm.name} ({asm.term})
                  </option>
                ))}
              </select>
            ) : (
              <div className="text-xs text-amber-700 bg-amber-500/10 p-2 rounded border border-amber-500/20">
                No active assessments found for {selectedSemester ? `Semester ${selectedSemester}` : "selected criteria"}. Try switching the semester filter above or create a new assessment.
              </div>
            )}
          </div>
        )}

        {selectedModule === "copo" && (
          <div className="space-y-1.5 bg-slate-100 p-3.5 rounded-xl border border-slate-300">
            <div className="flex items-center justify-between">
              <label className="text-[11px] font-extrabold text-[#423A8E] uppercase tracking-wider">
                Select Course {selectedSemester ? `(Sem ${selectedSemester})` : ""}
              </label>
              <span className="text-[10px] text-slate-500">{courseOptions.length} courses</span>
            </div>
            {loadingOptions ? (
              <div className="text-xs text-slate-500 animate-pulse">Filtering courses...</div>
            ) : courseOptions.length > 0 ? (
              <select
                value={targetCourseId}
                onChange={(e) => setTargetCourseId(e.target.value)}
                className="w-full bg-slate-50 border border-slate-300 rounded-xl px-3 py-2 text-xs text-[#1e2432] focus:outline-none focus:border-[#423A8E] font-semibold"
              >
                {courseOptions.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.code} - {c.title}
                  </option>
                ))}
              </select>
            ) : (
              <div className="text-xs text-amber-700 bg-amber-500/10 p-2 rounded border border-amber-500/20">
                No courses found for {selectedSemester ? `Semester ${selectedSemester}` : "selected criteria"}.
              </div>
            )}
          </div>
        )}

        {/* Download Template Step */}
        <div className="bg-slate-100 border border-slate-200 rounded-xl p-4 flex items-center justify-between">
          <div>
            <div className="text-xs font-extrabold text-slate-800">1. Download Template</div>
            <div className="text-[11px] text-slate-500">Get pre-formatted .xlsx with headers & validation</div>
          </div>
          <button
            onClick={handleDownloadTemplate}
            className="px-3.5 py-2 bg-slate-100 hover:bg-slate-200 text-[#423A8E] border border-[#423A8E]/30 rounded-xl text-xs font-bold transition flex items-center space-x-1.5 shadow-sm active:scale-95"
          >
            <span>📥</span>
            <span>Download Template</span>
          </button>
        </div>

        {/* Upload File Step */}
        <div className="space-y-2">
          <label className="text-[11px] font-bold text-slate-500 uppercase tracking-wider">2. Upload & Sync Spreadsheet</label>
          <div className="border-2 border-dashed border-slate-300 hover:border-[#423A8E]/50 rounded-xl p-5 text-center transition bg-slate-100 cursor-pointer">
            <input
              type="file"
              accept=".xlsx,.xls"
              onChange={(e) => setFile(e.target.files?.[0] || null)}
              className="hidden"
              id="excel-file-input"
            />
            <label htmlFor="excel-file-input" className="cursor-pointer space-y-1 block">
              <div className="text-3xl">📁</div>
              <div className="text-xs text-slate-700">
                {file ? <span className="font-bold text-[#423A8E]">{file.name}</span> : "Click to browse or drop .xlsx file"}
              </div>
              <div className="text-[10px] text-slate-500">Supports .xlsx spreadsheets</div>
            </label>
          </div>
        </div>

        {errorMsg && (
          <div className="bg-[#DC3545]/10 border border-[#DC3545]/30 text-[#DC3545] text-xs p-3 rounded-xl font-medium">
            ⚠️ {errorMsg}
          </div>
        )}

        {/* Sync Summary Result */}
        {syncResult && (
          <div className="bg-[#198754]/10 border border-[#198754]/30 rounded-xl p-4 space-y-2">
            <div className="flex items-center space-x-2 text-[#198754] font-bold text-xs">
              <span>✅ Sync Completed Successfully!</span>
            </div>
            <div className="grid grid-cols-3 gap-2 text-center text-xs">
              <div className="bg-slate-50 p-2 rounded-xl border border-slate-200">
                <div className="text-slate-500 text-[10px] font-bold uppercase">Created</div>
                <div className="text-sm font-black text-[#198754]">{syncResult.created ?? syncResult.upserted ?? 0}</div>
              </div>
              <div className="bg-slate-50 p-2 rounded-xl border border-slate-200">
                <div className="text-slate-500 text-[10px] font-bold uppercase">Updated</div>
                <div className="text-sm font-black text-[#0D6EFD]">{syncResult.updated ?? 0}</div>
              </div>
              <div className="bg-slate-50 p-2 rounded-xl border border-slate-200">
                <div className="text-slate-500 text-[10px] font-bold uppercase">Total</div>
                <div className="text-sm font-black text-slate-800">{syncResult.total_processed ?? syncResult.created ?? 0}</div>
              </div>
            </div>

            {syncResult.errors && syncResult.errors.length > 0 && (
              <div className="mt-2 space-y-1 text-xs text-amber-700">
                <div className="font-semibold text-[11px]">Row Warnings ({syncResult.errors.length}):</div>
                <ul className="max-h-24 overflow-y-auto space-y-0.5 list-disc pl-4 text-slate-700 text-[11px]">
                  {syncResult.errors.map((err, i) => (
                    <li key={i}>{err}</li>
                  ))}
                </ul>
              </div>
            )}
          </div>
        )}

        {/* Action Buttons */}
        <div className="flex items-center justify-end space-x-3 border-t border-slate-200 pt-4">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl text-xs font-bold transition"
          >
            Close
          </button>
          <button
            type="button"
            disabled={!file || isSyncing}
            onClick={handleSync}
            className="px-5 py-2 bg-[#423A8E] hover:bg-[#352e75] disabled:opacity-50 text-white font-bold rounded-xl text-xs transition flex items-center space-x-1.5 shadow-lg shadow-purple-600/30 active:scale-95"
          >
            {isSyncing ? (
              <span>Syncing...</span>
            ) : (
              <>
                <span>⚡</span>
                <span>Execute Sync</span>
              </>
            )}
          </button>
        </div>
      </div>
    </div>
  );
}
