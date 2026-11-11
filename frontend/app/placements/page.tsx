"use client";

import { useEffect, useState } from "react";
import { api } from "@/lib/api";

type CompanyItem = {
  id: number;
  name: string;
  industry: string;
  website: string | null;
  contact_email: string | null;
  contact_phone: string | null;
};

type PlacementDriveItem = {
  id: number;
  company_id: number;
  company_name: string;
  title: string;
  academic_year: string;
  drive_date: string;
  drive_type: string;
  job_role: string;
  ctc_lpa: number;
  min_cgpa: number;
  eligible_departments: string | null;
  description: string | null;
};

type PlacementOfferItem = {
  id: number;
  student_id: number;
  roll_no: string;
  student_name: string;
  company_id: number;
  company_name: string;
  drive_id: number | null;
  academic_year: string;
  offer_type: "PLACEMENT" | "INTERNSHIP" | "PPO";
  job_role: string;
  ctc_lpa: number;
  offer_date: string;
  offer_letter_url: string | null;
  status: "OFFERED" | "ACCEPTED" | "REJECTED" | "JOINED";
};

type ProgressionItem = {
  id: number;
  student_id: number;
  roll_no: string;
  student_name: string;
  academic_year: string;
  progression_type: "HIGHER_STUDIES" | "ENTREPRENEURSHIP";
  institution_or_startup: string;
  program_or_sector: string;
  exam_qualified: string | null;
  proof_url: string | null;
  remarks: string | null;
};

type PlacementAnalyticsResponse = {
  academic_year: string;
  total_cohort: number;
  total_offers: number;
  valid_offers: number;
  unique_students_placed: number;
  higher_studies_count: number;
  entrepreneurship_count: number;
  total_progressed_unique: number;
  placement_rate_pct: number;
  progression_rate_pct: number;
  salary_metrics: {
    highest_ctc_lpa: number;
    average_ctc_lpa: number;
    median_ctc_lpa: number;
    min_ctc_lpa: number;
  };
  top_recruiters: { company: string; offers: number }[];
  offer_types: Record<string, number>;
};

