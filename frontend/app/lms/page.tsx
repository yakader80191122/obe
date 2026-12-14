"use client";

import { useEffect, useState } from "react";
import { api } from "@/lib/api";

type CourseOption = {
  id: number;
  code: string;
  title: string;
  semester?: number;
};

type LectureLog = {
  id: number;
  course_id: number;
  faculty_id: number | null;
  term: string;
  lecture_no: number;
  delivery_date: string;
  unit: number;
  topic: string;
  co_id: number | null;
  co_code: string | null;
  pedagogy: string;
  duration_minutes: number;
  remarks: string | null;
};

type CoProgressItem = {
  co_id: number;
  co_code: string;
  statement: string;
  bloom: string;
  delivered_lectures: number;
  delivered_hours: number;
  planned_hours: number;
  completion_pct: number;
  status: "COMPLETED" | "ON_TRACK" | "IN_PROGRESS" | "NOT_STARTED";
};

type CoProgressResponse = {
  course_id: number;
  course_code: string;
  course_title: string;
  term: string;
  total_lectures_delivered: number;
  total_hours_delivered: number;
  total_planned_hours: number;
  overall_completion_pct: number;
  co_progress: CoProgressItem[];
  pedagogy_breakdown: Record<string, number>;
  materials_count: number;
};

type CourseMaterialItem = {
  id: number;
  course_id: number;
  title: string;
  unit: number;
  co_id: number | null;
  co_code: string | null;
  material_type: string;
  file_url: string | null;
  external_link: string | null;
  description: string | null;
  created_at: string | null;
};

const PEDAGOGY_LABELS: Record<string, { label: string; icon: string; color: string }> = {
  CHALK_AND_TALK: { label: "Chalk & Talk", icon: "🖍️", color: "border-slate-300 bg-slate-100 text-slate-800" },
  PPT_PRESENTATION: { label: "PPT Slides", icon: "📽️", color: "border-[#0D6EFD]/35 bg-[#0D6EFD]/10 text-[#0D6EFD]" },
  BLENDED_LEARNING: { label: "Blended Learning", icon: "🌐", color: "border-[#423A8E]/30 bg-[#423A8E]/10 text-[#423A8E]" },
  CASE_STUDY: { label: "Case Study Analysis", icon: "💼", color: "border-amber-500/40 bg-[#FFC107]/15 text-amber-700" },
  PROBLEM_SOLVING: { label: "Problem Solving", icon: "🧩", color: "border-[#198754]/40 bg-[#198754]/10 text-[#198754]" },
  FLIPPED_CLASSROOM: { label: "Flipped Classroom", icon: "🔄", color: "border-[#009ea0]/35 bg-[#00CCCD]/15 text-[#008e90]" },
  LAB_DEMONSTRATION: { label: "Lab Demo", icon: "🔬", color: "border-[#DC3545]/35 bg-[#DC3545]/10 text-[#DC3545]" },
  GROUP_DISCUSSION: { label: "Group Discussion", icon: "👥", color: "border-[#423A8E]/30 bg-[#423A8E]/10 text-[#423A8E]" },
};

const MATERIAL_TYPE_LABELS: Record<string, { label: string; icon: string }> = {
  LECTURE_NOTES: { label: "Lecture Notes (PDF)", icon: "📝" },
  PRESENTATION_SLIDES: { label: "Presentation Deck", icon: "📊" },
  VIDEO_LECTURE: { label: "Video Lecture URL", icon: "🎥" },
  REFERENCE_ARTICLE: { label: "Reference Paper", icon: "📑" },
  ASSIGNMENT_BRIEF: { label: "Assignment Brief", icon: "📋" },
  LAB_MANUAL: { label: "Lab Manual", icon: "🧪" },
};

