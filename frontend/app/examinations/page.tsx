"use client";

import { useEffect, useState } from "react";
import { api } from "@/lib/api";

type ExamHallItem = {
  id: number;
  hall_code: string;
  name: string;
  rows: number;
  cols: number;
  seats_per_bench: number;
  total_benches: number;
  total_capacity: number;
};

type ExamSessionItem = {
  id: number;
  name: string;
  session_date: string;
  slot: string;
  academic_year: string;
};

type GeneratedPaper = {
  id: number;
  title: string;
  duration_minutes: number;
  max_marks: number;
  blueprint: any;
};

type DoorSeat = {
  bench_no: number;
  position: string;
  roll_no: string;
  student_name: string;
  course_code: string;
  course_title: string;
};

type DoorChartData = {
  hall_code: string;
  hall_name: string;
  session_name: string;
  session_date: string;
  slot: string;
  total_seated: number;
  seats: DoorSeat[];
};

export default function ExaminationsPage() {
  const [activeTab, setActiveTab] = useState<"paper" | "seating" | "halls" | "sessions">("paper");
  const [user, setUser] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [notification, setNotification] = useState<{ type: "success" | "error"; msg: string } | null>(null);

  // Reference Data
  const [courses, setCourses] = useState<any[]>([]);
  const [halls, setHalls] = useState<ExamHallItem[]>([]);
  const [sessions, setSessions] = useState<ExamSessionItem[]>([]);
  const [academicYear, setAcademicYear] = useState("2026-2027");

  // Question Paper Generator State
  const [selectedCourseId, setSelectedCourseId] = useState<number | "">("");
  const [paperTitle, setPaperTitle] = useState("End Semester Degree Examination");
  const [paperDuration, setPaperDuration] = useState(180);
  const [paperMaxMarks, setPaperMaxMarks] = useState(100);
  const [isGeneratingPaper, setIsGeneratingPaper] = useState(false);
  const [currentPaper, setCurrentPaper] = useState<GeneratedPaper | null>(null);
  const [savedPapers, setSavedPapers] = useState<any[]>([]);

  // Seating Arrangement State
  const [selectedSessionId, setSelectedSessionId] = useState<number | "">("");
  const [selectedHallIds, setSelectedHallIds] = useState<number[]>([]);
  const [selectedCourseIds, setSelectedCourseIds] = useState<number[]>([]);
  const [seatingTerm, setSeatingTerm] = useState("2026-Odd");
  const [isGeneratingSeating, setIsGeneratingSeating] = useState(false);
  const [seatingResult, setSeatingResult] = useState<any | null>(null);

  // Door Chart State
  const [viewingDoorHallId, setViewingDoorHallId] = useState<number | null>(null);
  const [doorChartData, setDoorChartData] = useState<DoorChartData | null>(null);
  const [loadingDoorChart, setLoadingDoorChart] = useState(false);

  // New Hall Modal/Form State
  const [newHallCode, setNewHallCode] = useState("");
  const [newHallName, setNewHallName] = useState("");
  const [newHallRows, setNewHallRows] = useState(5);
  const [newHallCols, setNewHallCols] = useState(5);
  const [newHallSeatsPerBench, setNewHallSeatsPerBench] = useState(2);
  const [isCreatingHall, setIsCreatingHall] = useState(false);

  // New Session Form State
  const [newSessionName, setNewSessionName] = useState("");
  const [newSessionDate, setNewSessionDate] = useState(new Date().toISOString().slice(0, 10));
  const [newSessionSlot, setNewSessionSlot] = useState("FN");
  const [isCreatingSession, setIsCreatingSession] = useState(false);

  useEffect(() => {
    loadInitialData();
  }, [academicYear]);

  const loadInitialData = async () => {
    setLoading(true);
    try {
      const [userData, coursesData, hallsData, sessionsData, papersData] = await Promise.all([
        api.me().catch(() => null),
        api.listExamCourses().catch(() => api.listExcelCourseOptions().catch(() => [])),
        api.listExamHalls().catch(() => []),
        api.listExamSessions(academicYear).catch(() => []),
        api.listExamPapers().catch(() => []),
      ]);

      setUser(userData);
      setCourses(coursesData);
      setHalls(hallsData);
      setSessions(sessionsData);
      setSavedPapers(Array.isArray(papersData) ? papersData : []);

      if (coursesData.length > 0 && selectedCourseId === "") {
        setSelectedCourseId(coursesData[0].id);
      }
      if (sessionsData.length > 0 && selectedSessionId === "") {
        setSelectedSessionId(sessionsData[0].id);
        if (hallsData.length > 0) {
          api.getHallDoorChart(sessionsData[0].id, hallsData[0].id)
            .then((chart) => {
              if (chart?.seats?.length > 0) {
                setViewingDoorHallId(hallsData[0].id);
                setDoorChartData(chart);
              }
            })
            .catch(() => {});
        }
      }
      if (Array.isArray(papersData) && papersData.length > 0 && !currentPaper) {
        setCurrentPaper(papersData[0]);
      }
    } catch (err: any) {
      setNotification({ type: "error", msg: "Failed to initialize examination data." });
    } finally {
      setLoading(false);
    }
  };

  const examPerms: string[] = user?.permissions || ["*"];
  const hasExamPerm = (k: string) =>
    examPerms.includes("*") || examPerms.includes(k) || examPerms.includes(`${k.split(".")[0]}.*`);
  const canManageExams = hasExamPerm("examinations.manage");

  const handleGeneratePaper = async () => {
    if (!selectedCourseId) {
      setNotification({ type: "error", msg: "Please select a course to generate paper." });
      return;
    }

    setIsGeneratingPaper(true);
    setNotification(null);
    try {
      const res = await api.generateQuestionPaper({
        course_id: Number(selectedCourseId),
        title: paperTitle,
        duration_minutes: Number(paperDuration),
        max_marks: Number(paperMaxMarks),
        exam_session_id: selectedSessionId ? Number(selectedSessionId) : null,
      });
      setCurrentPaper(res);
      setNotification({ type: "success", msg: "Question paper blueprint generated successfully with Bloom balance!" });
    } catch (err: any) {
      setNotification({ type: "error", msg: err?.message || "Failed to generate question paper." });
    } finally {
      setIsGeneratingPaper(false);
    }
  };

  const handleGenerateSeating = async () => {
    if (!selectedSessionId) {
      setNotification({ type: "error", msg: "Please select an examination session." });
      return;
    }
    if (selectedHallIds.length === 0) {
      setNotification({ type: "error", msg: "Please select at least one examination hall." });
      return;
    }
    if (selectedCourseIds.length < 2) {
      setNotification({ type: "error", msg: "Please select at least 2 courses for alternate anti-cheating seating." });
      return;
    }

    setIsGeneratingSeating(true);
    setNotification(null);
    try {
      const res = await api.generateSeatingAllocation({
        exam_session_id: Number(selectedSessionId),
        hall_ids: selectedHallIds,
        course_ids: selectedCourseIds,
        term: seatingTerm,
      });
      setSeatingResult(res);
      setNotification({
        type: "success",
        msg: `Seating generated successfully! ${res.total_allocated} students seated across ${res.halls_count} hall(s).`,
      });
    } catch (err: any) {
      setNotification({ type: "error", msg: err?.message || "Failed to generate seating allocation." });
    } finally {
      setIsGeneratingSeating(false);
    }
  };

  const handleViewDoorChart = async (hallId: number) => {
    if (!selectedSessionId) return;
    setViewingDoorHallId(hallId);
    setLoadingDoorChart(true);
    try {
      const data = await api.getHallDoorChart(Number(selectedSessionId), hallId);
      setDoorChartData(data);
    } catch (err: any) {
      setNotification({ type: "error", msg: "Failed to load door seating chart." });
    } finally {
      setLoadingDoorChart(false);
    }
  };

  const handleCreateHall = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newHallCode.trim() || !newHallName.trim()) {
      setNotification({ type: "error", msg: "Hall code and name are required." });
      return;
    }

    setIsCreatingHall(true);
    setNotification(null);
    try {
      await api.createExamHall({
        hall_code: newHallCode.trim(),
        name: newHallName.trim(),
        rows: Number(newHallRows),
        cols: Number(newHallCols),
        seats_per_bench: Number(newHallSeatsPerBench),
      });
      setNotification({ type: "success", msg: `Hall ${newHallCode} registered successfully!` });
      setNewHallCode("");
      setNewHallName("");
      const updatedHalls = await api.listExamHalls();
      setHalls(updatedHalls);
    } catch (err: any) {
      setNotification({ type: "error", msg: err?.message || "Failed to register hall." });
    } finally {
      setIsCreatingHall(false);
    }
  };

  const handleCreateSession = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newSessionName.trim()) {
      setNotification({ type: "error", msg: "Session name is required." });
      return;
    }

    setIsCreatingSession(true);
    setNotification(null);
    try {
      await api.createExamSession({
        name: newSessionName.trim(),
        session_date: newSessionDate,
        slot: newSessionSlot,
        academic_year: academicYear,
      });
      setNotification({ type: "success", msg: "Exam session added to timetable!" });
      setNewSessionName("");
      const updatedSessions = await api.listExamSessions(academicYear);
      setSessions(updatedSessions);
    } catch (err: any) {
      setNotification({ type: "error", msg: err?.message || "Failed to create session." });
    } finally {
      setIsCreatingSession(false);
    }
  };

  const toggleCourseSelection = (id: number) => {
    if (selectedCourseIds.includes(id)) {
      setSelectedCourseIds(selectedCourseIds.filter((cid) => cid !== id));
    } else {
      setSelectedCourseIds([...selectedCourseIds, id]);
    }
  };

  const toggleHallSelection = (id: number) => {
    if (selectedHallIds.includes(id)) {
      setSelectedHallIds(selectedHallIds.filter((hid) => hid !== id));
    } else {
      setSelectedHallIds([...selectedHallIds, id]);
    }
  };

  const printDocument = () => {
    window.print();
  };

  return (
    <div className="p-8 max-w-7xl mx-auto space-y-8 animate-fadeIn">
      {/* Header Banner */}
      <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4 border-b border-slate-200 pb-6 print:hidden">
        <div>
          <div className="flex items-center gap-3">
            <span className="text-3xl">📝</span>
            <h1 className="text-2xl font-bold bg-gradient-to-r from-cyan-400 via-indigo-400 to-purple-400 bg-clip-text text-transparent">
              Examinations & Anti-Cheating Seating Suite
            </h1>
          </div>
          <p className="text-sm text-slate-500 mt-1">
            Autonomous Bloom&apos;s Taxonomy question paper blueprint balancer and bipartite alternate examination hall seating planner.
          </p>
        </div>

        <div className="flex items-center gap-3">
          <select
            value={academicYear}
            onChange={(e) => setAcademicYear(e.target.value)}
            className="bg-slate-50 border border-slate-300 text-slate-800 text-sm rounded-lg px-3 py-2 outline-none focus:border-[#423A8E]"
          >
            <option value="2026-2027">AY 2026-2027</option>
            <option value="2025-2026">AY 2025-2026</option>
          </select>
        </div>
      </div>

      {/* Notifications */}
      {notification && (
        <div
          className={`p-4 rounded-xl border text-sm flex items-center justify-between print:hidden ${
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

      {/* Nav Tabs */}
      <div className="flex border-b border-slate-200 space-x-2 print:hidden">
        <button
          onClick={() => setActiveTab("paper")}
          className={`px-5 py-3 font-medium text-sm transition-all border-b-2 flex items-center gap-2 ${
            activeTab === "paper"
              ? "border-cyan-400 text-[#008e90] bg-[#00CCCD]/15"
              : "border-transparent text-slate-500 hover:text-slate-800 hover:border-slate-300"
          }`}
        >
          <span>📄</span> AI Question Paper Generator
        </button>
        <button
          onClick={() => setActiveTab("seating")}
          className={`px-5 py-3 font-medium text-sm transition-all border-b-2 flex items-center gap-2 ${
            activeTab === "seating"
              ? "border-indigo-400 text-[#423A8E] bg-[#423A8E]/10"
              : "border-transparent text-slate-500 hover:text-slate-800 hover:border-slate-300"
          }`}
        >
          <span>🪑</span> Anti-Cheating Seating Planner
        </button>
        <button
          onClick={() => setActiveTab("halls")}
          className={`px-5 py-3 font-medium text-sm transition-all border-b-2 flex items-center gap-2 ${
            activeTab === "halls"
              ? "border-purple-400 text-[#423A8E] bg-[#423A8E]/10"
              : "border-transparent text-slate-500 hover:text-slate-800 hover:border-slate-300"
          }`}
        >
          <span>🏛️</span> Exam Halls ({halls.length})
        </button>
        <button
          onClick={() => setActiveTab("sessions")}
          className={`px-5 py-3 font-medium text-sm transition-all border-b-2 flex items-center gap-2 ${
            activeTab === "sessions"
              ? "border-emerald-400 text-[#198754] bg-[#198754]/10"
              : "border-transparent text-slate-500 hover:text-slate-800 hover:border-slate-300"
          }`}
        >
          <span>📅</span> Timetable Sessions ({sessions.length})
        </button>
      </div>

      {/* ======================================================== */}
      {/* TAB 1: AI QUESTION PAPER GENERATOR                      */}
      {/* ======================================================== */}
      {activeTab === "paper" && (
        <div className="space-y-6">
          <div className="glass-panel p-6 rounded-2xl border border-slate-200 print:hidden">
            <h2 className="text-lg font-semibold text-[#1e2432] mb-2 flex items-center gap-2">
              <span>🎯</span> Configure Question Paper Parameters
            </h2>
            <p className="text-xs text-slate-500 mb-6">
              Generates an NBA/NAAC audit-ready paper with guaranteed 100% Course Outcome (CO1–CO5) coverage and Bloom&apos;s Revised Taxonomy distribution (K1 to K6).
            </p>

            <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
              <div className="space-y-1">
                <label className="text-xs font-medium text-slate-700">Select Course</label>
                <select
                  value={selectedCourseId}
                  onChange={(e) => setSelectedCourseId(Number(e.target.value))}
                  className="w-full bg-white border border-slate-300 rounded-lg px-3 py-2 text-sm text-slate-800 focus:border-cyan-400 outline-none"
                >
                  <option value="">-- Choose Course --</option>
                  {courses.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.code} - {c.title}
                    </option>
                  ))}
                </select>
              </div>

              <div className="space-y-1">
                <label className="text-xs font-medium text-slate-700">Examination Title</label>
                <input
                  type="text"
                  value={paperTitle}
                  onChange={(e) => setPaperTitle(e.target.value)}
                  className="w-full bg-white border border-slate-300 rounded-lg px-3 py-2 text-sm text-slate-800 focus:border-cyan-400 outline-none"
                  placeholder="e.g. End Semester Examination"
                />
              </div>

              <div className="space-y-1">
                <label className="text-xs font-medium text-slate-700">Duration (Minutes)</label>
                <input
                  type="number"
                  value={paperDuration}
                  onChange={(e) => setPaperDuration(Number(e.target.value))}
                  className="w-full bg-white border border-slate-300 rounded-lg px-3 py-2 text-sm text-slate-800 focus:border-cyan-400 outline-none"
                />
              </div>

              <div className="space-y-1">
                <label className="text-xs font-medium text-slate-700">Maximum Marks</label>
                <input
                  type="number"
                  value={paperMaxMarks}
                  onChange={(e) => setPaperMaxMarks(Number(e.target.value))}
                  className="w-full bg-white border border-slate-300 rounded-lg px-3 py-2 text-sm text-slate-800 focus:border-cyan-400 outline-none"
                />
              </div>
            </div>

            {savedPapers.length > 0 && (
              <div className="mt-4 pt-4 border-t border-slate-200 flex flex-wrap items-center gap-2">
                <span className="text-[11px] font-bold uppercase text-slate-500">Saved Blueprints:</span>
                {savedPapers.slice(0, 6).map((p: any) => (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => setCurrentPaper(p)}
                    className={`px-3 py-1 rounded-lg text-xs font-semibold border transition cursor-pointer ${
                      currentPaper?.id === p.id
                        ? "bg-[#423A8E] text-white border-[#423A8E]"
                        : "bg-slate-50 text-slate-700 border-slate-300 hover:border-[#423A8E]"
                    }`}
                  >
                    #{p.id} {p.title}
                  </button>
                ))}
              </div>
            )}

            {canManageExams && (
              <div className="mt-6 flex justify-end">
                <button
                  onClick={handleGeneratePaper}
                  disabled={isGeneratingPaper || !selectedCourseId}
                  className="px-6 py-2.5 rounded-xl font-medium text-sm bg-gradient-to-r from-cyan-500 to-blue-600 hover:from-cyan-400 hover:to-blue-500 text-white shadow-lg shadow-cyan-950/50 disabled:opacity-50 flex items-center gap-2 cursor-pointer transition-all"
                >
                  {isGeneratingPaper ? (
                    <>
                      <span className="animate-spin text-lg">⏳</span> Generating Balanced Blueprint...
                    </>
                  ) : (
                    <>
                      <span>⚡</span> Generate Balanced Question Paper
                    </>
                  )}
                </button>
              </div>
            )}
          </div>

          {/* Generated Paper Preview / Printable Sheet */}
          {currentPaper && (
            <div className="space-y-4">
              <div className="flex items-center justify-between print:hidden">
                <div className="flex items-center gap-3">
                  <span className="text-xs font-semibold px-2.5 py-1 rounded-full bg-[#00CCCD]/15 text-[#008e90] border border-[#009ea0]/35">
                    Blueprint #{currentPaper.id}
                  </span>
                  <span className="text-xs text-slate-500">
                    Duration: {currentPaper.duration_minutes} mins | Max Marks: {currentPaper.max_marks}
                  </span>
                </div>
                <button
                  onClick={printDocument}
                  className="px-4 py-2 rounded-lg bg-slate-100 hover:bg-slate-200 text-[#1e2432] text-xs font-medium border border-slate-300 flex items-center gap-2 cursor-pointer"
                >
                  <span>🖨️</span> Print / Save PDF
                </button>
              </div>

              {/* Printable Question Paper Canvas */}
              <div className="bg-white text-slate-900 p-10 rounded-2xl shadow-2xl border border-slate-300 print:p-0 print:border-none print:shadow-none print:rounded-none">
                {/* Header */}
                <div className="text-center border-b-2 border-slate-900 pb-5 mb-6">
                  <h1 className="text-xl font-bold uppercase tracking-wider text-slate-900">
                    {currentPaper.blueprint.header?.college_name || "Institutional Examination Authority"}
                  </h1>
                  <p className="text-xs text-slate-600 uppercase font-semibold">
                    College Code: {currentPaper.blueprint.header?.college_code || "ALPHA"} | Academic Year: {academicYear}
                  </p>
                  <h2 className="text-base font-bold mt-2 text-slate-800">{currentPaper.title}</h2>
                  <div className="flex justify-between text-xs font-semibold mt-3 text-slate-700 border-t border-slate-300 pt-2">
                    <span>Course: {currentPaper.blueprint.header?.course_code} - {currentPaper.blueprint.header?.course_title}</span>
                    <span>Time: {currentPaper.duration_minutes / 60} Hours</span>
                    <span>Max Marks: {currentPaper.max_marks}</span>
                  </div>
                </div>

                {/* Instructions */}
                <div className="mb-6 p-3 bg-slate-100 rounded-lg border border-slate-200 text-xs text-slate-700">
                  <span className="font-bold block mb-1">General Instructions:</span>
                  <ul className="list-disc list-inside space-y-0.5">
                    {currentPaper.blueprint.header?.instructions?.map((inst: string, idx: number) => (
                      <li key={idx}>{inst}</li>
                    ))}
                  </ul>
                </div>

                {/* PART A */}
                <div className="mb-8">
                  <div className="border-b border-slate-400 pb-1 mb-3 flex justify-between items-end">
                    <h3 className="font-bold text-sm tracking-wide">{currentPaper.blueprint.part_a?.title}</h3>
                    <span className="text-xs italic text-slate-600">{currentPaper.blueprint.part_a?.instructions}</span>
                  </div>
                  <table className="w-full text-xs">
                    <thead>
                      <tr className="border-b border-slate-300 text-slate-600 font-semibold text-left">
                        <th className="py-1 w-10">Q#</th>
                        <th className="py-1">Question Statement</th>
                        <th className="py-1 w-16 text-center">CO</th>
                        <th className="py-1 w-16 text-center">Bloom</th>
                        <th className="py-1 w-16 text-right">Marks</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200">
                      {currentPaper.blueprint.part_a?.questions?.map((q: any) => (
                        <tr key={q.q_no} className="hover:bg-slate-50">
                          <td className="py-2 font-bold text-slate-700">{q.q_no}.</td>
                          <td className="py-2 text-slate-800">{q.text}</td>
                          <td className="py-2 text-center font-mono font-medium text-cyan-800">{q.co}</td>
                          <td className="py-2 text-center font-mono font-medium text-indigo-800 uppercase">{q.bloom}</td>
                          <td className="py-2 text-right font-bold text-slate-900">{q.marks}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                {/* PART B */}
                <div className="mb-8">
                  <div className="border-b border-slate-400 pb-1 mb-3 flex justify-between items-end">
                    <h3 className="font-bold text-sm tracking-wide">{currentPaper.blueprint.part_b?.title}</h3>
                    <span className="text-xs italic text-slate-600">{currentPaper.blueprint.part_b?.instructions}</span>
                  </div>
                  <div className="space-y-4 text-xs">
                    {currentPaper.blueprint.part_b?.questions?.map((q: any) => (
                      <div key={q.q_no} className="p-3 bg-slate-50 rounded-lg border border-slate-200 space-y-2">
                        {/* Option A */}
                        <div className="flex justify-between items-start">
                          <div className="flex-1 pr-4">
                            <span className="font-bold mr-2 text-slate-800">{q.option_a?.label}</span>
                            <span className="text-slate-800">{q.option_a?.text}</span>
                          </div>
                          <div className="flex items-center gap-3 shrink-0">
                            <span className="font-mono text-cyan-800 font-semibold">{q.option_a?.co}</span>
                            <span className="font-mono text-indigo-800 uppercase font-semibold">{q.option_a?.bloom}</span>
                            <span className="font-bold text-slate-900">({q.option_a?.marks})</span>
                          </div>
                        </div>

                        <div className="text-center font-bold text-slate-500 text-xs py-0.5 tracking-wider">[ OR ]</div>

                        {/* Option B */}
                        <div className="flex justify-between items-start">
                          <div className="flex-1 pr-4">
                            <span className="font-bold mr-2 text-slate-800">{q.option_b?.label}</span>
                            <span className="text-slate-800">{q.option_b?.text}</span>
                          </div>
                          <div className="flex items-center gap-3 shrink-0">
                            <span className="font-mono text-cyan-800 font-semibold">{q.option_b?.co}</span>
                            <span className="font-mono text-indigo-800 uppercase font-semibold">{q.option_b?.bloom}</span>
                            <span className="font-bold text-slate-900">({q.option_b?.marks})</span>
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>

                {/* PART C */}
                <div className="mb-8">
                  <div className="border-b border-slate-400 pb-1 mb-3 flex justify-between items-end">
                    <h3 className="font-bold text-sm tracking-wide">{currentPaper.blueprint.part_c?.title}</h3>
                    <span className="text-xs italic text-slate-600">{currentPaper.blueprint.part_c?.instructions}</span>
                  </div>
                  <div className="p-3 bg-slate-50 rounded-lg border border-slate-200 space-y-2 text-xs">
                    {/* Option A */}
                    <div className="flex justify-between items-start">
                      <div className="flex-1 pr-4">
                        <span className="font-bold mr-2 text-slate-800">{currentPaper.blueprint.part_c?.question?.option_a?.label}</span>
                        <span className="text-slate-800">{currentPaper.blueprint.part_c?.question?.option_a?.text}</span>
                      </div>
                      <div className="flex items-center gap-3 shrink-0">
                        <span className="font-mono text-cyan-800 font-semibold">{currentPaper.blueprint.part_c?.question?.option_a?.co}</span>
                        <span className="font-mono text-indigo-800 uppercase font-semibold">{currentPaper.blueprint.part_c?.question?.option_a?.bloom}</span>
                        <span className="font-bold text-slate-900">({currentPaper.blueprint.part_c?.question?.option_a?.marks})</span>
                      </div>
                    </div>

                    <div className="text-center font-bold text-slate-500 text-xs py-0.5 tracking-wider">[ OR ]</div>

                    {/* Option B */}
                    <div className="flex justify-between items-start">
                      <div className="flex-1 pr-4">
                        <span className="font-bold mr-2 text-slate-800">{currentPaper.blueprint.part_c?.question?.option_b?.label}</span>
                        <span className="text-slate-800">{currentPaper.blueprint.part_c?.question?.option_b?.text}</span>
                      </div>
                      <div className="flex items-center gap-3 shrink-0">
                        <span className="font-mono text-cyan-800 font-semibold">{currentPaper.blueprint.part_c?.question?.option_b?.co}</span>
                        <span className="font-mono text-indigo-800 uppercase font-semibold">{currentPaper.blueprint.part_c?.question?.option_b?.bloom}</span>
                        <span className="font-bold text-slate-900">({currentPaper.blueprint.part_c?.question?.option_b?.marks})</span>
                      </div>
                    </div>
                  </div>
                </div>

                {/* Audit & Compliance Footnote */}
                <div className="border-t-2 border-slate-300 pt-4 flex justify-between items-center text-xs text-slate-500">
                  <span>NBA Criterion 2 & 3 Compliance Verified • 100% CO Tagged</span>
                  <span>Generated via OBE Intelligent Examination Engine</span>
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      {/* ======================================================== */}
      {/* TAB 2: ANTI-CHEATING SEATING PLANNER                     */}
      {/* ======================================================== */}
      {activeTab === "seating" && (
        <div className="space-y-6">
          <div className="glass-panel p-6 rounded-2xl border border-slate-200 print:hidden">
            <h2 className="text-lg font-semibold text-[#1e2432] mb-2 flex items-center gap-2">
              <span>🪑</span> Bipartite Anti-Cheating Seating Arrangement Generator
            </h2>
            <p className="text-xs text-slate-500 mb-6">
              Interleaves students from multiple courses across examination halls. Alternating seats prevents adjacent students from writing the same exam, eliminating peer-to-peer malpractice.
            </p>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
              {/* Step 1: Session & Term */}
              <div className="space-y-4">
                <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-500">1. Exam Session</h3>
                <div className="space-y-2">
                  <label className="text-xs text-slate-700">Choose Session Slot</label>
                  <select
                    value={selectedSessionId}
                    onChange={(e) => setSelectedSessionId(Number(e.target.value))}
                    className="w-full bg-white border border-slate-300 rounded-lg px-3 py-2 text-sm text-slate-800 focus:border-indigo-400 outline-none"
                  >
                    <option value="">-- Select Session --</option>
                    {sessions.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.name} ({s.session_date} - {s.slot})
                      </option>
                    ))}
                  </select>
                </div>
                <div className="space-y-2">
                  <label className="text-xs text-slate-700">Academic Term</label>
                  <input
                    type="text"
                    value={seatingTerm}
                    onChange={(e) => setSeatingTerm(e.target.value)}
                    className="w-full bg-white border border-slate-300 rounded-lg px-3 py-2 text-sm text-slate-800 focus:border-indigo-400 outline-none"
                    placeholder="e.g. 2026-Odd"
                  />
                </div>
              </div>

              {/* Step 2: Select Courses to Interleave */}
              <div className="space-y-4">
                <div className="flex items-center justify-between">
                  <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-500">2. Courses to Interleave</h3>
                  <span className="text-xs text-[#423A8E] font-medium">{selectedCourseIds.length} Selected (Min 2)</span>
                </div>
                <div className="max-h-48 overflow-y-auto space-y-1.5 p-2 bg-white border border-slate-200 rounded-xl">
                  {courses.map((c) => {
                    const isSelected = selectedCourseIds.includes(c.id);
                    return (
                      <div
                        key={c.id}
                        onClick={() => toggleCourseSelection(c.id)}
                        className={`p-2 rounded-lg cursor-pointer text-xs flex items-center justify-between border transition-all ${
                          isSelected
                            ? "bg-[#423A8E]/10 border-[#423A8E]/30 text-[#423A8E]"
                            : "bg-slate-50 border-slate-200 text-slate-500 hover:border-slate-300"
                        }`}
                      >
                        <span className="font-semibold">{c.code} - {c.title}</span>
                        <span>{isSelected ? "✓" : "+"}</span>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Step 3: Select Available Halls */}
              <div className="space-y-4">
                <div className="flex items-center justify-between">
                  <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-500">3. Examination Halls</h3>
                  <span className="text-xs text-[#423A8E] font-medium">{selectedHallIds.length} Selected</span>
                </div>
                <div className="max-h-48 overflow-y-auto space-y-1.5 p-2 bg-white border border-slate-200 rounded-xl">
                  {halls.map((h) => {
                    const isSelected = selectedHallIds.includes(h.id);
                    return (
                      <div
                        key={h.id}
                        onClick={() => toggleHallSelection(h.id)}
                        className={`p-2 rounded-lg cursor-pointer text-xs flex items-center justify-between border transition-all ${
                          isSelected
                            ? "bg-[#423A8E]/10 border-[#423A8E]/30 text-[#423A8E]"
                            : "bg-slate-50 border-slate-200 text-slate-500 hover:border-slate-300"
                        }`}
                      >
                        <div>
                          <span className="font-semibold">{h.hall_code}</span> ({h.name})
                        </div>
                        <span className="text-slate-500 font-mono">{h.total_capacity} seats</span>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>

            {canManageExams && (
              <div className="mt-6 flex justify-end">
                <button
                  onClick={handleGenerateSeating}
                  disabled={isGeneratingSeating || !selectedSessionId || selectedCourseIds.length < 2 || selectedHallIds.length === 0}
                  className="px-6 py-2.5 rounded-xl font-medium text-sm bg-gradient-to-r from-indigo-500 to-purple-600 hover:from-indigo-400 hover:to-purple-500 text-white shadow-lg shadow-indigo-950/50 disabled:opacity-50 flex items-center gap-2 cursor-pointer transition-all"
                >
                  {isGeneratingSeating ? (
                    <>
                      <span className="animate-spin text-lg">⏳</span> Executing Bipartite Allocator...
                    </>
                  ) : (
                    <>
                      <span>⚡</span> Generate Anti-Cheating Seating
                    </>
                  )}
                </button>
              </div>
            )}
          </div>

          {selectedSessionId && halls.length > 0 && !seatingResult && (
            <div className="glass-panel p-5 rounded-2xl border border-slate-200 space-y-3 print:hidden">
              <h3 className="text-sm font-bold text-[#1e2432] flex items-center gap-2">
                <span>🚪</span> Saved Hall Door Seating Charts (Session #{selectedSessionId})
              </h3>
              <div className="flex flex-wrap gap-2">
                {halls.map((h) => (
                  <button
                    key={h.id}
                    type="button"
                    onClick={() => handleViewDoorChart(h.id)}
                    className={`px-3.5 py-2 rounded-xl text-xs font-semibold border transition cursor-pointer ${
                      viewingDoorHallId === h.id
                        ? "bg-[#423A8E] text-white border-[#423A8E]"
                        : "bg-white text-slate-700 border-slate-300 hover:border-[#423A8E]"
                    }`}
                  >
                    🏛️ {h.hall_code} — {h.name}
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Allocation Results Summary & Hall Viewers */}
          {seatingResult && (
            <div className="space-y-6">
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4 print:hidden">
                <div className="glass-panel p-5 rounded-2xl border border-slate-200 ">
                  <div className="text-xs text-slate-500 font-medium">Total Students Seated</div>
                  <div className="text-2xl font-bold text-[#1e2432] mt-1">{seatingResult.total_allocated}</div>
                  <div className="text-xs text-[#198754] mt-1">✓ Bipartite Zero-Malpractice Assured</div>
                </div>
                <div className="glass-panel p-5 rounded-2xl border border-slate-200 ">
                  <div className="text-xs text-slate-500 font-medium">Halls Utilized</div>
                  <div className="text-2xl font-bold text-[#423A8E] mt-1">{seatingResult.halls_count}</div>
                  <div className="text-xs text-slate-500 mt-1">Across assigned building blocks</div>
                </div>
                <div className="glass-panel p-5 rounded-2xl border border-slate-200 ">
                  <div className="text-xs text-slate-500 font-medium">Interleaved Courses</div>
                  <div className="text-sm font-bold text-[#423A8E] mt-2 flex flex-wrap gap-1">
                    {seatingResult.courses_involved?.map((cCode: string) => (
                      <span key={cCode} className="px-2 py-0.5 rounded bg-[#423A8E]/10 border border-[#423A8E]/30">
                        {cCode}
                      </span>
                    ))}
                  </div>
                </div>
              </div>

              {/* Hall Selector for Door Chart & Seating Grid */}
              <div className="glass-panel p-6 rounded-2xl border border-slate-200 space-y-4 print:hidden">
                <h3 className="text-base font-semibold text-[#1e2432] flex items-center gap-2">
                  <span>🚪</span> Hall-wise Door Seating Charts & Invigilator Sheets
                </h3>
                <div className="flex flex-wrap gap-2">
                  {seatingResult.halls?.map((h: any) => (
                    <button
                      key={h.hall_id}
                      onClick={() => handleViewDoorChart(h.hall_id)}
                      className={`px-4 py-2 rounded-xl text-xs font-semibold border transition-all cursor-pointer flex items-center gap-2 ${
                        viewingDoorHallId === h.hall_id
                          ? "bg-[#423A8E] text-white border-[#423A8E] shadow-lg shadow-indigo-900/40"
                          : "bg-white text-slate-700 border-slate-300 hover:border-slate-500"
                      }`}
                    >
                      <span>🏛️</span> {h.hall_code} ({h.seated_students} Seated)
                    </button>
                  ))}
                </div>
              </div>
            </div>
          )}

          {/* Printable Door Chart Canvas */}
          {doorChartData && (
            <div className="space-y-4">
              <div className="flex items-center justify-between print:hidden">
                <div className="text-sm font-semibold text-[#1e2432]">
                  Door Chart & Invigilator Sheet: {doorChartData.hall_code}
                </div>
                <button
                  onClick={printDocument}
                  className="px-4 py-2 rounded-lg bg-[#423A8E] hover:bg-[#352e75] text-white text-xs font-medium shadow-md flex items-center gap-2 cursor-pointer"
                >
                  <span>🖨️</span> Print Door Chart & Attendance Sheet
                </button>
              </div>

              <div className="bg-white text-slate-900 p-8 rounded-2xl shadow-2xl border border-slate-300 print:p-0 print:border-none print:shadow-none print:rounded-none">
                {/* Door Chart Header */}
                <div className="text-center border-b-2 border-slate-900 pb-4 mb-6">
                  <h1 className="text-lg font-bold uppercase tracking-wide text-slate-900">
                    EXAMINATION SEATING ARRANGEMENT & ATTENDANCE SHEET
                  </h1>
                  <p className="text-xs font-semibold text-slate-700 mt-1">
                    HALL CODE: <span className="font-bold underline text-indigo-900">{doorChartData.hall_code}</span> ({doorChartData.hall_name}) • SESSION: {doorChartData.session_name}
                  </p>
                  <p className="text-xs text-slate-600 mt-0.5">
                    Date: {doorChartData.session_date} | Slot: {doorChartData.slot} | Total Candidates: {doorChartData.total_seated}
                  </p>
                </div>

                {/* Seating Table with Signatures */}
                <table className="w-full text-xs border border-slate-300">
                  <thead className="bg-slate-100 border-b border-slate-300">
                    <tr className="text-slate-800 font-semibold">
                      <th className="py-2 px-3 text-center border-r border-slate-300 w-16">Bench #</th>
                      <th className="py-2 px-3 text-center border-r border-slate-300 w-16">Seat</th>
                      <th className="py-2 px-3 text-left border-r border-slate-300 w-28">Roll Number</th>
                      <th className="py-2 px-3 text-left border-r border-slate-300">Student Name</th>
                      <th className="py-2 px-3 text-left border-r border-slate-300 w-28">Course Code</th>
                      <th className="py-2 px-3 text-center w-36">Candidate Signature</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200">
                    {doorChartData.seats.map((st, idx) => (
                      <tr key={idx} className={st.position === "Left" ? "bg-white" : "bg-slate-50/70"}>
                        <td className="py-2 px-3 text-center font-bold border-r border-slate-300">{st.bench_no}</td>
                        <td className="py-2 px-3 text-center font-semibold text-indigo-700 border-r border-slate-300">
                          {st.position}
                        </td>
                        <td className="py-2 px-3 font-mono font-bold text-slate-900 border-r border-slate-300">
                          {st.roll_no}
                        </td>
                        <td className="py-2 px-3 font-medium text-slate-800 border-r border-slate-300">{st.student_name}</td>
                        <td className="py-2 px-3 font-mono font-semibold text-slate-900 border-r border-slate-300">
                          {st.course_code}
                        </td>
                        <td className="py-2 px-3 text-center text-slate-700 border-slate-300">
                          ________________
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>

                {/* Invigilator Verification Footer */}
                <div className="mt-12 pt-6 border-t-2 border-slate-200 grid grid-cols-3 text-xs text-slate-700 font-medium">
                  <div>
                    <p>Total Present: _______</p>
                    <p className="mt-1">Total Absent: _______</p>
                  </div>
                  <div className="text-center">
                    <p>Invigilator Name & Designation</p>
                    <p className="mt-6">Signature: ___________________</p>
                  </div>
                  <div className="text-right">
                    <p>Chief Superintendent / Exam Cell</p>
                    <p className="mt-6">Verified & Sealed: ___________</p>
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      {/* ======================================================== */}
      {/* TAB 3: EXAM HALLS REGISTRY                              */}
      {/* ======================================================== */}
      {activeTab === "halls" && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {/* New Hall Form */}
          {canManageExams && (
          <div className="glass-panel p-6 rounded-2xl border border-slate-200 space-y-4">
            <h2 className="text-base font-semibold text-[#1e2432] flex items-center gap-2">
              <span>➕</span> Register Examination Hall
            </h2>
            <p className="text-xs text-slate-500">
              Configure room bench matrices. Standard exam capacity uses 2 students per bench with anti-cheating separation.
            </p>

            <form onSubmit={handleCreateHall} className="space-y-4">
              <div className="space-y-1">
                <label className="text-xs font-medium text-slate-700">Hall Code</label>
                <input
                  type="text"
                  value={newHallCode}
                  onChange={(e) => setNewHallCode(e.target.value)}
                  placeholder="e.g. LH-201"
                  required
                  className="w-full bg-white border border-slate-300 rounded-lg px-3 py-2 text-sm text-slate-800 focus:border-purple-400 outline-none"
                />
              </div>

              <div className="space-y-1">
                <label className="text-xs font-medium text-slate-700">Hall Name / Block</label>
                <input
                  type="text"
                  value={newHallName}
                  onChange={(e) => setNewHallName(e.target.value)}
                  placeholder="e.g. Mechanical Block - Room 201"
                  required
                  className="w-full bg-white border border-slate-300 rounded-lg px-3 py-2 text-sm text-slate-800 focus:border-purple-400 outline-none"
                />
              </div>

              <div className="grid grid-cols-3 gap-3">
                <div className="space-y-1">
                  <label className="text-xs font-medium text-slate-700">Rows</label>
                  <input
                    type="number"
                    min="1"
                    max="20"
                    value={newHallRows}
                    onChange={(e) => setNewHallRows(Number(e.target.value))}
                    className="w-full bg-white border border-slate-300 rounded-lg px-3 py-2 text-sm text-slate-800 focus:border-purple-400 outline-none"
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-xs font-medium text-slate-700">Cols</label>
                  <input
                    type="number"
                    min="1"
                    max="20"
                    value={newHallCols}
                    onChange={(e) => setNewHallCols(Number(e.target.value))}
                    className="w-full bg-white border border-slate-300 rounded-lg px-3 py-2 text-sm text-slate-800 focus:border-purple-400 outline-none"
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-xs font-medium text-slate-700">Per Bench</label>
                  <input
                    type="number"
                    min="1"
                    max="3"
                    value={newHallSeatsPerBench}
                    onChange={(e) => setNewHallSeatsPerBench(Number(e.target.value))}
                    className="w-full bg-white border border-slate-300 rounded-lg px-3 py-2 text-sm text-slate-800 focus:border-purple-400 outline-none"
                  />
                </div>
              </div>

              <div className="p-3 bg-[#423A8E]/10 border border-[#423A8E]/30 rounded-lg text-xs text-[#423A8E]">
                Calculated Total Capacity: <span className="font-bold">{newHallRows * newHallCols * newHallSeatsPerBench}</span> seats ({newHallRows * newHallCols} benches)
              </div>

              <button
                type="submit"
                disabled={isCreatingHall}
                className="w-full py-2.5 rounded-xl font-medium text-sm bg-gradient-to-r from-purple-600 to-indigo-600 hover:from-purple-500 hover:to-indigo-500 text-white shadow-lg shadow-purple-950/50 disabled:opacity-50 cursor-pointer transition-all"
              >
                {isCreatingHall ? "Registering..." : "Register Exam Hall"}
              </button>
            </form>
          </div>
          )}

          {/* Registered Halls Grid */}
          <div className={canManageExams ? "lg:col-span-2 space-y-4" : "lg:col-span-3 space-y-4"}>
            <h2 className="text-base font-semibold text-[#1e2432]">Registered Exam Halls ({halls.length})</h2>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {halls.map((h) => (
                <div
                  key={h.id}
                  className="glass-panel p-5 rounded-2xl border border-slate-200 space-y-3"
                >
                  <div className="flex items-start justify-between">
                    <div>
                      <span className="font-mono font-bold text-lg text-[#423A8E]">{h.hall_code}</span>
                      <p className="text-xs text-slate-500 mt-0.5">{h.name}</p>
                    </div>
                    <span className="px-2.5 py-1 rounded-full text-xs font-bold bg-[#423A8E]/10 text-[#423A8E] border border-[#423A8E]/30">
                      {h.total_capacity} Seats
                    </span>
                  </div>

                  <div className="grid grid-cols-3 gap-2 pt-2 border-t border-slate-200 text-xs">
                    <div>
                      <span className="text-slate-500 block">Matrix</span>
                      <span className="font-mono text-slate-700">{h.rows} × {h.cols}</span>
                    </div>
                    <div>
                      <span className="text-slate-500 block">Benches</span>
                      <span className="font-mono text-slate-700">{h.total_benches}</span>
                    </div>
                    <div>
                      <span className="text-slate-500 block">Seat/Bench</span>
                      <span className="font-mono text-slate-700">{h.seats_per_bench}</span>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* ======================================================== */}
      {/* TAB 4: EXAM TIMETABLE SESSIONS                           */}
      {/* ======================================================== */}
      {activeTab === "sessions" && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {/* New Session Form */}
          {canManageExams && (
          <div className="glass-panel p-6 rounded-2xl border border-slate-200 space-y-4">
            <h2 className="text-base font-semibold text-[#1e2432] flex items-center gap-2">
              <span>➕</span> Add Timetable Session Slot
            </h2>
            <p className="text-xs text-slate-500">
              Create morning (FN) or afternoon (AN) examination slots for student seating allocations.
            </p>

            <form onSubmit={handleCreateSession} className="space-y-4">
              <div className="space-y-1">
                <label className="text-xs font-medium text-slate-700">Session Name</label>
                <input
                  type="text"
                  value={newSessionName}
                  onChange={(e) => setNewSessionName(e.target.value)}
                  placeholder="e.g. End Semester Exam Day 1"
                  required
                  className="w-full bg-white border border-slate-300 rounded-lg px-3 py-2 text-sm text-slate-800 focus:border-emerald-400 outline-none"
                />
              </div>

              <div className="space-y-1">
                <label className="text-xs font-medium text-slate-700">Session Date</label>
                <input
                  type="date"
                  value={newSessionDate}
                  onChange={(e) => setNewSessionDate(e.target.value)}
                  required
                  className="w-full bg-white border border-slate-300 rounded-lg px-3 py-2 text-sm text-slate-800 focus:border-emerald-400 outline-none"
                />
              </div>

              <div className="space-y-1">
                <label className="text-xs font-medium text-slate-700">Slot</label>
                <select
                  value={newSessionSlot}
                  onChange={(e) => setNewSessionSlot(e.target.value)}
                  className="w-full bg-white border border-slate-300 rounded-lg px-3 py-2 text-sm text-slate-800 focus:border-emerald-400 outline-none"
                >
                  <option value="FN">FN (Forenoon / Morning: 09:30 AM – 12:30 PM)</option>
                  <option value="AN">AN (Afternoon / Evening: 01:30 PM – 04:30 PM)</option>
                </select>
              </div>

              <button
                type="submit"
                disabled={isCreatingSession}
                className="w-full py-2.5 rounded-xl font-medium text-sm bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-500 hover:to-teal-500 text-white shadow-lg shadow-emerald-950/50 disabled:opacity-50 cursor-pointer transition-all"
              >
                {isCreatingSession ? "Saving..." : "Add Session Slot"}
              </button>
            </form>
          </div>
          )}

          {/* Timetable Sessions List */}
          <div className={canManageExams ? "lg:col-span-2 space-y-4" : "lg:col-span-3 space-y-4"}>
            <h2 className="text-base font-semibold text-[#1e2432]">Scheduled Exam Sessions ({sessions.length})</h2>
            <div className="space-y-3">
              {sessions.map((s) => (
                <div
                  key={s.id}
                  className="glass-panel p-4 rounded-xl border border-slate-200 flex items-center justify-between"
                >
                  <div>
                    <h3 className="font-semibold text-slate-800 text-sm">{s.name}</h3>
                    <p className="text-xs text-slate-500 mt-0.5">
                      Date: <span className="text-slate-700 font-mono">{s.session_date}</span> • AY: {s.academic_year}
                    </p>
                  </div>
                  <span
                    className={`px-3 py-1 rounded-full text-xs font-bold border ${
                      s.slot === "FN"
                        ? "bg-[#FFC107]/15 text-amber-700 border-amber-500/40"
                        : "bg-[#0D6EFD]/10 text-[#0D6EFD] border-[#0D6EFD]/35"
                    }`}
                  >
                    Slot: {s.slot}
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
