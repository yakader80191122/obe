"use client";

import { useEffect, useState, useMemo } from "react";
import Link from "next/link";
import { api } from "@/lib/api";

type ChecklistItem = {
  key?: string;
  id?: string;
  label?: string;
  title?: string;
  standard?: string;
  status: "READY" | "ATTENTION_NEEDED" | "NEEDS_ATTENTION" | "INCOMPLETE" | string;
  details?: string;
  detail?: string;
  module_link?: string;
};

type ReadinessData = {
  academic_year: string;
  college_name: string;
  college_code: string;
  nba_readiness_pct: number;
  naac_readiness_pct: number;
  checklist: ChecklistItem[];
};

type SummaryData = {
  academic_year: string;
  college: { name: string; code: string; vision?: string; mission?: string };
  regulations: Array<{ id: number; code: string; year: number; program_name?: string }>;
  departments_count: number;
  programs_count: number;
  students_count: number;
  faculty_count: number;
  courses_count: number;
  placements_count: number;
  progressions_count: number;
  attendance_sessions_count: number;
  lms_topics_count: number;
};

export default function CompliancePage() {
  const [academicYear, setAcademicYear] = useState<string>("2026-2027");
  const [regulations, setRegulations] = useState<any[]>([]);
  const [selectedRegId, setSelectedRegId] = useState<number | null>(null);

  const [readiness, setReadiness] = useState<ReadinessData | null>(null);
  const [summary, setSummary] = useState<SummaryData | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [activeTab, setActiveTab] = useState<"nba" | "naac" | "checklist" | "overview">("nba");

  const [downloadingNba, setDownloadingNba] = useState<boolean>(false);
  const [downloadingNaac, setDownloadingNaac] = useState<boolean>(false);
  const [checklistFilter, setChecklistFilter] = useState<"ALL" | "READY" | "ATTENTION_NEEDED">("ALL");
  const [notification, setNotification] = useState<{ type: "success" | "error" | "info"; msg: string } | null>(null);

  const academicYears = ["2026-2027", "2025-2026", "2024-2025", "2023-2024"];

  const loadData = async (ay = academicYear) => {
    setLoading(true);
    setNotification(null);
    try {
      const [readinessRes, summaryRes, regsRes] = await Promise.all([
        api.getComplianceReadiness(ay),
        api.getComplianceSummary(ay),
        api.listRegulations(1, 100).catch(() => []),
      ]);
      setReadiness(readinessRes);
      setSummary(summaryRes);
      const regsList = Array.isArray(regsRes) ? regsRes : (regsRes?.items || []);
      setRegulations(regsList);
      if (regsList.length > 0 && !selectedRegId) {
        setSelectedRegId(regsList[0].id);
      }
    } catch (err: any) {
      setNotification({
        type: "error",
        msg: err?.message || "Failed to load accreditation compliance data.",
      });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData(academicYear);
  }, [academicYear]);

  const handleDownloadNba = async () => {
    if (!selectedRegId) {
      setNotification({ type: "error", msg: "Please select an academic regulation for NBA SAR export." });
      return;
    }
    setDownloadingNba(true);
    setNotification(null);
    try {
      await api.downloadNbaSar(selectedRegId, academicYear);
      setNotification({
        type: "success",
        msg: "NBA SAR official workbook (.xlsx) downloaded successfully with 5 pre-formatted criteria sheets!",
      });
    } catch (err: any) {
      setNotification({
        type: "error",
        msg: err?.message || "Failed to export NBA SAR workbook.",
      });
    } finally {
      setDownloadingNba(false);
    }
  };

  const handleDownloadNaac = async () => {
    setDownloadingNaac(true);
    setNotification(null);
    try {
      await api.downloadNaacSsr(academicYear);
      setNotification({
        type: "success",
        msg: "NAAC SSR Data Template (.xlsx) downloaded successfully with official Criteria 1, 2, and 5 metrics!",
      });
    } catch (err: any) {
      setNotification({
        type: "error",
        msg: err?.message || "Failed to export NAAC SSR Data Template.",
      });
    } finally {
      setDownloadingNaac(false);
    }
  };

  const filteredChecklist = useMemo(() => {
    if (!readiness?.checklist) return [];
    if (checklistFilter === "ALL") return readiness.checklist;
    if (checklistFilter === "READY") return readiness.checklist.filter((item) => item.status === "READY");
    return readiness.checklist.filter((item) => item.status !== "READY");
  }, [readiness, checklistFilter]);

  const getScoreColor = (score: number) => {
    if (score >= 80) return "text-[#198754] border-[#198754]/30 bg-[#198754]/10";
    if (score >= 50) return "text-amber-700 border-amber-500/40 bg-amber-500/10";
    return "text-[#DC3545] border-[#DC3545]/30 bg-[#DC3545]/10";
  };

  const getBarColor = (score: number) => {
    if (score >= 80) return "bg-emerald-500";
    if (score >= 50) return "bg-amber-500";
    return "bg-rose-500";
  };

  return (
    <div className="min-h-screen bg-[#f4f6fa] text-slate-800 p-6 md:p-8 space-y-8">
      {/* Top Banner / Breadcrumb */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-slate-200 pb-6">
        <div>
          <div className="flex items-center gap-2 mb-1">
            <span className="text-xs font-semibold px-2.5 py-0.5 rounded-full bg-[#423A8E]/10 text-[#423A8E] border border-[#423A8E]/30">
              CAMPUS ERP &amp; ACCREDITATION SUITE • MODULE 7
            </span>
            <span className="text-xs font-semibold px-2.5 py-0.5 rounded-full bg-[#423A8E]/10 text-[#423A8E] border border-[#423A8E]/30">
              NBA SAR &amp; NAAC SSR
            </span>
          </div>
          <h1 className="text-2xl md:text-3xl font-bold tracking-tight text-[#1e2432] flex items-center gap-2">
            <span>🏛️</span> Quality, Accreditation &amp; Compliance Hub
          </h1>
          <p className="text-sm text-slate-500 mt-1 max-w-3xl">
            Audit readiness health checks and official automated multi-tab Excel exporters for National Board of
            Accreditation (NBA Tier I/II SAR) and NAAC Self Study Report (SSR).
          </p>
        </div>

        {/* Global Controls */}
        <div className="flex items-center gap-3">
          <div className="flex items-center gap-2 bg-slate-50 border border-slate-300 rounded-xl px-3 py-1.5 shadow-sm">
            <span className="text-xs text-slate-500 uppercase font-medium">AY:</span>
            <select
              value={academicYear}
              onChange={(e) => setAcademicYear(e.target.value)}
              className="bg-transparent text-sm font-semibold text-[#423A8E] focus:outline-none cursor-pointer"
            >
              {academicYears.map((ay) => (
                <option key={ay} value={ay} className="bg-slate-50 text-slate-800">
                  {ay}
                </option>
              ))}
            </select>
          </div>

          <button
            onClick={() => loadData(academicYear)}
            disabled={loading}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-medium bg-slate-100 hover:bg-slate-200 border border-slate-300 text-slate-800 transition-colors shadow-sm disabled:opacity-50"
          >
            <span className={loading ? "animate-spin" : ""}>🔄</span> Refresh
          </button>
        </div>
      </div>

      {/* Notifications */}
      {notification && (
        <div
          className={`p-4 rounded-xl text-sm flex items-start justify-between border ${
            notification.type === "success"
              ? "bg-[#198754]/10 border-[#198754]/35 text-[#198754]"
              : notification.type === "error"
              ? "bg-[#DC3545]/10 border-[#DC3545]/35 text-[#DC3545]"
              : "bg-[#423A8E]/10 border-[#423A8E]/30 text-[#423A8E]"
          }`}
        >
          <div className="flex items-center gap-2">
            <span>{notification.type === "success" ? "✅" : notification.type === "error" ? "⚠️" : "ℹ️"}</span>
            <p className="font-medium">{notification.msg}</p>
          </div>
          <button
            onClick={() => setNotification(null)}
            className="text-xs opacity-75 hover:opacity-100 font-bold ml-4"
          >
            ✕
          </button>
        </div>
      )}

      {/* Institutional Readiness Overview Cards */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        {/* NBA SAR Readiness */}
        <div className="bg-slate-50 border border-slate-200 rounded-2xl p-6 relative overflow-hidden backdrop-blur-sm hover:border-slate-300 transition-all">
          <div className="flex items-start justify-between">
            <div>
              <span className="text-xs uppercase tracking-wider font-semibold text-slate-500">
                NBA TIER I / II SAR
              </span>
              <h3 className="text-lg font-bold text-[#1e2432] mt-1">NBA SAR Readiness</h3>
            </div>
            <span
              className={`text-xs px-2.5 py-1 rounded-full border font-semibold ${getScoreColor(
                readiness?.nba_readiness_pct || 0
              )}`}
            >
              {(readiness?.nba_readiness_pct || 0) >= 80
                ? "AUDIT READY"
                : (readiness?.nba_readiness_pct || 0) >= 50
                ? "IN PROGRESS"
                : "ATTENTION NEEDED"}
            </span>
          </div>

          <div className="mt-4 flex items-baseline gap-2">
            <span className="text-4xl font-extrabold text-[#1e2432] tracking-tight">
              {readiness ? Math.round(readiness.nba_readiness_pct) : "--"}
            </span>
            <span className="text-slate-500 font-semibold">%</span>
            <span className="text-xs text-slate-500 ml-auto font-medium">Criteria 1 - 4 Synthesized</span>
          </div>

          {/* Progress Bar */}
          <div className="w-full bg-slate-100 rounded-full h-2 mt-3 overflow-hidden">
            <div
              className={`h-2 rounded-full transition-all duration-500 ${getBarColor(
                readiness?.nba_readiness_pct || 0
              )}`}
              style={{ width: `${Math.min(100, readiness?.nba_readiness_pct || 0)}%` }}
            />
          </div>

          <div className="mt-4 pt-4 border-t border-slate-200 grid grid-cols-2 gap-2 text-xs text-slate-700">
            <div className="flex items-center gap-1.5">
              <span>🎯</span>
              <span>PEOs &amp; Mission Mapping</span>
            </div>
            <div className="flex items-center gap-1.5">
              <span>📖</span>
              <span>LMS &amp; Delivery Matrix</span>
            </div>
            <div className="flex items-center gap-1.5">
              <span>📊</span>
              <span>CO-PO Attainment &amp; CQI</span>
            </div>
            <div className="flex items-center gap-1.5">
              <span>💼</span>
              <span>Placement &amp; CTC Records</span>
            </div>
          </div>
        </div>

        {/* NAAC SSR Readiness */}
        <div className="bg-slate-50 border border-slate-200 rounded-2xl p-6 relative overflow-hidden backdrop-blur-sm hover:border-slate-300 transition-all">
          <div className="flex items-start justify-between">
            <div>
              <span className="text-xs uppercase tracking-wider font-semibold text-slate-500">
                NAAC SSR DATA TEMPLATE
              </span>
              <h3 className="text-lg font-bold text-[#1e2432] mt-1">NAAC SSR Readiness</h3>
            </div>
            <span
              className={`text-xs px-2.5 py-1 rounded-full border font-semibold ${getScoreColor(
                readiness?.naac_readiness_pct || 0
              )}`}
            >
              {(readiness?.naac_readiness_pct || 0) >= 80
                ? "DATA COMPILED"
                : (readiness?.naac_readiness_pct || 0) >= 50
                ? "IN PROGRESS"
                : "DATA GAPS"}
            </span>
          </div>

          <div className="mt-4 flex items-baseline gap-2">
            <span className="text-4xl font-extrabold text-[#1e2432] tracking-tight">
              {readiness ? Math.round(readiness.naac_readiness_pct) : "--"}
            </span>
            <span className="text-slate-500 font-semibold">%</span>
            <span className="text-xs text-slate-500 ml-auto font-medium">Metrics 1.1, 2.6, 5.2</span>
          </div>

          {/* Progress Bar */}
          <div className="w-full bg-slate-100 rounded-full h-2 mt-3 overflow-hidden">
            <div
              className={`h-2 rounded-full transition-all duration-500 ${getBarColor(
                readiness?.naac_readiness_pct || 0
              )}`}
              style={{ width: `${Math.min(100, readiness?.naac_readiness_pct || 0)}%` }}
            />
          </div>

          <div className="mt-4 pt-4 border-t border-slate-200 grid grid-cols-2 gap-2 text-xs text-slate-700">
            <div className="flex items-center gap-1.5">
              <span>📚</span>
              <span>Metric 1.1 Curricular</span>
            </div>
            <div className="flex items-center gap-1.5">
              <span>📈</span>
              <span>Metric 2.6 Learning Outcomes</span>
            </div>
            <div className="flex items-center gap-1.5">
              <span>🎓</span>
              <span>Metric 5.2 Student Progression</span>
            </div>
            <div className="flex items-center gap-1.5">
              <span>📋</span>
              <span>Institutional Profile Sheets</span>
            </div>
          </div>
        </div>

        {/* AI SSR Qualitative Assistant Callout */}
        <div className="bg-gradient-to-br from-[#423A8E]/10 via-[#0D6EFD]/8 to-[#00CCCD]/10 border border-[#423A8E]/30 rounded-2xl p-6 relative overflow-hidden backdrop-blur-sm flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between">
              <span className="text-xs uppercase tracking-wider font-semibold text-[#423A8E]">
                QUALITATIVE NARRATIVES
              </span>
              <span className="text-xs px-2 py-0.5 rounded-full bg-[#423A8E]/10 text-[#423A8E] font-medium border border-[#423A8E]/30">
                AI Powered
              </span>
            </div>
            <h3 className="text-lg font-bold text-[#1e2432] mt-1">NAAC SSR Narrative Generator</h3>
            <p className="text-xs text-slate-500 mt-2 leading-relaxed">
              Craft official Criterion 2.6 qualitative narratives detailing learning outcomes, Blooms taxonomy
              spread, and continuous CQI remediation using AI synthesis.
            </p>
          </div>

          <div className="mt-4 pt-3 border-t border-[#423A8E]/30">
            <Link
              href="/cqi/ssr"
              className="inline-flex items-center justify-center gap-2 w-full py-2 px-3 rounded-xl text-xs font-semibold bg-[#423A8E] hover:bg-[#352e75] text-white transition-colors shadow-lg shadow-indigo-600/20"
            >
              <span>✍️</span> Open AI SSR Narrative Writer &rarr;
            </Link>
          </div>
        </div>
      </div>

      {/* Tab Navigation */}
      <div className="flex border-b border-slate-200 space-x-2">
        <button
          onClick={() => setActiveTab("nba")}
          className={`pb-3 px-4 text-sm font-semibold transition-colors border-b-2 flex items-center gap-2 ${
            activeTab === "nba"
              ? "border-[#423A8E] text-[#423A8E]"
              : "border-transparent text-slate-500 hover:text-slate-800"
          }`}
        >
          <span>📘</span> NBA SAR Exporter
        </button>
        <button
          onClick={() => setActiveTab("naac")}
          className={`pb-3 px-4 text-sm font-semibold transition-colors border-b-2 flex items-center gap-2 ${
            activeTab === "naac"
              ? "border-[#423A8E] text-[#423A8E]"
              : "border-transparent text-slate-500 hover:text-slate-800"
          }`}
        >
          <span>📗</span> NAAC SSR Exporter
        </button>
        <button
          onClick={() => setActiveTab("checklist")}
          className={`pb-3 px-4 text-sm font-semibold transition-colors border-b-2 flex items-center gap-2 ${
            activeTab === "checklist"
              ? "border-[#423A8E] text-[#423A8E]"
              : "border-transparent text-slate-500 hover:text-slate-800"
          }`}
        >
          <span>🛡️</span> Audit Readiness Checklist
          {readiness && (
            <span className="text-xs px-2 py-0.2 rounded-full bg-slate-100 text-slate-700 font-mono">
              {readiness.checklist.filter((i) => i.status === "READY").length}/{readiness.checklist.length}
            </span>
          )}
        </button>
        <button
          onClick={() => setActiveTab("overview")}
          className={`pb-3 px-4 text-sm font-semibold transition-colors border-b-2 flex items-center gap-2 ${
            activeTab === "overview"
              ? "border-[#423A8E] text-[#423A8E]"
              : "border-transparent text-slate-500 hover:text-slate-800"
          }`}
        >
          <span>📊</span> Institutional Overview
        </button>
      </div>

      {/* Tab 1: NBA SAR Exporter */}
      {activeTab === "nba" && (
        <div className="space-y-6">
          <div className="bg-slate-50 border border-slate-200 rounded-2xl p-6">
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-6 border-b border-slate-200">
              <div>
                <h3 className="text-lg font-bold text-[#1e2432] flex items-center gap-2">
                  <span>📘</span> National Board of Accreditation (NBA) Self-Assessment Report
                </h3>
                <p className="text-xs text-slate-500 mt-1 max-w-2xl">
                  Automated generation of NBA Tier-I/II SAR Excel workbooks with official multi-sheet architecture
                  covering Criterion 1 through Criterion 4.
                </p>
              </div>

              {/* Regulation Selector */}
              <div className="flex items-center gap-3">
                <label className="text-xs font-semibold text-slate-700">Target Regulation:</label>
                <select
                  value={selectedRegId || ""}
                  onChange={(e) => setSelectedRegId(Number(e.target.value))}
                  className="bg-slate-100 border border-slate-300 text-sm font-medium text-[#1e2432] rounded-xl px-3 py-1.5 focus:outline-none focus:border-[#423A8E]"
                >
                  {regulations.map((reg) => (
                    <option key={reg.id} value={reg.id}>
                      {reg.code} ({reg.program_name || `Program #${reg.program_id}`}, {reg.year})
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {/* Criteria Sheet Breakdown Grid */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 my-6">
              <div className="p-4 rounded-xl bg-white border border-slate-200">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold px-2 py-0.5 rounded bg-[#423A8E]/10 text-[#423A8E] font-mono">
                    Sheet 1 &amp; 2
                  </span>
                  <span className="text-xs text-[#198754] font-semibold flex items-center gap-1">
                    <span>✓</span> Formatted Headers
                  </span>
                </div>
                <h4 className="text-sm font-bold text-[#1e2432] mt-2">Executive Summary &amp; Criterion 1</h4>
                <p className="text-xs text-slate-500 mt-1">
                  Institutional profile, Vision &amp; Mission, Program Educational Objectives (PEOs), and PEO-to-Mission
                  correlation mapping matrix with rationales.
                </p>
              </div>

              <div className="p-4 rounded-xl bg-white border border-slate-200">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold px-2 py-0.5 rounded bg-[#0D6EFD]/10 text-[#0D6EFD] font-mono">
                    Sheet 3
                  </span>
                  <span className="text-xs text-[#198754] font-semibold flex items-center gap-1">
                    <span>✓</span> LMS Linked
                  </span>
                </div>
                <h4 className="text-sm font-bold text-[#1e2432] mt-2">Criterion 2: Curriculum &amp; Teaching-Learning</h4>
                <p className="text-xs text-slate-500 mt-1">
                  Course offerings, credits, Course Outcomes (COs) with Bloom taxonomy levels, CO-PO articulation
                  matrix, and lecture delivery completion logs.
                </p>
              </div>

              <div className="p-4 rounded-xl bg-white border border-slate-200">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold px-2 py-0.5 rounded bg-[#423A8E]/10 text-[#423A8E] font-mono">
                    Sheet 4
                  </span>
                  <span className="text-xs text-[#198754] font-semibold flex items-center gap-1">
                    <span>✓</span> Direct + Indirect
                  </span>
                </div>
                <h4 className="text-sm font-bold text-[#1e2432] mt-2">Criterion 3: Attainment &amp; CQI Actions</h4>
                <p className="text-xs text-slate-500 mt-1">
                  CO target thresholds, direct assessment attainment levels, indirect surveys, final PO attainment
                  syntheses, and continuous quality improvement (CQI) actions.
                </p>
              </div>

              <div className="p-4 rounded-xl bg-white border border-slate-200">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold px-2 py-0.5 rounded bg-[#198754]/10 text-[#198754] font-mono">
                    Sheet 5
                  </span>
                  <span className="text-xs text-[#198754] font-semibold flex items-center gap-1">
                    <span>✓</span> CTC Analytics
                  </span>
                </div>
                <h4 className="text-sm font-bold text-[#1e2432] mt-2">Criterion 4: Students' Performance &amp; Career</h4>
                <p className="text-xs text-slate-500 mt-1">
                  Placement offers, company tiers, median and highest CTC (LPA), higher studies admissions (GATE, GRE,
                  CAT), and student entrepreneurship ventures.
                </p>
              </div>
            </div>

            {/* Action Download Bar */}
            <div className="p-4 rounded-xl bg-gradient-to-r from-[#423A8E]/10 to-[#00CCCD]/10 border border-[#423A8E]/30 flex flex-col md:flex-row md:items-center justify-between gap-4">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-indigo-600/30 border border-[#423A8E]/30 flex items-center justify-center text-xl">
                  📑
                </div>
                <div>
                  <h4 className="text-sm font-bold text-[#1e2432]">Ready to Export Official NBA SAR Workbook</h4>
                  <p className="text-xs text-slate-500">
                    Generates a styled, auto-width Excel file with professional color themes and formula-ready tables.
                  </p>
                </div>
              </div>

              <button
                onClick={handleDownloadNba}
                disabled={downloadingNba || !selectedRegId}
                className="flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl font-semibold text-sm bg-[#423A8E] hover:bg-[#352e75] text-white shadow-lg shadow-indigo-600/20 transition-all disabled:opacity-50"
              >
                {downloadingNba ? (
                  <>
                    <span className="animate-spin">🔄</span> Compiling SAR Workbook...
                  </>
                ) : (
                  <>
                    <span>⬇️</span> Download Official NBA SAR (.xlsx)
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Tab 2: NAAC SSR Exporter */}
      {activeTab === "naac" && (
        <div className="space-y-6">
          <div className="bg-slate-50 border border-slate-200 rounded-2xl p-6">
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-6 border-b border-slate-200">
              <div>
                <h3 className="text-lg font-bold text-[#1e2432] flex items-center gap-2">
                  <span>📗</span> NAAC Self-Study Report (SSR) Official Data Template
                </h3>
                <p className="text-xs text-slate-500 mt-1 max-w-2xl">
                  Automated generation of official NAAC Data Templates in standard format for Criterion 1, Criterion
                  2, and Criterion 5 data metrics.
                </p>
              </div>

              <div className="flex items-center gap-2 text-xs text-slate-500">
                <span>Academic Year:</span>
                <span className="font-semibold text-[#423A8E] font-mono px-2 py-1 rounded bg-slate-100 border border-slate-300">
                  {academicYear}
                </span>
              </div>
            </div>

            {/* Metrics Breakdown Grid */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 my-6">
              <div className="p-4 rounded-xl bg-white border border-slate-200">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold px-2 py-0.5 rounded bg-[#423A8E]/10 text-[#423A8E] font-mono">
                    Criterion 1
                  </span>
                  <span className="text-xs text-[#198754] font-semibold flex items-center gap-1">
                    <span>✓</span> Metric 1.1.1
                  </span>
                </div>
                <h4 className="text-sm font-bold text-[#1e2432] mt-2">Curricular Aspects</h4>
                <p className="text-xs text-slate-500 mt-1">
                  Program codes, semester offerings, credit allocations, and course syllabus structures mapped across
                  all departments.
                </p>
              </div>

              <div className="p-4 rounded-xl bg-white border border-slate-200">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold px-2 py-0.5 rounded bg-[#423A8E]/10 text-[#423A8E] font-mono">
                    Criterion 2
                  </span>
                  <span className="text-xs text-[#198754] font-semibold flex items-center gap-1">
                    <span>✓</span> Metric 2.6.1 &amp; 2.6.2
                  </span>
                </div>
                <h4 className="text-sm font-bold text-[#1e2432] mt-2">Teaching-Learning &amp; Evaluation</h4>
                <p className="text-xs text-slate-500 mt-1">
                  Course Outcomes (COs) stated and displayed, Bloom's level distribution, direct exam evaluations, and
                  student attainment tracking.
                </p>
              </div>

              <div className="p-4 rounded-xl bg-white border border-slate-200">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold px-2 py-0.5 rounded bg-[#198754]/10 text-[#198754] font-mono">
                    Criterion 5
                  </span>
                  <span className="text-xs text-[#198754] font-semibold flex items-center gap-1">
                    <span>✓</span> Metric 5.2.1 &amp; 5.2.2
                  </span>
                </div>
                <h4 className="text-sm font-bold text-[#1e2432] mt-2">Student Support &amp; Progression</h4>
                <p className="text-xs text-slate-500 mt-1">
                  Graduating students placed in campus recruitments, qualifying competitive examinations (GATE/GRE/NET),
                  and progressing to higher education institutions.
                </p>
              </div>

              <div className="p-4 rounded-xl bg-white border border-slate-200">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold px-2 py-0.5 rounded bg-amber-500/20 text-amber-700 font-mono">
                    Profile Sheet
                  </span>
                  <span className="text-xs text-[#198754] font-semibold flex items-center gap-1">
                    <span>✓</span> Enrolment Stats
                  </span>
                </div>
                <h4 className="text-sm font-bold text-[#1e2432] mt-2">Institution Extended Profile</h4>
                <p className="text-xs text-slate-500 mt-1">
                  Total student enrolments, faculty cadre strength, active courses taught, and lecture delivery session
                  logs for compliance verification.
                </p>
              </div>
            </div>

            {/* Qualitative Narrative Notice */}
            <div className="mb-6 p-4 rounded-xl bg-[#423A8E]/10 border border-[#423A8E]/30 flex items-center justify-between">
              <div className="flex items-center gap-3">
                <span className="text-2xl">✍️</span>
                <div>
                  <h4 className="text-xs font-bold text-[#423A8E]">Need Qualitative Narratives for Metric 2.6?</h4>
                  <p className="text-xs text-slate-500">
                    Use our AI SSR Narrative Assistant to draft descriptive institutional statements with live OBE
                    attainment data.
                  </p>
                </div>
              </div>
              <Link
                href="/cqi/ssr"
                className="px-3 py-1.5 rounded-lg text-xs font-semibold bg-[#423A8E] hover:bg-[#352e75] text-white transition-colors"
              >
                Draft SSR Narrative &rarr;
              </Link>
            </div>

            {/* Action Download Bar */}
            <div className="p-4 rounded-xl bg-gradient-to-r from-emerald-950/40 to-[#00CCCD]/10 border border-[#198754]/30 flex flex-col md:flex-row md:items-center justify-between gap-4">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-emerald-600/30 border border-[#198754]/30 flex items-center justify-center text-xl">
                  📊
                </div>
                <div>
                  <h4 className="text-sm font-bold text-[#1e2432]">Ready to Export NAAC SSR Data Template</h4>
                  <p className="text-xs text-slate-500">
                    Generates a pre-formatted Excel workbook aligned with official NAAC portal upload criteria.
                  </p>
                </div>
              </div>

              <button
                onClick={handleDownloadNaac}
                disabled={downloadingNaac}
                className="flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl font-semibold text-sm bg-[#198754] hover:bg-[#157347] text-white shadow-lg shadow-emerald-600/20 transition-all disabled:opacity-50"
              >
                {downloadingNaac ? (
                  <>
                    <span className="animate-spin">🔄</span> Compiling SSR Data Template...
                  </>
                ) : (
                  <>
                    <span>⬇️</span> Download Official NAAC SSR (.xlsx)
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Tab 3: Audit Readiness Checklist */}
      {activeTab === "checklist" && (
        <div className="space-y-6">
          <div className="bg-slate-50 border border-slate-200 rounded-2xl p-6">
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-6 border-b border-slate-200">
              <div>
                <h3 className="text-lg font-bold text-[#1e2432] flex items-center gap-2">
                  <span>🛡️</span> Institutional Audit Readiness &amp; Governance Checklist
                </h3>
                <p className="text-xs text-slate-500 mt-1 max-w-2xl">
                  Real-time validation of essential institutional documents, outcome definitions, syllabus maps,
                  delivery logs, and CQI closing loops required by peer review committees.
                </p>
              </div>

              {/* Filter Pills */}
              <div className="flex items-center gap-1 bg-white p-1 rounded-xl border border-slate-200 text-xs">
                <button
                  onClick={() => setChecklistFilter("ALL")}
                  className={`px-3 py-1 rounded-lg font-semibold transition-colors ${
                    checklistFilter === "ALL" ? "bg-[#423A8E] text-white" : "text-slate-500 hover:text-[#1e2432]"
                  }`}
                >
                  All ({readiness?.checklist.length || 0})
                </button>
                <button
                  onClick={() => setChecklistFilter("READY")}
                  className={`px-3 py-1 rounded-lg font-semibold transition-colors ${
                    checklistFilter === "READY" ? "bg-[#198754] text-white" : "text-slate-500 hover:text-[#1e2432]"
                  }`}
                >
                  Ready ({readiness?.checklist.filter((i) => i.status === "READY").length || 0})
                </button>
                <button
                  onClick={() => setChecklistFilter("ATTENTION_NEEDED")}
                  className={`px-3 py-1 rounded-lg font-semibold transition-colors ${
                    checklistFilter === "ATTENTION_NEEDED"
                      ? "bg-[#DC3545] text-white"
                      : "text-slate-500 hover:text-[#1e2432]"
                  }`}
                >
                  Action Needed ({readiness?.checklist.filter((i) => i.status !== "READY").length || 0})
                </button>
              </div>
            </div>

            {/* Checklist Table */}
            <div className="mt-6 divide-y divide-slate-200">
              {filteredChecklist.map((item, idx) => (
                <div
                  key={item.key || item.id || idx}
                  className="py-4 flex flex-col md:flex-row md:items-center justify-between gap-4 hover:bg-white px-3 rounded-xl transition-colors"
                >
                  <div className="flex items-start gap-3">
                    <span
                      className={`text-lg p-1.5 rounded-lg border flex-shrink-0 ${
                        item.status === "READY"
                          ? "bg-[#198754]/10 border-[#198754]/35 text-[#198754]"
                          : "bg-[#DC3545]/10 border-[#DC3545]/35 text-[#DC3545]"
                      }`}
                    >
                      {item.status === "READY" ? "✓" : "!"}
                    </span>
                    <div>
                      <h4 className="text-sm font-bold text-[#1e2432] flex flex-wrap items-center gap-2">
                        <span>{item.label || item.title}</span>
                        <span
                          className={`text-2.5 px-2 py-0.5 rounded-full text-xs font-semibold ${
                            item.status === "READY"
                              ? "bg-[#198754]/10 text-[#198754] border border-[#198754]/30"
                              : "bg-[#DC3545]/10 text-[#DC3545] border border-[#DC3545]/30"
                          }`}
                        >
                          {item.status === "READY" ? "COMPLIANT" : "ATTENTION NEEDED"}
                        </span>
                      </h4>
                      <p className="text-xs text-slate-600 mt-1">{item.details || item.detail}</p>
                    </div>
                  </div>

                  {item.module_link && (
                    <Link
                      href={item.module_link}
                      className="flex-shrink-0 text-xs font-semibold px-3 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-[#423A8E] border border-slate-300 transition-colors"
                    >
                      Configure &rarr;
                    </Link>
                  )}
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Tab 4: Institutional Overview Summary */}
      {activeTab === "overview" && (
        <div className="space-y-6">
          <div className="bg-slate-50 border border-slate-200 rounded-2xl p-6">
            <h3 className="text-lg font-bold text-[#1e2432] mb-2 flex items-center gap-2">
              <span>📊</span> Institutional Database Scope ({summary?.college?.name || "Institution"})
            </h3>
            <p className="text-xs text-slate-500 mb-6">
              Complete institutional data scope currently tracked across the integrated Campus ERP &amp; OBE platform.
            </p>

            <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
              <div className="p-4 rounded-xl bg-white border border-slate-200">
                <span className="text-xs text-slate-500 uppercase font-semibold">Departments</span>
                <p className="text-2xl font-extrabold text-[#1e2432] mt-1">{summary?.departments_count ?? "--"}</p>
              </div>

              <div className="p-4 rounded-xl bg-white border border-slate-200">
                <span className="text-xs text-slate-500 uppercase font-semibold">Academic Programs</span>
                <p className="text-2xl font-extrabold text-[#1e2432] mt-1">{summary?.programs_count ?? "--"}</p>
              </div>

              <div className="p-4 rounded-xl bg-white border border-slate-200">
                <span className="text-xs text-slate-500 uppercase font-semibold">Enrolled Students</span>
                <p className="text-2xl font-extrabold text-[#1e2432] mt-1">{summary?.students_count ?? "--"}</p>
              </div>

              <div className="p-4 rounded-xl bg-white border border-slate-200">
                <span className="text-xs text-slate-500 uppercase font-semibold">Active Faculty</span>
                <p className="text-2xl font-extrabold text-[#1e2432] mt-1">{summary?.faculty_count ?? "--"}</p>
              </div>

              <div className="p-4 rounded-xl bg-white border border-slate-200">
                <span className="text-xs text-slate-500 uppercase font-semibold">Curriculum Courses</span>
                <p className="text-2xl font-extrabold text-[#1e2432] mt-1">{summary?.courses_count ?? "--"}</p>
              </div>

              <div className="p-4 rounded-xl bg-white border border-slate-200">
                <span className="text-xs text-slate-500 uppercase font-semibold">Placement Offers</span>
                <p className="text-2xl font-extrabold text-[#198754] mt-1">{summary?.placements_count ?? "--"}</p>
              </div>

              <div className="p-4 rounded-xl bg-white border border-slate-200">
                <span className="text-xs text-slate-500 uppercase font-semibold">Higher Studies / Startup</span>
                <p className="text-2xl font-extrabold text-[#423A8E] mt-1">{summary?.progressions_count ?? "--"}</p>
              </div>

              <div className="p-4 rounded-xl bg-white border border-slate-200">
                <span className="text-xs text-slate-500 uppercase font-semibold">LMS Lecture Logs</span>
                <p className="text-2xl font-extrabold text-[#423A8E] mt-1">{summary?.lms_topics_count ?? "--"}</p>
              </div>
            </div>

            {/* Vision & Mission Card */}
            <div className="mt-6 p-4 rounded-xl bg-white border border-slate-200">
              <h4 className="text-xs uppercase font-bold text-[#423A8E] tracking-wider">
                Institutional Vision &amp; Mission Mandate
              </h4>
              <div className="mt-2 grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
                <div>
                  <span className="font-semibold text-slate-700">Vision:</span>
                  <p className="text-slate-500 mt-1 italic">
                    {summary?.college?.vision || "Institutional vision statement not yet configured in Org Structure."}
                  </p>
                </div>
                <div>
                  <span className="font-semibold text-slate-700">Mission:</span>
                  <p className="text-slate-500 mt-1 italic">
                    {summary?.college?.mission || "Institutional mission statement not yet configured in Org Structure."}
                  </p>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