export default function PlacementsPage() {
  const [activeTab, setActiveTab] = useState<"offers" | "progressions" | "drives" | "companies">("offers");
  const [academicYear, setAcademicYear] = useState("2026-2027");
  const [loading, setLoading] = useState(true);
  const [notification, setNotification] = useState<{ type: "success" | "error"; msg: string } | null>(null);

  // Reference Data
  const [companies, setCompanies] = useState<CompanyItem[]>([]);
  const [drives, setDrives] = useState<PlacementDriveItem[]>([]);
  const [offers, setOffers] = useState<PlacementOfferItem[]>([]);
  const [progressions, setProgressions] = useState<ProgressionItem[]>([]);
  const [analytics, setAnalytics] = useState<PlacementAnalyticsResponse | null>(null);
  const [students, setStudents] = useState<any[]>([]);

  // Filter
  const [offerTypeFilter, setOfferTypeFilter] = useState<string>("");

  // Record Offer Modal State
  const [showOfferModal, setShowOfferModal] = useState(false);
  const [offerStudentId, setOfferStudentId] = useState<number | "">("");
  const [offerCompanyId, setOfferCompanyId] = useState<number | "">("");
  const [offerDriveId, setOfferDriveId] = useState<number | "">("");
  const [offerType, setOfferType] = useState<string>("PLACEMENT");
  const [offerRole, setOfferRole] = useState("");
  const [offerCtc, setOfferCtc] = useState<number>(6.5);
  const [offerDate, setOfferDate] = useState(new Date().toISOString().slice(0, 10));
  const [offerLetterUrl, setOfferLetterUrl] = useState("");
  const [offerStatus, setOfferStatus] = useState<string>("ACCEPTED");
  const [isSubmittingOffer, setIsSubmittingOffer] = useState(false);

  // Record Progression Modal State
  const [showProgressionModal, setShowProgressionModal] = useState(false);
  const [progStudentId, setProgStudentId] = useState<number | "">("");
  const [progType, setProgType] = useState<string>("HIGHER_STUDIES");
  const [progEntity, setProgEntity] = useState("");
  const [progSector, setProgSector] = useState("");
  const [progExam, setProgExam] = useState("");
  const [progProofUrl, setProgProofUrl] = useState("");
  const [isSubmittingProg, setIsSubmittingProg] = useState(false);

  // New Drive Modal State
  const [showDriveModal, setShowDriveModal] = useState(false);
  const [driveCompanyId, setDriveCompanyId] = useState<number | "">("");
  const [driveTitle, setDriveTitle] = useState("");
  const [driveDate, setDriveDate] = useState(new Date().toISOString().slice(0, 10));
  const [driveType, setDriveType] = useState<string>("ON_CAMPUS");
  const [driveRole, setDriveRole] = useState("");
  const [driveCtc, setDriveCtc] = useState<number>(8.0);
  const [driveMinCgpa, setDriveMinCgpa] = useState<number>(6.5);
  const [isSubmittingDrive, setIsSubmittingDrive] = useState(false);

  // New Company Modal State
  const [showCompanyModal, setShowCompanyModal] = useState(false);
  const [compName, setCompName] = useState("");
  const [compIndustry, setCompIndustry] = useState("Information Technology");
  const [compWebsite, setCompWebsite] = useState("");
  const [compEmail, setCompEmail] = useState("");
  const [isSubmittingCompany, setIsSubmittingCompany] = useState(false);

  useEffect(() => {
    loadAllData();
  }, [academicYear]);

  const loadAllData = async () => {
    setLoading(true);
    try {
      const [comps, drvs, offs, progs, stats, sts] = await Promise.all([
        api.listCompanies().catch(() => []),
        api.listPlacementDrives(academicYear).catch(() => []),
        api.listPlacementOffers(academicYear).catch(() => []),
        api.listProgressions(academicYear).catch(() => []),
        api.getPlacementAnalytics(academicYear).catch(() => null),
        api.listStudents().catch(() => []),
      ]);

      setCompanies(comps);
      setDrives(drvs);
      setOffers(offs);
      setProgressions(progs);
      setAnalytics(stats);
      setStudents(sts);

      if (comps.length > 0 && offerCompanyId === "") {
        setOfferCompanyId(comps[0].id);
        setDriveCompanyId(comps[0].id);
      }
      if (sts.length > 0 && offerStudentId === "") {
        setOfferStudentId(sts[0].id);
        setProgStudentId(sts[0].id);
      }
    } catch (err: any) {
      setNotification({ type: "error", msg: "Failed to initialize placement portal data." });
    } finally {
      setLoading(false);
    }
  };

  const handleCreateOffer = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!offerStudentId || !offerCompanyId || !offerRole.trim()) {
      setNotification({ type: "error", msg: "Student, company, and job role are required." });
      return;
    }

    setIsSubmittingOffer(true);
    setNotification(null);
    try {
      await api.createPlacementOffer({
        student_id: Number(offerStudentId),
        company_id: Number(offerCompanyId),
        drive_id: offerDriveId ? Number(offerDriveId) : null,
        academic_year: academicYear,
        offer_type: offerType,
        job_role: offerRole.trim(),
        ctc_lpa: Number(offerCtc),
        offer_date: offerDate,
        offer_letter_url: offerLetterUrl.trim() || null,
        status: offerStatus,
      });

      setNotification({ type: "success", msg: "Student placement offer registered successfully!" });
      setShowOfferModal(false);
      setOfferRole("");
      setOfferLetterUrl("");
      await loadAllData();
    } catch (err: any) {
      setNotification({ type: "error", msg: err?.message || "Failed to record placement offer." });
    } finally {
      setIsSubmittingOffer(false);
    }
  };

  const handleDeleteOffer = async (offerId: number) => {
    if (!confirm("Are you sure you want to remove this offer?")) return;
    try {
      await api.deletePlacementOffer(offerId);
      setNotification({ type: "success", msg: "Offer record removed." });
      await loadAllData();
    } catch (err: any) {
      setNotification({ type: "error", msg: "Failed to delete offer." });
    }
  };

  const handleCreateProgression = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!progStudentId || !progEntity.trim() || !progSector.trim()) {
      setNotification({ type: "error", msg: "Student, institution/startup, and program/sector are required." });
      return;
    }

    setIsSubmittingProg(true);
    setNotification(null);
    try {
      await api.createProgression({
        student_id: Number(progStudentId),
        academic_year: academicYear,
        progression_type: progType,
        institution_or_startup: progEntity.trim(),
        program_or_sector: progSector.trim(),
        exam_qualified: progExam.trim() || null,
        proof_url: progProofUrl.trim() || null,
      });

      setNotification({ type: "success", msg: "Student progression record registered for NBA Criterion 4!" });
      setShowProgressionModal(false);
      setProgEntity("");
      setProgSector("");
      setProgExam("");
      setProgProofUrl("");
      await loadAllData();
    } catch (err: any) {
      setNotification({ type: "error", msg: err?.message || "Failed to record progression." });
    } finally {
      setIsSubmittingProg(false);
    }
  };

  const handleDeleteProgression = async (id: number) => {
    if (!confirm("Remove this student progression record?")) return;
    try {
      await api.deleteProgression(id);
      setNotification({ type: "success", msg: "Progression record deleted." });
      await loadAllData();
    } catch (err: any) {
      setNotification({ type: "error", msg: "Failed to delete record." });
    }
  };

  const handleCreateDrive = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!driveCompanyId || !driveTitle.trim() || !driveRole.trim()) {
      setNotification({ type: "error", msg: "Company, drive title, and job role are required." });
      return;
    }

    setIsSubmittingDrive(true);
    setNotification(null);
    try {
      await api.createPlacementDrive({
        company_id: Number(driveCompanyId),
        title: driveTitle.trim(),
        academic_year: academicYear,
        drive_date: driveDate,
        drive_type: driveType,
        job_role: driveRole.trim(),
        ctc_lpa: Number(driveCtc),
        min_cgpa: Number(driveMinCgpa),
      });

      setNotification({ type: "success", msg: "Campus recruitment drive organized!" });
      setShowDriveModal(false);
      setDriveTitle("");
      setDriveRole("");
      await loadAllData();
    } catch (err: any) {
      setNotification({ type: "error", msg: err?.message || "Failed to create recruitment drive." });
    } finally {
      setIsSubmittingDrive(false);
    }
  };

  const handleCreateCompany = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!compName.trim()) {
      setNotification({ type: "error", msg: "Company name is required." });
      return;
    }

    setIsSubmittingCompany(true);
    setNotification(null);
    try {
      await api.createCompany({
        name: compName.trim(),
        industry: compIndustry.trim(),
        website: compWebsite.trim() || null,
        contact_email: compEmail.trim() || null,
      });

      setNotification({ type: "success", msg: `Corporate partner ${compName} registered!` });
      setShowCompanyModal(false);
      setCompName("");
      setCompWebsite("");
      setCompEmail("");
      await loadAllData();
    } catch (err: any) {
      setNotification({ type: "error", msg: err?.message || "Failed to register corporate recruiter." });
    } finally {
      setIsSubmittingCompany(false);
    }
  };

  const filteredOffers = offerTypeFilter
    ? offers.filter((o) => o.offer_type === offerTypeFilter)
    : offers;

  return (
    <div className="p-8 max-w-7xl mx-auto space-y-8 animate-fadeIn">
      {/* Header Banner */}
      <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4 border-b border-slate-200 pb-6">
        <div>
          <div className="flex items-center gap-3">
            <span className="text-3xl">💼</span>
            <h1 className="text-2xl font-bold bg-gradient-to-r from-emerald-400 via-teal-400 to-cyan-400 bg-clip-text text-transparent">
              Placement & Career Progression Portal
            </h1>
          </div>
          <p className="text-sm text-slate-500 mt-1">
            NBA Criterion 4 student career progression: corporate placements, internships, higher studies, entrepreneurship ventures, and CTC analytics.
          </p>
        </div>

        {/* Academic Year Selector */}
        <div className="flex items-center gap-3">
          <select
            value={academicYear}
            onChange={(e) => setAcademicYear(e.target.value)}
            className="bg-slate-50 border border-slate-300 text-slate-800 text-sm rounded-lg px-3 py-2 outline-none focus:border-emerald-400"
          >
            <option value="2026-2027">AY 2026-2027</option>
            <option value="2025-2026">AY 2025-2026</option>
          </select>
        </div>
      </div>

      {/* Notifications */}
      {notification && (
        <div
          className={`p-4 rounded-xl border text-sm flex items-center justify-between ${
            notification.type === "success"
              ? "bg-[#198754]/10 border-[#198754]/35 text-[#198754]"
              : "bg-[#DC3545]/10 border-[#DC3545]/35 text-[#DC3545]"
          }`}
        >
          <span>{notification.msg}</span>
          <button onClick={() => setNotification(null)} className="text-slate-500 hover:text-[#1e2432] ml-4">
            ✕
          </button>
        </div>
      )}

      {/* Top NBA Criterion 4 KPI Metrics */}
      {analytics && (
        <div className="grid grid-cols-2 md:grid-cols-5 gap-4">
          <div className="glass-panel p-5 rounded-2xl border border-slate-200 ">
            <div className="text-xs text-slate-500 font-medium">Placement Rate</div>
            <div className="text-2xl font-bold text-[#198754] mt-1">{analytics.placement_rate_pct}%</div>
            <div className="text-xs text-slate-500 mt-1">
              {analytics.unique_students_placed} / {analytics.total_cohort} Students
            </div>
          </div>

          <div className="glass-panel p-5 rounded-2xl border border-slate-200 ">
            <div className="text-xs text-slate-500 font-medium">NBA Progression</div>
            <div className="text-2xl font-bold text-[#008e90] mt-1">{analytics.progression_rate_pct}%</div>
            <div className="text-xs text-slate-500 mt-1">
              {analytics.total_progressed_unique} Total Progressed
            </div>
          </div>

          <div className="glass-panel p-5 rounded-2xl border border-slate-200 ">
            <div className="text-xs text-slate-500 font-medium">Highest Package</div>
            <div className="text-2xl font-bold text-[#008e90] mt-1 font-mono">
              ₹{analytics.salary_metrics.highest_ctc_lpa} LPA
            </div>
            <div className="text-xs text-slate-500 mt-1">Top Recruiter Offer</div>
          </div>

          <div className="glass-panel p-5 rounded-2xl border border-slate-200 ">
            <div className="text-xs text-slate-500 font-medium">Average CTC</div>
            <div className="text-2xl font-bold text-[#423A8E] mt-1 font-mono">
              ₹{analytics.salary_metrics.average_ctc_lpa} LPA
            </div>
            <div className="text-xs text-slate-500 mt-1">
              Median: ₹{analytics.salary_metrics.median_ctc_lpa} LPA
            </div>
          </div>

          <div className="glass-panel p-5 rounded-2xl border border-slate-200 ">
            <div className="text-xs text-slate-500 font-medium">Higher Studies / Startups</div>
            <div className="text-2xl font-bold text-[#423A8E] mt-1">
              {analytics.higher_studies_count + analytics.entrepreneurship_count}
            </div>
            <div className="text-xs text-slate-500 mt-1">
              {analytics.higher_studies_count} Studies • {analytics.entrepreneurship_count} Ventures
            </div>
          </div>
        </div>
      )}

      {/* Navigation Tabs */}
      <div className="flex border-b border-slate-200 space-x-2">
        <button
          onClick={() => setActiveTab("offers")}
          className={`px-5 py-3 font-medium text-sm transition-all border-b-2 flex items-center gap-2 ${
            activeTab === "offers"
              ? "border-emerald-400 text-[#198754] bg-[#198754]/10"
              : "border-transparent text-slate-500 hover:text-slate-800 hover:border-slate-300"
          }`}
        >
          <span>💼</span> Job & Internship Offers ({offers.length})
        </button>
        <button
          onClick={() => setActiveTab("progressions")}
          className={`px-5 py-3 font-medium text-sm transition-all border-b-2 flex items-center gap-2 ${
            activeTab === "progressions"
              ? "border-purple-400 text-[#423A8E] bg-[#423A8E]/10"
              : "border-transparent text-slate-500 hover:text-slate-800 hover:border-slate-300"
          }`}
        >
          <span>🎓</span> Higher Studies & Startups ({progressions.length})
        </button>
        <button
          onClick={() => setActiveTab("drives")}
          className={`px-5 py-3 font-medium text-sm transition-all border-b-2 flex items-center gap-2 ${
            activeTab === "drives"
              ? "border-cyan-400 text-[#008e90] bg-[#00CCCD]/15"
              : "border-transparent text-slate-500 hover:text-slate-800 hover:border-slate-300"
          }`}
        >
          <span>🏢</span> Recruitment Drives ({drives.length})
        </button>
        <button
          onClick={() => setActiveTab("companies")}
          className={`px-5 py-3 font-medium text-sm transition-all border-b-2 flex items-center gap-2 ${
            activeTab === "companies"
              ? "border-indigo-400 text-[#423A8E] bg-[#423A8E]/10"
              : "border-transparent text-slate-500 hover:text-slate-800 hover:border-slate-300"
          }`}
        >
          <span>🤝</span> Corporate Recruiters ({companies.length})
        </button>
      </div>

      {/* ======================================================== */}
      {/* TAB 1: PLACEMENT & INTERNSHIP OFFERS                     */}
      {/* ======================================================== */}
      {activeTab === "offers" && (
        <div className="space-y-6">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div className="flex items-center gap-2">
              <span className="text-xs text-slate-500 font-medium">Filter Offer:</span>
              <button
                onClick={() => setOfferTypeFilter("")}
                className={`px-3 py-1 rounded-lg text-xs font-semibold border ${
                  offerTypeFilter === "" ? "bg-[#198754]/10 border-[#198754]/40 text-[#198754]" : "bg-slate-50 border-slate-200 text-slate-500"
                }`}
              >
                All ({offers.length})
              </button>
              <button
                onClick={() => setOfferTypeFilter("PLACEMENT")}
                className={`px-3 py-1 rounded-lg text-xs font-semibold border ${
                  offerTypeFilter === "PLACEMENT" ? "bg-[#198754]/10 border-[#198754]/40 text-[#198754]" : "bg-slate-50 border-slate-200 text-slate-500"
                }`}
              >
                Full-Time Placement
              </button>
              <button
                onClick={() => setOfferTypeFilter("INTERNSHIP")}
                className={`px-3 py-1 rounded-lg text-xs font-semibold border ${
                  offerTypeFilter === "INTERNSHIP" ? "bg-[#198754]/10 border-[#198754]/40 text-[#198754]" : "bg-slate-50 border-slate-200 text-slate-500"
                }`}
              >
                Internship
              </button>
              <button
                onClick={() => setOfferTypeFilter("PPO")}
                className={`px-3 py-1 rounded-lg text-xs font-semibold border ${
                  offerTypeFilter === "PPO" ? "bg-[#198754]/10 border-[#198754]/40 text-[#198754]" : "bg-slate-50 border-slate-200 text-slate-500"
                }`}
              >
                PPO
              </button>
            </div>

            <button
              onClick={() => setShowOfferModal(true)}
              className="px-4 py-2.5 rounded-xl font-medium text-xs bg-gradient-to-r from-emerald-500 to-teal-600 hover:from-emerald-400 hover:to-teal-500 text-white shadow-lg shadow-emerald-950/50 flex items-center gap-2 cursor-pointer transition-all"
            >
              <span>➕</span> Record Student Offer
            </button>
          </div>

          {/* Offers Table */}
          <div className="glass-panel rounded-2xl border border-slate-200 overflow-hidden">
            <table className="w-full text-xs text-left">
              <thead className="bg-white text-slate-500 font-semibold border-b border-slate-200">
                <tr>
                  <th className="py-3 px-4 w-28">Roll No</th>
                  <th className="py-3 px-4">Student Name</th>
                  <th className="py-3 px-4">Recruiter Company</th>
                  <th className="py-3 px-4">Role</th>
                  <th className="py-3 px-4 w-28 text-center">Type</th>
                  <th className="py-3 px-4 w-28 text-right">Package</th>
                  <th className="py-3 px-4 w-28 text-center">Status</th>
                  <th className="py-3 px-4 w-20 text-center">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {filteredOffers.length === 0 ? (
                  <tr>
                    <td colSpan={8} className="py-8 text-center text-slate-500">
                      No offers recorded yet for AY {academicYear}. Click &quot;Record Student Offer&quot; to add one!
                    </td>
                  </tr>
                ) : (
                  filteredOffers.map((o) => (
                    <tr key={o.id} className="hover:bg-slate-100 transition-colors">
                      <td className="py-3 px-4 font-mono font-bold text-[#198754]">{o.roll_no}</td>
                      <td className="py-3 px-4 font-medium text-slate-800">{o.student_name}</td>
                      <td className="py-3 px-4 font-semibold text-[#1e2432]">{o.company_name}</td>
                      <td className="py-3 px-4 text-slate-700">{o.job_role}</td>
                      <td className="py-3 px-4 text-center">
                        <span className="px-2 py-0.5 rounded text-[11px] font-semibold bg-slate-100 border border-slate-300 text-slate-700">
                          {o.offer_type}
                        </span>
                      </td>
                      <td className="py-3 px-4 text-right font-mono font-bold text-[#008e90]">
                        ₹{o.ctc_lpa} LPA
                      </td>
                      <td className="py-3 px-4 text-center">
                        <span
                          className={`px-2 py-0.5 rounded-full text-[11px] font-bold border ${
                            o.status === "ACCEPTED" || o.status === "JOINED"
                              ? "bg-[#198754]/10 text-[#198754] border-[#198754]/35"
                              : o.status === "OFFERED"
                              ? "bg-[#0D6EFD]/10 text-[#0D6EFD] border-[#0D6EFD]/35"
                              : "bg-[#DC3545]/10 text-[#DC3545] border-[#DC3545]/35"
                          }`}
                        >
                          {o.status}
                        </span>
                      </td>
                      <td className="py-3 px-4 text-center">
                        <button
                          onClick={() => handleDeleteOffer(o.id)}
                          className="text-[#DC3545] hover:text-[#DC3545] hover:bg-[#DC3545]/10 p-1.5 rounded transition-colors"
                          title="Delete offer"
                        >
                          🗑️
                        </button>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* ======================================================== */}
      {/* TAB 2: HIGHER STUDIES & STARTUPS (CRITERION 4.5 & 4.6)   */}
      {/* ======================================================== */}
      {activeTab === "progressions" && (
        <div className="space-y-6">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-lg font-semibold text-[#1e2432] flex items-center gap-2">
                <span>🎓</span> Higher Studies & Entrepreneurship Progression
              </h2>
              <p className="text-xs text-slate-500">
                Audited evidence for NBA Criteria 4.5 (Higher Studies admissions) and 4.6 (Graduates turning Entrepreneurs).
              </p>
            </div>
            <button
              onClick={() => setShowProgressionModal(true)}
              className="px-4 py-2.5 rounded-xl font-medium text-xs bg-gradient-to-r from-purple-500 to-indigo-600 hover:from-purple-400 hover:to-indigo-500 text-white shadow-lg shadow-purple-950/50 flex items-center gap-2 cursor-pointer transition-all"
            >
              <span>➕</span> Record Progression
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {progressions.length === 0 ? (
              <div className="col-span-full py-12 text-center text-slate-500 glass-panel rounded-2xl border border-slate-200">
                No higher studies or entrepreneurship records yet for AY {academicYear}. Click &quot;Record Progression&quot; to log admissions or startups.
              </div>
            ) : (
              progressions.map((p) => (
                <div
                  key={p.id}
                  className="glass-panel p-5 rounded-2xl border border-slate-200 space-y-3 flex flex-col justify-between"
                >
                  <div className="space-y-2">
                    <div className="flex items-start justify-between">
                      <span className="font-mono font-bold text-xs text-[#423A8E]">{p.roll_no}</span>
                      <span
                        className={`px-2 py-0.5 rounded-full text-[11px] font-bold border ${
                          p.progression_type === "HIGHER_STUDIES"
                            ? "bg-[#0D6EFD]/10 text-[#0D6EFD] border-[#0D6EFD]/35"
                            : "bg-[#198754]/10 text-[#198754] border-[#198754]/35"
                        }`}
                      >
                        {p.progression_type === "HIGHER_STUDIES" ? "🎓 Higher Studies" : "🚀 Startup / Founder"}
                      </span>
                    </div>

                    <h3 className="font-bold text-slate-800 text-sm">{p.student_name}</h3>
                    <p className="text-xs font-semibold text-[#1e2432]">{p.institution_or_startup}</p>
                    <p className="text-xs text-slate-500">{p.program_or_sector}</p>

                    {p.exam_qualified && (
                      <div className="p-2 rounded bg-white border border-slate-200 text-[11px] text-[#008e90] font-mono">
                        Qualified: {p.exam_qualified}
                      </div>
                    )}
                  </div>

                  <div className="pt-3 border-t border-slate-200 flex items-center justify-between text-xs">
                    {p.proof_url ? (
                      <a
                        href={p.proof_url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="text-[#423A8E] hover:text-[#423A8E] underline font-medium"
                      >
                        🔗 Proof Document
                      </a>
                    ) : (
                      <span className="text-slate-500">Verified record</span>
                    )}

                    <button
                      onClick={() => handleDeleteProgression(p.id)}
                      className="text-[#DC3545] hover:text-[#DC3545] p-1 rounded hover:bg-[#DC3545]/10"
                    >
                      🗑️ Remove
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      )}

      {/* ======================================================== */}
      {/* TAB 3: CAMPUS RECRUITMENT DRIVES                         */}
      {/* ======================================================== */}
      {activeTab === "drives" && (
        <div className="space-y-6">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-lg font-semibold text-[#1e2432] flex items-center gap-2">
                <span>🏢</span> Campus Recruitment Drives
              </h2>
              <p className="text-xs text-slate-500">
                Scheduled on-campus and pool-campus placement recruitment sessions.
              </p>
            </div>
            <button
              onClick={() => setShowDriveModal(true)}
              className="px-4 py-2.5 rounded-xl font-medium text-xs bg-gradient-to-r from-cyan-500 to-blue-600 hover:from-cyan-400 hover:to-blue-500 text-white shadow-lg shadow-cyan-950/50 flex items-center gap-2 cursor-pointer transition-all"
            >
              <span>➕</span> Organize Drive
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {drives.length === 0 ? (
              <div className="col-span-full py-12 text-center text-slate-500 glass-panel rounded-2xl border border-slate-200">
                No recruitment drives registered for AY {academicYear}. Click &quot;Organize Drive&quot; to schedule one!
              </div>
            ) : (
              drives.map((d) => (
                <div
                  key={d.id}
                  className="glass-panel p-5 rounded-2xl border border-slate-200 space-y-3"
                >
                  <div className="flex items-start justify-between">
                    <div>
                      <span className="text-xs font-semibold uppercase text-[#008e90] tracking-wider">
                        {d.drive_type.replace("_", " ")}
                      </span>
                      <h3 className="font-bold text-[#1e2432] text-base mt-0.5">{d.company_name}</h3>
                    </div>
                    <span className="px-2.5 py-1 rounded-full text-xs font-mono font-bold bg-[#00CCCD]/15 text-[#008e90] border border-[#009ea0]/35">
                      ₹{d.ctc_lpa} LPA
                    </span>
                  </div>

                  <p className="text-xs font-medium text-slate-700">{d.job_role}</p>
                  <p className="text-xs text-slate-500 line-clamp-2">{d.title}</p>

                  <div className="grid grid-cols-2 gap-2 pt-3 border-t border-slate-200 text-xs">
                    <div>
                      <span className="text-slate-500 block">Date</span>
                      <span className="font-mono text-slate-700">{d.drive_date}</span>
                    </div>
                    <div>
                      <span className="text-slate-500 block">Eligibility</span>
                      <span className="font-mono text-slate-700">Min {d.min_cgpa} CGPA</span>
                    </div>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      )}

      {/* ======================================================== */}
      {/* TAB 4: CORPORATE RECRUITERS DIRECTORY                    */}
      {/* ======================================================== */}
      {activeTab === "companies" && (
        <div className="space-y-6">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-lg font-semibold text-[#1e2432] flex items-center gap-2">
                <span>🤝</span> Corporate Recruiter Directory
              </h2>
              <p className="text-xs text-slate-500">
                Industry partners visiting campus for talent recruitment.
              </p>
            </div>
            <button
              onClick={() => setShowCompanyModal(true)}
              className="px-4 py-2.5 rounded-xl font-medium text-xs bg-gradient-to-r from-indigo-500 to-purple-600 hover:from-indigo-400 hover:to-purple-500 text-white shadow-lg shadow-indigo-950/50 flex items-center gap-2 cursor-pointer transition-all"
            >
              <span>➕</span> Register Recruiter
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {companies.map((c) => (
              <div
                key={c.id}
                className="glass-panel p-5 rounded-2xl border border-slate-200 space-y-3"
              >
                <div className="flex items-start justify-between">
                  <h3 className="font-bold text-[#1e2432] text-base">{c.name}</h3>
                  <span className="px-2 py-0.5 rounded text-[11px] font-semibold bg-[#423A8E]/10 text-[#423A8E] border border-[#423A8E]/30">
                    {c.industry}
                  </span>
                </div>

                <div className="space-y-1 text-xs text-slate-500">
                  {c.website && (
                    <p>
                      🌐{" "}
                      <a href={c.website} target="_blank" rel="noopener noreferrer" className="text-[#008e90] hover:underline">
                        {c.website}
                      </a>
                    </p>
                  )}
                  {c.contact_email && <p>✉️ {c.contact_email}</p>}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* ======================================================== */}
      {/* MODAL: RECORD STUDENT OFFER                              */}
      {/* ======================================================== */}
      {showOfferModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-50 backdrop-blur-sm p-4">
          <div className="glass-panel border border-slate-300 rounded-2xl max-w-lg w-full p-6 space-y-5 shadow-2xl animate-scaleIn">
            <div className="flex items-center justify-between border-b border-slate-200 pb-3">
              <h3 className="text-base font-bold text-[#1e2432] flex items-center gap-2">
                <span>💼</span> Record Student Placement / Internship Offer
              </h3>
              <button onClick={() => setShowOfferModal(false)} className="text-slate-500 hover:text-[#1e2432]">
                ✕
              </button>
            </div>

            <form onSubmit={handleCreateOffer} className="space-y-4">
              <div className="space-y-1">
                <label className="text-xs font-medium text-slate-700">Select Student</label>
                <select
                  value={offerStudentId}
                  onChange={(e) => setOfferStudentId(Number(e.target.value))}
                  required
                  className="w-full bg-white border border-slate-300 rounded-lg px-3 py-2 text-sm text-slate-800 focus:border-emerald-400 outline-none"
                >
                  <option value="">-- Choose Student --</option>
                  {students.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.roll_no} - {s.name}
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label className="text-xs font-medium text-slate-700">Company</label>
                  <select
                    value={offerCompanyId}
                    onChange={(e) => setOfferCompanyId(Number(e.target.value))}
                    required
                    className="w-full bg-white border border-slate-300 rounded-lg px-3 py-2 text-sm text-slate-800 focus:border-emerald-400 outline-none"
                  >
                    <option value="">-- Choose Company --</option>
                    {companies.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="space-y-1">
                  <label className="text-xs font-medium text-slate-700">Offer Type</label>
                  <select
                    value={offerType}
                    onChange={(e) => setOfferType(e.target.value)}
                    className="w-full bg-white border border-slate-300 rounded-lg px-3 py-2 text-sm text-slate-800 focus:border-emerald-400 outline-none"
                  >
                    <option value="PLACEMENT">Full-Time Placement</option>
                    <option value="INTERNSHIP">Internship</option>
                    <option value="PPO">Pre-Placement Offer (PPO)</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label className="text-xs font-medium text-slate-700">Job Role / Designation</label>
                  <input
                    type="text"
                    value={offerRole}
                    onChange={(e) => setOfferRole(e.target.value)}
                    placeholder="e.g. Associate Software Engineer"
                    required
                    className="w-full bg-white border border-slate-300 rounded-lg px-3 py-2 text-sm text-slate-800 focus:border-emerald-400 outline-none"
                  />
                </div>

                <div className="space-y-1">
                  <label className="text-xs font-medium text-slate-700">CTC Package (LPA)</label>
                  <input
                    type="number"
                    step="0.1"
                    min="0"
                    value={offerCtc}
                    onChange={(e) => setOfferCtc(Number(e.target.value))}
                    required
                    className="w-full bg-white border border-slate-300 rounded-lg px-3 py-2 text-sm text-slate-800 focus:border-emerald-400 outline-none"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label className="text-xs font-medium text-slate-700">Offer Date</label>
                  <input
                    type="date"
                    value={offerDate}
                    onChange={(e) => setOfferDate(e.target.value)}
                    required
                    className="w-full bg-white border border-slate-300 rounded-lg px-3 py-2 text-sm text-slate-800 focus:border-emerald-400 outline-none"
                  />
                </div>

                <div className="space-y-1">
                  <label className="text-xs font-medium text-slate-700">Status</label>
                  <select
                    value={offerStatus}
                    onChange={(e) => setOfferStatus(e.target.value)}
                    className="w-full bg-white border border-slate-300 rounded-lg px-3 py-2 text-sm text-slate-800 focus:border-emerald-400 outline-none"
                  >
                    <option value="ACCEPTED">ACCEPTED</option>
                    <option value="OFFERED">OFFERED</option>
                    <option value="JOINED">JOINED</option>
                    <option value="REJECTED">REJECTED</option>
                  </select>
                </div>
              </div>

              <div className="space-y-1">
                <label className="text-xs font-medium text-slate-700">Offer Letter Cloud Storage URL (Optional)</label>
                <input
                  type="url"
                  value={offerLetterUrl}
                  onChange={(e) => setOfferLetterUrl(e.target.value)}
                  placeholder="https://storage.obe.edu/offers/sample.pdf"
                  className="w-full bg-white border border-slate-300 rounded-lg px-3 py-2 text-sm text-slate-800 focus:border-emerald-400 outline-none"
                />
              </div>

              <div className="flex justify-end gap-3 pt-3 border-t border-slate-200">
                <button
                  type="button"
                  onClick={() => setShowOfferModal(false)}
                  className="px-4 py-2 rounded-xl text-xs text-slate-500 hover:text-[#1e2432] bg-slate-100"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSubmittingOffer}
                  className="px-5 py-2 rounded-xl text-xs font-medium bg-gradient-to-r from-emerald-500 to-teal-600 hover:from-emerald-400 hover:to-teal-500 text-white disabled:opacity-50"
                >
                  {isSubmittingOffer ? "Saving..." : "Save Offer"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ======================================================== */}
      {/* MODAL: RECORD PROGRESSION (HIGHER STUDIES / STARTUP)     */}
      {/* ======================================================== */}
      {showProgressionModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-50 backdrop-blur-sm p-4">
          <div className="glass-panel border border-slate-300 rounded-2xl max-w-lg w-full p-6 space-y-5 shadow-2xl animate-scaleIn">
            <div className="flex items-center justify-between border-b border-slate-200 pb-3">
              <h3 className="text-base font-bold text-[#1e2432] flex items-center gap-2">
                <span>🎓</span> Record Higher Studies / Entrepreneurship Progression
              </h3>
              <button onClick={() => setShowProgressionModal(false)} className="text-slate-500 hover:text-[#1e2432]">
                ✕
              </button>
            </div>

            <form onSubmit={handleCreateProgression} className="space-y-4">
              <div className="space-y-1">
                <label className="text-xs font-medium text-slate-700">Select Student</label>
                <select
                  value={progStudentId}
                  onChange={(e) => setProgStudentId(Number(e.target.value))}
                  required
                  className="w-full bg-white border border-slate-300 rounded-lg px-3 py-2 text-sm text-slate-800 focus:border-purple-400 outline-none"
                >
                  <option value="">-- Choose Student --</option>
                  {students.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.roll_no} - {s.name}
                    </option>
                  ))}
                </select>
              </div>

              <div className="space-y-1">
                <label className="text-xs font-medium text-slate-700">Progression Pathway</label>
                <select
                  value={progType}
                  onChange={(e) => setProgType(e.target.value)}
                  className="w-full bg-white border border-slate-300 rounded-lg px-3 py-2 text-sm text-slate-800 focus:border-purple-400 outline-none"
                >
                  <option value="HIGHER_STUDIES">Higher Studies (Criterion 4.5)</option>
                  <option value="ENTREPRENEURSHIP">Entrepreneurship / Startup (Criterion 4.6)</option>
                </select>
              </div>

              <div className="space-y-1">
                <label className="text-xs font-medium text-slate-700">
                  {progType === "HIGHER_STUDIES" ? "Admitted University / Institution" : "Startup Company Name"}
                </label>
                <input
                  type="text"
                  value={progEntity}
                  onChange={(e) => setProgEntity(e.target.value)}
                  placeholder={progType === "HIGHER_STUDIES" ? "e.g. Stanford University / IIT Madras" : "e.g. NexaTech Innovations Pvt Ltd"}
                  required
                  className="w-full bg-white border border-slate-300 rounded-lg px-3 py-2 text-sm text-slate-800 focus:border-purple-400 outline-none"
                />
              </div>

              <div className="space-y-1">
                <label className="text-xs font-medium text-slate-700">
                  {progType === "HIGHER_STUDIES" ? "Degree / Program" : "Industry Sector / CIN"}
                </label>
                <input
                  type="text"
                  value={progSector}
                  onChange={(e) => setProgSector(e.target.value)}
                  placeholder={progType === "HIGHER_STUDIES" ? "e.g. MS in Computer Science" : "e.g. Deep Learning SaaS • CIN: U72200..."}
                  required
                  className="w-full bg-white border border-slate-300 rounded-lg px-3 py-2 text-sm text-slate-800 focus:border-purple-400 outline-none"
                />
              </div>

              {progType === "HIGHER_STUDIES" && (
                <div className="space-y-1">
                  <label className="text-xs font-medium text-slate-700">Exam Qualified (Optional)</label>
                  <input
                    type="text"
                    value={progExam}
                    onChange={(e) => setProgExam(e.target.value)}
                    placeholder="e.g. GATE 2026 (Score 780), GRE (328), CAT (98.5%ile)"
                    className="w-full bg-white border border-slate-300 rounded-lg px-3 py-2 text-sm text-slate-800 focus:border-purple-400 outline-none"
                  />
                </div>
              )}

              <div className="space-y-1">
                <label className="text-xs font-medium text-slate-700">Proof URL / Admission Card (Optional)</label>
                <input
                  type="url"
                  value={progProofUrl}
                  onChange={(e) => setProgProofUrl(e.target.value)}
                  placeholder="https://storage.obe.edu/proofs/admission.pdf"
                  className="w-full bg-white border border-slate-300 rounded-lg px-3 py-2 text-sm text-slate-800 focus:border-purple-400 outline-none"
                />
              </div>

              <div className="flex justify-end gap-3 pt-3 border-t border-slate-200">
                <button
                  type="button"
                  onClick={() => setShowProgressionModal(false)}
                  className="px-4 py-2 rounded-xl text-xs text-slate-500 hover:text-[#1e2432] bg-slate-100"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSubmittingProg}
                  className="px-5 py-2 rounded-xl text-xs font-medium bg-gradient-to-r from-purple-500 to-indigo-600 hover:from-purple-400 hover:to-indigo-500 text-white disabled:opacity-50"
                >
                  {isSubmittingProg ? "Saving..." : "Save Progression"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ======================================================== */}
      {/* MODAL: ORGANIZE DRIVE                                    */}
      {/* ======================================================== */}
      {showDriveModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-50 backdrop-blur-sm p-4">
          <div className="glass-panel border border-slate-300 rounded-2xl max-w-lg w-full p-6 space-y-5 shadow-2xl animate-scaleIn">
            <div className="flex items-center justify-between border-b border-slate-200 pb-3">
              <h3 className="text-base font-bold text-[#1e2432] flex items-center gap-2">
                <span>🏢</span> Organize Recruitment Drive
              </h3>
              <button onClick={() => setShowDriveModal(false)} className="text-slate-500 hover:text-[#1e2432]">
                ✕
              </button>
            </div>

            <form onSubmit={handleCreateDrive} className="space-y-4">
              <div className="space-y-1">
                <label className="text-xs font-medium text-slate-700">Recruiting Company</label>
                <select
                  value={driveCompanyId}
                  onChange={(e) => setDriveCompanyId(Number(e.target.value))}
                  required
                  className="w-full bg-white border border-slate-300 rounded-lg px-3 py-2 text-sm text-slate-800 focus:border-cyan-400 outline-none"
                >
                  <option value="">-- Choose Company --</option>
                  {companies.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </div>

              <div className="space-y-1">
                <label className="text-xs font-medium text-slate-700">Drive Title</label>
                <input
                  type="text"
                  value={driveTitle}
                  onChange={(e) => setDriveTitle(e.target.value)}
                  placeholder="e.g. Amazon Campus Recruitment 2026-27"
                  required
                  className="w-full bg-white border border-slate-300 rounded-lg px-3 py-2 text-sm text-slate-800 focus:border-cyan-400 outline-none"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label className="text-xs font-medium text-slate-700">Drive Date</label>
                  <input
                    type="date"
                    value={driveDate}
                    onChange={(e) => setDriveDate(e.target.value)}
                    required
                    className="w-full bg-white border border-slate-300 rounded-lg px-3 py-2 text-sm text-slate-800 focus:border-cyan-400 outline-none"
                  />
                </div>

                <div className="space-y-1">
                  <label className="text-xs font-medium text-slate-700">Drive Format</label>
                  <select
                    value={driveType}
                    onChange={(e) => setDriveType(e.target.value)}
                    className="w-full bg-white border border-slate-300 rounded-lg px-3 py-2 text-sm text-slate-800 focus:border-cyan-400 outline-none"
                  >
                    <option value="ON_CAMPUS">On Campus</option>
                    <option value="OFF_CAMPUS">Off Campus</option>
                    <option value="POOL_CAMPUS">Pool Campus</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label className="text-xs font-medium text-slate-700">Designation / Role</label>
                  <input
                    type="text"
                    value={driveRole}
                    onChange={(e) => setDriveRole(e.target.value)}
                    placeholder="e.g. SDE-1"
                    required
                    className="w-full bg-white border border-slate-300 rounded-lg px-3 py-2 text-sm text-slate-800 focus:border-cyan-400 outline-none"
                  />
                </div>

                <div className="space-y-1">
                  <label className="text-xs font-medium text-slate-700">CTC Package (LPA)</label>
                  <input
                    type="number"
                    step="0.1"
                    min="0"
                    value={driveCtc}
                    onChange={(e) => setDriveCtc(Number(e.target.value))}
                    required
                    className="w-full bg-white border border-slate-300 rounded-lg px-3 py-2 text-sm text-slate-800 focus:border-cyan-400 outline-none"
                  />
                </div>
              </div>

              <div className="space-y-1">
                <label className="text-xs font-medium text-slate-700">Minimum CGPA Cutoff</label>
                <input
                  type="number"
                  step="0.1"
                  min="0"
                  max="10"
                  value={driveMinCgpa}
                  onChange={(e) => setDriveMinCgpa(Number(e.target.value))}
                  className="w-full bg-white border border-slate-300 rounded-lg px-3 py-2 text-sm text-slate-800 focus:border-cyan-400 outline-none"
                />
              </div>

              <div className="flex justify-end gap-3 pt-3 border-t border-slate-200">
                <button
                  type="button"
                  onClick={() => setShowDriveModal(false)}
                  className="px-4 py-2 rounded-xl text-xs text-slate-500 hover:text-[#1e2432] bg-slate-100"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSubmittingDrive}
                  className="px-5 py-2 rounded-xl text-xs font-medium bg-gradient-to-r from-cyan-500 to-blue-600 hover:from-cyan-400 hover:to-blue-500 text-white disabled:opacity-50"
                >
                  {isSubmittingDrive ? "Organizing..." : "Organize Drive"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ======================================================== */}
      {/* MODAL: REGISTER COMPANY                                  */}
      {/* ======================================================== */}
      {showCompanyModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-50 backdrop-blur-sm p-4">
          <div className="glass-panel border border-slate-300 rounded-2xl max-w-lg w-full p-6 space-y-5 shadow-2xl animate-scaleIn">
            <div className="flex items-center justify-between border-b border-slate-200 pb-3">
              <h3 className="text-base font-bold text-[#1e2432] flex items-center gap-2">
                <span>🤝</span> Register Corporate Recruiter
              </h3>
              <button onClick={() => setShowCompanyModal(false)} className="text-slate-500 hover:text-[#1e2432]">
                ✕
              </button>
            </div>

            <form onSubmit={handleCreateCompany} className="space-y-4">
              <div className="space-y-1">
                <label className="text-xs font-medium text-slate-700">Company Name</label>
                <input
                  type="text"
                  value={compName}
                  onChange={(e) => setCompName(e.target.value)}
                  placeholder="e.g. Cisco Systems"
                  required
                  className="w-full bg-white border border-slate-300 rounded-lg px-3 py-2 text-sm text-slate-800 focus:border-indigo-400 outline-none"
                />
              </div>

              <div className="space-y-1">
                <label className="text-xs font-medium text-slate-700">Industry / Sector</label>
                <input
                  type="text"
                  value={compIndustry}
                  onChange={(e) => setCompIndustry(e.target.value)}
                  placeholder="e.g. Networking & Cybersecurity"
                  className="w-full bg-white border border-slate-300 rounded-lg px-3 py-2 text-sm text-slate-800 focus:border-indigo-400 outline-none"
                />
              </div>

              <div className="space-y-1">
                <label className="text-xs font-medium text-slate-700">Company Careers Website</label>
                <input
                  type="url"
                  value={compWebsite}
                  onChange={(e) => setCompWebsite(e.target.value)}
                  placeholder="https://jobs.cisco.com"
                  className="w-full bg-white border border-slate-300 rounded-lg px-3 py-2 text-sm text-slate-800 focus:border-indigo-400 outline-none"
                />
              </div>

              <div className="space-y-1">
                <label className="text-xs font-medium text-slate-700">HR / Recruiter Email (Optional)</label>
                <input
                  type="email"
                  value={compEmail}
                  onChange={(e) => setCompEmail(e.target.value)}
                  placeholder="campus-india@cisco.com"
                  className="w-full bg-white border border-slate-300 rounded-lg px-3 py-2 text-sm text-slate-800 focus:border-indigo-400 outline-none"
                />
              </div>

              <div className="flex justify-end gap-3 pt-3 border-t border-slate-200">
                <button
                  type="button"
                  onClick={() => setShowCompanyModal(false)}
                  className="px-4 py-2 rounded-xl text-xs text-slate-500 hover:text-[#1e2432] bg-slate-100"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSubmittingCompany}
                  className="px-5 py-2 rounded-xl text-xs font-medium bg-gradient-to-r from-indigo-500 to-purple-600 hover:from-indigo-400 hover:to-purple-500 text-white disabled:opacity-50"
                >
                  {isSubmittingCompany ? "Registering..." : "Register Company"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