export default function LmsPage() {
  const [me, setMe] = useState<any>(null);
  const [activeTab, setActiveTab] = useState<"logs" | "progress" | "materials">("logs");
  const [courses, setCourses] = useState<CourseOption[]>([]);
  const [selectedCourseId, setSelectedCourseId] = useState<number | "">("");
  const [term, setTerm] = useState("2026-Odd");
  const [loading, setLoading] = useState(true);
  const [notification, setNotification] = useState<{ type: "success" | "error"; msg: string } | null>(null);

  // Data for selected course
  const [lectureLogs, setLectureLogs] = useState<LectureLog[]>([]);
  const [progressData, setProgressData] = useState<CoProgressResponse | null>(null);
  const [materials, setMaterials] = useState<CourseMaterialItem[]>([]);
  const [courseCos, setCourseCos] = useState<any[]>([]);

  // Log Lecture Form State
  const [showLogModal, setShowLogModal] = useState(false);
  const [newLectureNo, setNewLectureNo] = useState<number>(1);
  const [newDeliveryDate, setNewDeliveryDate] = useState(new Date().toISOString().slice(0, 10));
  const [newUnit, setNewUnit] = useState<number>(1);
  const [newTopic, setNewTopic] = useState("");
  const [newCoId, setNewCoId] = useState<number | "">("");
  const [newPedagogy, setNewPedagogy] = useState("CHALK_AND_TALK");
  const [newDuration, setNewDuration] = useState(60);
  const [newRemarks, setNewRemarks] = useState("");
  const [isSubmittingLog, setIsSubmittingLog] = useState(false);

  // Material Form State
  const [showMaterialModal, setShowMaterialModal] = useState(false);
  const [matTitle, setMatTitle] = useState("");
  const [matUnit, setMatUnit] = useState<number>(1);
  const [matCoId, setMatCoId] = useState<number | "">("");
  const [matType, setMatType] = useState("LECTURE_NOTES");
  const [matFileUrl, setMatFileUrl] = useState("");
  const [matExternalLink, setMatExternalLink] = useState("");
  const [matDesc, setMatDesc] = useState("");
  const [isSubmittingMat, setIsSubmittingMat] = useState(false);

  // Load initial courses
  useEffect(() => {
    loadCourses();
  }, []);

  // When selected course or term changes, refresh data
  useEffect(() => {
    if (selectedCourseId) {
      loadCourseData(Number(selectedCourseId), term);
    }
  }, [selectedCourseId, term]);

  const loadCourses = async () => {
    setLoading(true);
    try {
      const [userMe, data] = await Promise.all([
        api.me().catch(() => null),
        api.listLmsCourses().catch(() => api.listExcelCourseOptions()),
      ]);
      setMe(userMe);
      setCourses(data || []);
      if (data && data.length > 0) {
        setSelectedCourseId(data[0].id);
      }
    } catch (err: any) {
      setNotification({ type: "error", msg: "Failed to load course registry." });
    } finally {
      setLoading(false);
    }
  };

  const userPerms: string[] = me?.permissions || ["*"];
  const hasLmsPerm = (k: string) =>
    userPerms.includes("*") || userPerms.includes(k) || userPerms.includes(`${k.split(".")[0]}.*`);
  const canManageLms = hasLmsPerm("lms.manage");

  const loadCourseData = async (courseId: number, currentTerm: string) => {
    try {
      const [logs, prog, mats, cos] = await Promise.all([
        api.listLectureLogs(courseId, currentTerm).catch(() => []),
        api.getCoDeliveryProgress(courseId, currentTerm).catch(() => null),
        api.listCourseMaterials(courseId).catch(() => []),
        api.listLmsCourseCos(courseId).catch(() => api.listCos(courseId).catch(() => [])),
      ]);

      setLectureLogs(logs);
      setProgressData(prog);
      setMaterials(mats);
      setCourseCos(cos);

      // Auto-set next lecture number
      if (logs.length > 0) {
        const maxNo = Math.max(...logs.map((l: LectureLog) => l.lecture_no));
        setNewLectureNo(maxNo + 1);
      } else {
        setNewLectureNo(1);
      }

      if (cos.length > 0 && newCoId === "") {
        setNewCoId(cos[0].id);
      }
    } catch (err: any) {
      setNotification({ type: "error", msg: "Failed to load course LMS information." });
    }
  };

  const handleCreateLectureLog = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedCourseId) return;
    if (!newTopic.trim()) {
      setNotification({ type: "error", msg: "Topic statement is required." });
      return;
    }

    setIsSubmittingLog(true);
    setNotification(null);
    try {
      await api.createLectureLog(Number(selectedCourseId), {
        term,
        lecture_no: Number(newLectureNo),
        delivery_date: newDeliveryDate,
        unit: Number(newUnit),
        topic: newTopic.trim(),
        co_id: newCoId ? Number(newCoId) : null,
        pedagogy: newPedagogy,
        duration_minutes: Number(newDuration),
        remarks: newRemarks.trim() || null,
      });

      setNotification({ type: "success", msg: `Lecture #${newLectureNo} logged successfully!` });
      setShowLogModal(false);
      setNewTopic("");
      setNewRemarks("");
      await loadCourseData(Number(selectedCourseId), term);
    } catch (err: any) {
      setNotification({ type: "error", msg: err?.message || "Failed to log lecture delivery." });
    } finally {
      setIsSubmittingLog(false);
    }
  };

  const handleDeleteLog = async (logId: number) => {
    if (!selectedCourseId || !confirm("Are you sure you want to delete this lecture log?")) return;
    try {
      await api.deleteLectureLog(Number(selectedCourseId), logId);
      setNotification({ type: "success", msg: "Lecture record removed." });
      await loadCourseData(Number(selectedCourseId), term);
    } catch (err: any) {
      setNotification({ type: "error", msg: "Failed to delete lecture log." });
    }
  };

  const handleCreateMaterial = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedCourseId) return;
    if (!matTitle.trim()) {
      setNotification({ type: "error", msg: "Resource title is required." });
      return;
    }

    setIsSubmittingMat(true);
    setNotification(null);
    try {
      await api.createCourseMaterial(Number(selectedCourseId), {
        title: matTitle.trim(),
        unit: Number(matUnit),
        co_id: matCoId ? Number(matCoId) : null,
        material_type: matType,
        file_url: matFileUrl.trim() || null,
        external_link: matExternalLink.trim() || null,
        description: matDesc.trim() || null,
      });

      setNotification({ type: "success", msg: "Digital learning resource uploaded!" });
      setShowMaterialModal(false);
      setMatTitle("");
      setMatFileUrl("");
      setMatExternalLink("");
      setMatDesc("");
      await loadCourseData(Number(selectedCourseId), term);
    } catch (err: any) {
      setNotification({ type: "error", msg: err?.message || "Failed to save course material." });
    } finally {
      setIsSubmittingMat(false);
    }
  };

  const handleDeleteMaterial = async (materialId: number) => {
    if (!selectedCourseId || !confirm("Delete this digital course material?")) return;
    try {
      await api.deleteCourseMaterial(Number(selectedCourseId), materialId);
      setNotification({ type: "success", msg: "Resource deleted." });
      await loadCourseData(Number(selectedCourseId), term);
    } catch (err: any) {
      setNotification({ type: "error", msg: "Failed to delete resource." });
    }
  };

  const selectedCourse = courses.find((c) => c.id === Number(selectedCourseId));

  return (
    <div className="p-8 max-w-7xl mx-auto space-y-8 animate-fadeIn">
      {/* Header Banner */}
      <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4 border-b border-slate-200 pb-6">
        <div>
          <div className="flex items-center gap-3">
            <span className="text-3xl">📖</span>
            <h1 className="text-2xl font-bold bg-gradient-to-r from-blue-400 via-teal-400 to-emerald-400 bg-clip-text text-transparent">
              Teaching-Learning & LMS Integration
            </h1>
          </div>
          <p className="text-sm text-slate-500 mt-1">
            NBA Criterion 2 delivery tracking: Course Outcome lesson progress, daily lecture logs, teaching pedagogy breakdown, and digital learning repository.
          </p>
        </div>

        {/* Global Selectors */}
        <div className="flex flex-wrap items-center gap-3">
          <div className="space-y-1">
            <span className="text-xs text-slate-500 block font-medium">Selected Course</span>
            <select
              value={selectedCourseId}
              onChange={(e) => setSelectedCourseId(Number(e.target.value))}
              className="bg-slate-50 border border-slate-300 text-slate-800 text-sm rounded-lg px-3 py-2 outline-none focus:border-teal-400 min-w-[220px]"
            >
              {courses.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.code} - {c.title}
                </option>
              ))}
            </select>
          </div>

          <div className="space-y-1">
            <span className="text-xs text-slate-500 block font-medium">Term Slot</span>
            <select
              value={term}
              onChange={(e) => setTerm(e.target.value)}
              className="bg-slate-50 border border-slate-300 text-slate-800 text-sm rounded-lg px-3 py-2 outline-none focus:border-teal-400"
            >
              <option value="2026-Odd">2026-Odd Semester</option>
              <option value="2026-Even">2026-Even Semester</option>
            </select>
          </div>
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

      {/* Navigation Tabs */}
      <div className="flex border-b border-slate-200 space-x-2">
        <button
          onClick={() => setActiveTab("logs")}
          className={`px-5 py-3 font-medium text-sm transition-all border-b-2 flex items-center gap-2 ${
            activeTab === "logs"
              ? "border-teal-400 text-[#008e90] bg-teal-950/20"
              : "border-transparent text-slate-500 hover:text-slate-800 hover:border-slate-300"
          }`}
        >
          <span>📋</span> Lesson Plan & Delivery Log ({lectureLogs.length})
        </button>
        <button
          onClick={() => setActiveTab("progress")}
          className={`px-5 py-3 font-medium text-sm transition-all border-b-2 flex items-center gap-2 ${
            activeTab === "progress"
              ? "border-blue-400 text-[#0D6EFD] bg-[#0D6EFD]/10"
              : "border-transparent text-slate-500 hover:text-slate-800 hover:border-slate-300"
          }`}
        >
          <span>🎯</span> CO Delivery Progress & Pedagogy
        </button>
        <button
          onClick={() => setActiveTab("materials")}
          className={`px-5 py-3 font-medium text-sm transition-all border-b-2 flex items-center gap-2 ${
            activeTab === "materials"
              ? "border-emerald-400 text-[#198754] bg-[#198754]/10"
              : "border-transparent text-slate-500 hover:text-slate-800 hover:border-slate-300"
          }`}
        >
          <span>📚</span> Digital Learning Resources ({materials.length})
        </button>
      </div>

      {/* ======================================================== */}
      {/* TAB 1: DAILY LECTURE DELIVERY LOGS                       */}
      {/* ======================================================== */}
      {activeTab === "logs" && (
        <div className="space-y-6">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-lg font-semibold text-[#1e2432] flex items-center gap-2">
                <span>📋</span> Daily Classroom Lecture Delivery Logs
              </h2>
              <p className="text-xs text-slate-500">
                Course: <span className="text-[#008e90] font-semibold">{selectedCourse?.code} - {selectedCourse?.title}</span> • Term: {term}
              </p>
            </div>
            {canManageLms ? (
              <button
                onClick={() => setShowLogModal(true)}
                className="px-4 py-2.5 rounded-xl font-medium text-xs bg-gradient-to-r from-teal-500 to-blue-600 hover:from-teal-400 hover:to-blue-500 text-white shadow-lg shadow-teal-950/30 flex items-center gap-2 cursor-pointer transition-all"
              >
                <span>➕</span> Log Lecture Session
              </button>
            ) : (
              <span className="px-3 py-1.5 rounded-full text-xs font-bold bg-[#423A8E]/10 text-[#423A8E] border border-[#423A8E]/25">
                📖 Read-Only View
              </span>
            )}
          </div>

          {/* Lecture Logs Table */}
          <div className="glass-panel rounded-2xl border border-slate-200 overflow-hidden">
            <table className="w-full text-xs text-left">
              <thead className="bg-white text-slate-500 font-semibold border-b border-slate-200">
                <tr>
                  <th className="py-3 px-4 w-14 text-center">Lec #</th>
                  <th className="py-3 px-4 w-28">Date</th>
                  <th className="py-3 px-4 w-16 text-center">Unit</th>
                  <th className="py-3 px-4">Topic Delivered</th>
                  <th className="py-3 px-4 w-20 text-center">CO</th>
                  <th className="py-3 px-4 w-44">Pedagogy</th>
                  <th className="py-3 px-4 w-20 text-center">Duration</th>
                  <th className="py-3 px-4 w-16 text-center">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {lectureLogs.length === 0 ? (
                  <tr>
                    <td colSpan={8} className="py-8 text-center text-slate-500">
                      No lectures recorded yet for {term}. Click &quot;Log Lecture Session&quot; to begin tracking!
                    </td>
                  </tr>
                ) : (
                  lectureLogs.map((log) => {
                    const pedInfo = PEDAGOGY_LABELS[log.pedagogy] || {
                      label: log.pedagogy,
                      icon: "📝",
                      color: "border-slate-300 bg-slate-100 text-slate-700",
                    };
                    return (
                      <tr key={log.id} className="hover:bg-slate-100 transition-colors">
                        <td className="py-3 px-4 text-center font-bold text-[#008e90]">#{log.lecture_no}</td>
                        <td className="py-3 px-4 font-mono text-slate-700">{log.delivery_date}</td>
                        <td className="py-3 px-4 text-center">
                          <span className="px-2 py-0.5 rounded bg-slate-100 text-slate-700 border border-slate-300 font-medium">
                            Unit {log.unit}
                          </span>
                        </td>
                        <td className="py-3 px-4 font-medium text-slate-800">
                          {log.topic}
                          {log.remarks && (
                            <span className="block text-slate-500 text-[11px] mt-0.5 italic">
                              Note: {log.remarks}
                            </span>
                          )}
                        </td>
                        <td className="py-3 px-4 text-center font-mono font-bold text-[#008e90]">
                          {log.co_code ? (
                            <span className="px-2 py-0.5 rounded bg-[#00CCCD]/15 border border-[#009ea0]/35">
                              {log.co_code}
                            </span>
                          ) : (
                            <span className="text-slate-600">—</span>
                          )}
                        </td>
                        <td className="py-3 px-4">
                          <span
                            className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-semibold border ${pedInfo.color}`}
                          >
                            <span>{pedInfo.icon}</span> {pedInfo.label}
                          </span>
                        </td>
                        <td className="py-3 px-4 text-center text-slate-700 font-mono">
                          {log.duration_minutes}m
                        </td>
                        <td className="py-3 px-4 text-center">
                          {canManageLms ? (
                            <button
                              onClick={() => handleDeleteLog(log.id)}
                              className="text-[#DC3545] hover:text-[#DC3545] hover:bg-[#DC3545]/10 p-1.5 rounded transition-colors"
                              title="Delete log"
                            >
                              🗑️
                            </button>
                          ) : (
                            <span className="text-slate-400">—</span>
                          )}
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

      {/* ======================================================== */}
      {/* TAB 2: CO DELIVERY PROGRESS & CURRICULUM METER           */}
      {/* ======================================================== */}
      {activeTab === "progress" && progressData && (
        <div className="space-y-6">
          {/* KPI Summary Cards */}
          <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
            <div className="glass-panel p-5 rounded-2xl border border-slate-200 ">
              <div className="text-xs text-slate-500 font-medium">Lectures Conducted</div>
              <div className="text-2xl font-bold text-[#1e2432] mt-1">{progressData.total_lectures_delivered}</div>
              <div className="text-xs text-[#008e90] mt-1">Across all syllabus units</div>
            </div>

            <div className="glass-panel p-5 rounded-2xl border border-slate-200 ">
              <div className="text-xs text-slate-500 font-medium">Hours Taught</div>
              <div className="text-2xl font-bold text-[#0D6EFD] mt-1">
                {progressData.total_hours_delivered} / {progressData.total_planned_hours}h
              </div>
              <div className="text-xs text-slate-500 mt-1">Planned Course Contact Hours</div>
            </div>

            <div className="glass-panel p-5 rounded-2xl border border-slate-200 ">
              <div className="text-xs text-slate-500 font-medium">Curriculum Completion</div>
              <div className="text-2xl font-bold text-[#198754] mt-1">
                {progressData.overall_completion_pct}%
              </div>
              <div className="w-full bg-slate-100 rounded-full h-1.5 mt-2 overflow-hidden">
                <div
                  className="bg-emerald-500 h-1.5 rounded-full transition-all duration-500"
                  style={{ width: `${progressData.overall_completion_pct}%` }}
                />
              </div>
            </div>

            <div className="glass-panel p-5 rounded-2xl border border-slate-200 ">
              <div className="text-xs text-slate-500 font-medium">Learning Materials</div>
              <div className="text-2xl font-bold text-[#423A8E] mt-1">{progressData.materials_count}</div>
              <div className="text-xs text-slate-500 mt-1">Notes, slides & references uploaded</div>
            </div>
          </div>

          {/* CO-wise Delivery Progress Meter */}
          <div className="glass-panel p-6 rounded-2xl border border-slate-200 space-y-4">
            <div className="flex items-center justify-between border-b border-slate-200 pb-3">
              <div>
                <h3 className="text-base font-semibold text-[#1e2432] flex items-center gap-2">
                  <span>🎯</span> Course Outcome (CO) Delivery Status
                </h3>
                <p className="text-xs text-slate-500">
                  Target: ~{progressData.co_progress[0]?.planned_hours || 9} lecture contact hours per CO for full NBA accreditation compliance.
                </p>
              </div>
              <span className="text-xs px-2.5 py-1 rounded-full bg-[#0D6EFD]/10 text-[#0D6EFD] border border-[#0D6EFD]/35 font-semibold">
                NBA Criterion 2 Evidence
              </span>
            </div>

            <div className="space-y-4 pt-2">
              {progressData.co_progress.map((co) => (
                <div key={co.co_id} className="p-4 bg-white rounded-xl border border-slate-200 space-y-2">
                  <div className="flex flex-col md:flex-row md:items-center justify-between gap-2">
                    <div className="flex items-center gap-3">
                      <span className="px-2.5 py-1 rounded-lg bg-[#00CCCD]/15 text-[#008e90] border border-[#009ea0]/35 font-mono font-bold text-xs">
                        {co.co_code}
                      </span>
                      <span className="px-2 py-0.5 rounded bg-[#423A8E]/10 text-[#423A8E] border border-[#423A8E]/30 font-mono text-[11px] uppercase">
                        Bloom: {co.bloom}
                      </span>
                      <span className="text-xs text-slate-700 font-medium line-clamp-1">{co.statement}</span>
                    </div>

                    <div className="flex items-center gap-3 shrink-0">
                      <span className="text-xs text-slate-500 font-mono">
                        {co.delivered_hours}h / {co.planned_hours}h ({co.delivered_lectures} lectures)
                      </span>
                      <span
                        className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold border ${
                          co.status === "COMPLETED"
                            ? "bg-[#198754]/10 text-[#198754] border-[#198754]/35"
                            : co.status === "ON_TRACK"
                            ? "bg-[#0D6EFD]/10 text-[#0D6EFD] border-[#0D6EFD]/35"
                            : co.status === "IN_PROGRESS"
                            ? "bg-[#FFC107]/15 text-amber-700 border-amber-500/40"
                            : "bg-slate-50 text-slate-500 border-slate-200"
                        }`}
                      >
                        {co.status.replace("_", " ")} ({co.completion_pct}%)
                      </span>
                    </div>
                  </div>

                  {/* Progress Bar */}
                  <div className="w-full bg-slate-50 rounded-full h-2 overflow-hidden border border-slate-200">
                    <div
                      className={`h-2 rounded-full transition-all duration-500 ${
                        co.completion_pct >= 90
                          ? "bg-emerald-500"
                          : co.completion_pct >= 50
                          ? "bg-blue-500"
                          : co.completion_pct > 0
                          ? "bg-amber-500"
                          : "bg-slate-200"
                      }`}
                      style={{ width: `${co.completion_pct}%` }}
                    />
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Pedagogy Distribution Tally */}
          <div className="glass-panel p-6 rounded-2xl border border-slate-200 space-y-4">
            <h3 className="text-base font-semibold text-[#1e2432] flex items-center gap-2">
              <span>📊</span> Teaching Methodologies & Pedagogy Breakdown
            </h3>
            <p className="text-xs text-slate-500">
              Demonstrates diverse interactive teaching methodologies required for NBA Criterion 2.2.1.
            </p>

            <div className="grid grid-cols-2 md:grid-cols-4 gap-3 pt-2">
              {Object.entries(progressData.pedagogy_breakdown).map(([key, count]) => {
                const ped = PEDAGOGY_LABELS[key] || { label: key, icon: "📝", color: "border-slate-300 text-slate-700" };
                const pct = Math.round((count / progressData.total_lectures_delivered) * 100);
                return (
                  <div key={key} className="p-4 bg-white border border-slate-200 rounded-xl space-y-1">
                    <div className="flex items-center justify-between text-xs text-slate-500">
                      <span className="flex items-center gap-1.5">
                        <span>{ped.icon}</span> {ped.label}
                      </span>
                      <span className="font-bold text-[#1e2432]">{count} ({pct}%)</span>
                    </div>
                    <div className="w-full bg-slate-50 rounded-full h-1.5 overflow-hidden">
                      <div className="bg-teal-500 h-1.5 rounded-full" style={{ width: `${pct}%` }} />
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* ======================================================== */}
      {/* TAB 3: DIGITAL LEARNING RESOURCES                        */}
      {/* ======================================================== */}
      {activeTab === "materials" && (
        <div className="space-y-6">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-lg font-semibold text-[#1e2432] flex items-center gap-2">
                <span>📚</span> Digital Course Materials & Lecture Notes
              </h2>
              <p className="text-xs text-slate-500">
                Course: <span className="text-[#198754] font-semibold">{selectedCourse?.code} - {selectedCourse?.title}</span> • Attached to NBA Course File
              </p>
            </div>
            {canManageLms && (
              <button
                onClick={() => setShowMaterialModal(true)}
                className="px-4 py-2.5 rounded-xl font-medium text-xs bg-gradient-to-r from-emerald-500 to-teal-600 hover:from-emerald-400 hover:to-teal-500 text-white shadow-lg shadow-emerald-950/50 flex items-center gap-2 cursor-pointer transition-all"
              >
                <span>➕</span> Add Learning Material
              </button>
            )}
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {materials.length === 0 ? (
              <div className="col-span-full py-12 text-center text-slate-500 glass-panel rounded-2xl border border-slate-200">
                No digital materials uploaded yet for this course. Click &quot;Add Learning Material&quot; to upload notes, slides, or references.
              </div>
            ) : (
              materials.map((m) => {
                const typeInfo = MATERIAL_TYPE_LABELS[m.material_type] || { label: m.material_type, icon: "📁" };
                return (
                  <div
                    key={m.id}
                    className="glass-panel p-5 rounded-2xl border border-slate-200 space-y-3 flex flex-col justify-between"
                  >
                    <div className="space-y-2">
                      <div className="flex items-start justify-between gap-2">
                        <span className="text-2xl">{typeInfo.icon}</span>
                        <div className="flex items-center gap-1.5">
                          {m.co_code && (
                            <span className="px-2 py-0.5 rounded bg-[#00CCCD]/15 text-[#008e90] border border-[#009ea0]/35 font-mono font-bold text-[11px]">
                              {m.co_code}
                            </span>
                          )}
                          <span className="px-2 py-0.5 rounded bg-slate-100 text-slate-700 border border-slate-300 text-[11px] font-semibold">
                            Unit {m.unit}
                          </span>
                        </div>
                      </div>

                      <h3 className="font-semibold text-slate-800 text-sm">{m.title}</h3>
                      <p className="text-xs text-slate-500 line-clamp-2">{m.description || "No description provided."}</p>
                    </div>

                    <div className="pt-3 border-t border-slate-200 flex items-center justify-between text-xs">
                      <div>
                        {m.file_url ? (
                          <a
                            href={m.file_url}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="text-[#008e90] hover:text-[#008e90] font-medium underline flex items-center gap-1"
                          >
                            <span>🔗</span> View Document
                          </a>
                        ) : m.external_link ? (
                          <a
                            href={m.external_link}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="text-[#0D6EFD] hover:text-[#0D6EFD] font-medium underline flex items-center gap-1"
                          >
                            <span>🌐</span> External Link
                          </a>
                        ) : (
                          <span className="text-slate-500">File attached</span>
                        )}
                      </div>

                      {canManageLms && (
                        <button
                          onClick={() => handleDeleteMaterial(m.id)}
                          className="text-[#DC3545] hover:text-[#DC3545] text-xs p-1 rounded hover:bg-[#DC3545]/10 transition-colors"
                          title="Delete material"
                        >
                          🗑️ Remove
                        </button>
                      )}
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>
      )}

      {/* ======================================================== */}
      {/* MODAL: LOG LECTURE SESSION                               */}
      {/* ======================================================== */}
      {showLogModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-50 backdrop-blur-sm p-4">
          <div className="glass-panel border border-slate-300 rounded-2xl max-w-lg w-full p-6 space-y-5 shadow-2xl animate-scaleIn">
            <div className="flex items-center justify-between border-b border-slate-200 pb-3">
              <h3 className="text-base font-bold text-[#1e2432] flex items-center gap-2">
                <span>📝</span> Record Classroom Lecture Delivery
              </h3>
              <button onClick={() => setShowLogModal(false)} className="text-slate-500 hover:text-[#1e2432]">
                ✕
              </button>
            </div>

            <form onSubmit={handleCreateLectureLog} className="space-y-4">
              <div className="grid grid-cols-3 gap-3">
                <div className="space-y-1">
                  <label className="text-xs font-medium text-slate-700">Lecture #</label>
                  <input
                    type="number"
                    min="1"
                    value={newLectureNo}
                    onChange={(e) => setNewLectureNo(Number(e.target.value))}
                    required
                    className="w-full bg-white border border-slate-300 rounded-lg px-3 py-2 text-sm text-slate-800 focus:border-teal-400 outline-none"
                  />
                </div>
                <div className="space-y-1 col-span-2">
                  <label className="text-xs font-medium text-slate-700">Date Delivered</label>
                  <input
                    type="date"
                    value={newDeliveryDate}
                    onChange={(e) => setNewDeliveryDate(e.target.value)}
                    required
                    className="w-full bg-white border border-slate-300 rounded-lg px-3 py-2 text-sm text-slate-800 focus:border-teal-400 outline-none"
                  />
                </div>
              </div>

              <div className="space-y-1">
                <label className="text-xs font-medium text-slate-700">Topic Covered</label>
                <input
                  type="text"
                  value={newTopic}
                  onChange={(e) => setNewTopic(e.target.value)}
                  placeholder="e.g. Asymptotic Notations & Master Theorem Proofs"
                  required
                  className="w-full bg-white border border-slate-300 rounded-lg px-3 py-2 text-sm text-slate-800 focus:border-teal-400 outline-none"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label className="text-xs font-medium text-slate-700">Syllabus Unit</label>
                  <select
                    value={newUnit}
                    onChange={(e) => setNewUnit(Number(e.target.value))}
                    className="w-full bg-white border border-slate-300 rounded-lg px-3 py-2 text-sm text-slate-800 focus:border-teal-400 outline-none"
                  >
                    {[1, 2, 3, 4, 5].map((u) => (
                      <option key={u} value={u}>
                        Unit {u}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="space-y-1">
                  <label className="text-xs font-medium text-slate-700">Course Outcome (CO)</label>
                  <select
                    value={newCoId}
                    onChange={(e) => setNewCoId(e.target.value ? Number(e.target.value) : "")}
                    className="w-full bg-white border border-slate-300 rounded-lg px-3 py-2 text-sm text-slate-800 focus:border-teal-400 outline-none"
                  >
                    <option value="">-- Tag Outcome --</option>
                    {courseCos.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.code} ({c.bloom?.toUpperCase()})
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label className="text-xs font-medium text-slate-700">Pedagogy / Method</label>
                  <select
                    value={newPedagogy}
                    onChange={(e) => setNewPedagogy(e.target.value)}
                    className="w-full bg-white border border-slate-300 rounded-lg px-3 py-2 text-sm text-slate-800 focus:border-teal-400 outline-none"
                  >
                    {Object.entries(PEDAGOGY_LABELS).map(([k, v]) => (
                      <option key={k} value={k}>
                        {v.icon} {v.label}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="space-y-1">
                  <label className="text-xs font-medium text-slate-700">Duration (Minutes)</label>
                  <input
                    type="number"
                    min="15"
                    max="360"
                    value={newDuration}
                    onChange={(e) => setNewDuration(Number(e.target.value))}
                    className="w-full bg-white border border-slate-300 rounded-lg px-3 py-2 text-sm text-slate-800 focus:border-teal-400 outline-none"
                  />
                </div>
              </div>

              <div className="space-y-1">
                <label className="text-xs font-medium text-slate-700">Faculty Remarks / Student Interaction</label>
                <input
                  type="text"
                  value={newRemarks}
                  onChange={(e) => setNewRemarks(e.target.value)}
                  placeholder="e.g. Conducted mini-quiz; students understood asymptotic limits"
                  className="w-full bg-white border border-slate-300 rounded-lg px-3 py-2 text-sm text-slate-800 focus:border-teal-400 outline-none"
                />
              </div>

              <div className="flex justify-end gap-3 pt-3 border-t border-slate-200">
                <button
                  type="button"
                  onClick={() => setShowLogModal(false)}
                  className="px-4 py-2 rounded-xl text-xs text-slate-500 hover:text-[#1e2432] bg-slate-100 hover:bg-slate-200"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSubmittingLog}
                  className="px-5 py-2 rounded-xl text-xs font-medium bg-gradient-to-r from-teal-500 to-blue-600 hover:from-teal-400 hover:to-blue-500 text-[#1e2432] disabled:opacity-50"
                >
                  {isSubmittingLog ? "Saving..." : "Save Lecture Log"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ======================================================== */}
      {/* MODAL: ADD COURSE MATERIAL                               */}
      {/* ======================================================== */}
      {showMaterialModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-50 backdrop-blur-sm p-4">
          <div className="glass-panel border border-slate-300 rounded-2xl max-w-lg w-full p-6 space-y-5 shadow-2xl animate-scaleIn">
            <div className="flex items-center justify-between border-b border-slate-200 pb-3">
              <h3 className="text-base font-bold text-[#1e2432] flex items-center gap-2">
                <span>📚</span> Upload Digital Learning Resource
              </h3>
              <button onClick={() => setShowMaterialModal(false)} className="text-slate-500 hover:text-[#1e2432]">
                ✕
              </button>
            </div>

            <form onSubmit={handleCreateMaterial} className="space-y-4">
              <div className="space-y-1">
                <label className="text-xs font-medium text-slate-700">Material Title</label>
                <input
                  type="text"
                  value={matTitle}
                  onChange={(e) => setMatTitle(e.target.value)}
                  placeholder="e.g. Unit 2 Complete Lecture Slides with Case Studies"
                  required
                  className="w-full bg-white border border-slate-300 rounded-lg px-3 py-2 text-sm text-slate-800 focus:border-emerald-400 outline-none"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label className="text-xs font-medium text-slate-700">Resource Type</label>
                  <select
                    value={matType}
                    onChange={(e) => setMatType(e.target.value)}
                    className="w-full bg-white border border-slate-300 rounded-lg px-3 py-2 text-sm text-slate-800 focus:border-emerald-400 outline-none"
                  >
                    {Object.entries(MATERIAL_TYPE_LABELS).map(([k, v]) => (
                      <option key={k} value={k}>
                        {v.icon} {v.label}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="space-y-1">
                  <label className="text-xs font-medium text-slate-700">Unit</label>
                  <select
                    value={matUnit}
                    onChange={(e) => setMatUnit(Number(e.target.value))}
                    className="w-full bg-white border border-slate-300 rounded-lg px-3 py-2 text-sm text-slate-800 focus:border-emerald-400 outline-none"
                  >
                    {[1, 2, 3, 4, 5].map((u) => (
                      <option key={u} value={u}>
                        Unit {u}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="space-y-1">
                <label className="text-xs font-medium text-slate-700">Course Outcome (CO)</label>
                <select
                  value={matCoId}
                  onChange={(e) => setMatCoId(e.target.value ? Number(e.target.value) : "")}
                  className="w-full bg-white border border-slate-300 rounded-lg px-3 py-2 text-sm text-slate-800 focus:border-emerald-400 outline-none"
                >
                  <option value="">-- Tag Outcome (Optional) --</option>
                  {courseCos.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.code} ({c.bloom?.toUpperCase()})
                    </option>
                  ))}
                </select>
              </div>

              <div className="space-y-1">
                <label className="text-xs font-medium text-slate-700">Document / Cloud Storage URL</label>
                <input
                  type="url"
                  value={matFileUrl}
                  onChange={(e) => setMatFileUrl(e.target.value)}
                  placeholder="https://storage.obe.edu/notes/unit2.pdf"
                  className="w-full bg-white border border-slate-300 rounded-lg px-3 py-2 text-sm text-slate-800 focus:border-emerald-400 outline-none"
                />
              </div>

              <div className="space-y-1">
                <label className="text-xs font-medium text-slate-700">External Video or Web Link (Optional)</label>
                <input
                  type="url"
                  value={matExternalLink}
                  onChange={(e) => setMatExternalLink(e.target.value)}
                  placeholder="https://youtube.com/watch?v=..."
                  className="w-full bg-white border border-slate-300 rounded-lg px-3 py-2 text-sm text-slate-800 focus:border-emerald-400 outline-none"
                />
              </div>

              <div className="space-y-1">
                <label className="text-xs font-medium text-slate-700">Summary / Description</label>
                <textarea
                  rows={2}
                  value={matDesc}
                  onChange={(e) => setMatDesc(e.target.value)}
                  placeholder="Key concepts, sample problems, or case study instructions..."
                  className="w-full bg-white border border-slate-300 rounded-lg px-3 py-2 text-sm text-slate-800 focus:border-emerald-400 outline-none"
                />
              </div>

              <div className="flex justify-end gap-3 pt-3 border-t border-slate-200">
                <button
                  type="button"
                  onClick={() => setShowMaterialModal(false)}
                  className="px-4 py-2 rounded-xl text-xs text-slate-500 hover:text-[#1e2432] bg-slate-100 hover:bg-slate-200"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSubmittingMat}
                  className="px-5 py-2 rounded-xl text-xs font-medium bg-gradient-to-r from-emerald-500 to-teal-600 hover:from-emerald-400 hover:to-teal-500 text-white disabled:opacity-50"
                >
                  {isSubmittingMat ? "Saving..." : "Save Material"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
