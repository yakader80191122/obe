"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { api } from "@/lib/api";
import {
  buildTermCode,
  formatSemesterLabel,
  formatStudyYearLabel,
  formatTermLabel,
  type TermCycle,
} from "@/lib/academicTerms";

type CourseOption = {
  id: number;
  code: string;
  title: string;
  semester: number;
  year_of_study?: number;
  credits?: number;
  regulation_code?: string | null;
  regulation_year?: number | null;
  program_id?: number | null;
  program_name?: string | null;
  program_level?: string | null;
  program_degree?: string | null;
  program_duration_years?: number;
  department_name?: string | null;
};

type StudentRosterItem = {
  student_id: number;
  roll_no: string;
  name: string;
  email?: string;
  total_sessions: number;
  present_count: number;
  absent_count: number;
  on_duty_count: number;
  late_count: number;
  attendance_pct: number;
  status: "ELIGIBLE" | "CONDONATION_RISK" | "DETAINED";
};

type AlertItem = {
  student_id: number;
  roll_no: string;
  student_name: string;
  course_id: number;
  course_code: string;
  course_title: string;
  total_sessions: number;
  attended_sessions: number;
  attendance_pct: number;
  threshold_pct: number;
  deficit_pct: number;
  status: "CONDONATION_RISK" | "DETAINED";
};

export default function AttendancePage() {
  const [user, setUser] = useState<any>(null);
  const [activeTab, setActiveTab] = useState<"entry" | "roster" | "alerts" | "policy">("entry");

  // Courses & Reference Data
  const [courses, setCourses] = useState<CourseOption[]>([]);
  const [programFilter, setProgramFilter] = useState<number | "">("");
  const [yearFilter, setYearFilter] = useState<number | "">("");
  const [semesterFilter, setSemesterFilter] = useState<number | "">("");
  const [selectedCourseId, setSelectedCourseId] = useState<number | "">("");

  // Daily Entry State
  const [sessionDate, setSessionDate] = useState<string>(new Date().toISOString().split("T")[0]);
  const [slot, setSlot] = useState("Hour 1 (09:00 - 10:00)");
  const [academicYearStart, setAcademicYearStart] = useState("2026");
  const [termCycle, setTermCycle] = useState<TermCycle>("Odd");
  const [allTermsMode, setAllTermsMode] = useState(false);
  const term = useMemo(() => buildTermCode(academicYearStart, termCycle), [academicYearStart, termCycle]);
  const [topic, setTopic] = useState("");
  const [studentStatuses, setStudentStatuses] = useState<Record<number, { status: string; remarks?: string }>>({});
  const [courseStudents, setCourseStudents] = useState<any[]>([]);
  const [savingSession, setSavingSession] = useState(false);
  const [entryToast, setEntryToast] = useState("");

  // Roster View State
  const [rosterData, setRosterData] = useState<any>(null);
  const [loadingRoster, setLoadingRoster] = useState(false);

  // Alerts View State
  const [alerts, setAlerts] = useState<AlertItem[]>([]);
  const [loadingAlerts, setLoadingAlerts] = useState(false);
  const [selectedAlertForNotice, setSelectedAlertForNotice] = useState<AlertItem | null>(null);

  // Biometric / RFID CSV Import State
  const [isBioModalOpen, setIsBioModalOpen] = useState(false);
  const [bioCsvText, setBioCsvText] = useState("roll_no,status\n26CS01,PRESENT\n26CS02,ABSENT");
  const [importingBio, setImportingBio] = useState(false);
  const [bioResultToast, setBioResultToast] = useState("");

  // Policy Config State
  const [thresholdPct, setThresholdPct] = useState(75.0);
  const [condonationMinPct, setCondonationMinPct] = useState(65.0);
  const [savingPolicy, setSavingPolicy] = useState(false);
  const [policyToast, setPolicyToast] = useState("");

  useEffect(() => {
    api.me().then((me) => setUser(me)).catch(() => {});

    api.listExcelCourseOptions()
      .then((res) => {
        const list: CourseOption[] = res || [];
        setCourses(list);
        if (list.length > 0) {
          setSelectedCourseId(list[0].id);
          if (list[0].semester) {
            setTermCycle(list[0].semester % 2 === 1 ? "Odd" : "Even");
          }
        }
      })
      .catch((e) => console.error("Failed to load courses", e));

    api.getAttendanceConfig()
      .then((cfg) => {
        if (cfg) {
          setThresholdPct(cfg.threshold_pct);
          setCondonationMinPct(cfg.condonation_min_pct);
        }
      })
      .catch(() => {});
  }, []);

  // Build program list & duration-aware Years / Semesters (supports 1/2/3/4/5/6-year degrees cleanly)
  const availablePrograms = useMemo(() => {
    const map = new Map<
      number,
      { id: number; label: string; durationYears: number }
    >();
    courses.forEach((c) => {
      if (c.program_id) {
        const dur = c.program_duration_years || Math.max(c.year_of_study || 1, c.program_level === "PG" ? 2 : 4);
        const existing = map.get(c.program_id);
        const namePart = c.program_degree ? `${c.program_degree} ${c.program_name || ""}` : c.program_name || `Program #${c.program_id}`;
        map.set(c.program_id, {
          id: c.program_id,
          label: `${namePart} (${dur}-Yr)`,
          durationYears: Math.max(existing?.durationYears || 1, dur),
        });
      }
    });
    return Array.from(map.values());
  }, [courses]);

  const selectedProgramDuration = useMemo(() => {
    if (programFilter !== "") {
      const found = availablePrograms.find((p) => p.id === Number(programFilter));
      if (found) return found.durationYears;
    }
    if (availablePrograms.length > 0) {
      return Math.max(...availablePrograms.map((p) => p.durationYears));
    }
    if (courses.length > 0) {
      return Math.max(...courses.map((c) => c.year_of_study || Math.ceil((c.semester || 1) / 2)));
    }
    return 4;
  }, [programFilter, availablePrograms, courses]);

  const availableYears = useMemo(() => {
    const yrs: number[] = [];
    for (let y = 1; y <= selectedProgramDuration; y++) {
      yrs.push(y);
    }
    return yrs;
  }, [selectedProgramDuration]);

  const availableSemesters = useMemo(() => {
    if (yearFilter !== "") {
      const y = Number(yearFilter);
      return [y * 2 - 1, y * 2];
    }
    const maxSem = selectedProgramDuration * 2;
    const sems: number[] = [];
    for (let s = 1; s <= maxSem; s++) {
      sems.push(s);
    }
    return sems;
  }, [yearFilter, selectedProgramDuration]);

  const filteredCourses = useMemo(
    () =>
      courses.filter((c) => {
        if (programFilter !== "" && c.program_id !== Number(programFilter)) return false;
        const y = c.year_of_study || Math.ceil((c.semester || 1) / 2);
        if (yearFilter !== "" && y !== Number(yearFilter)) return false;
        if (semesterFilter !== "" && c.semester !== Number(semesterFilter)) return false;
        return true;
      }),
    [courses, programFilter, yearFilter, semesterFilter]
  );

  const selectedCourseObj = useMemo(
    () => courses.find((c) => c.id === Number(selectedCourseId)) || null,
    [courses, selectedCourseId]
  );

  useEffect(() => {
    if (filteredCourses.length > 0 && !filteredCourses.some((c) => c.id === Number(selectedCourseId))) {
      const next = filteredCourses[0];
      setSelectedCourseId(next.id);
      if (termCycle !== "Full" && next.semester) {
        setTermCycle(next.semester % 2 === 1 ? "Odd" : "Even");
      }
    }
  }, [filteredCourses, selectedCourseId, termCycle]);

  const entrySummaryCounts = useMemo(() => {
    let present = 0;
    let absent = 0;
    let onDuty = 0;
    let late = 0;
    courseStudents.forEach((st) => {
      const stVal = studentStatuses[st.student_id]?.status || "PRESENT";
      if (stVal === "PRESENT") present++;
      else if (stVal === "ABSENT") absent++;
      else if (stVal === "ON_DUTY") onDuty++;
      else if (stVal === "LATE") late++;
    });
    return { present, absent, onDuty, late };
  }, [courseStudents, studentStatuses]);

  const activeQueryTerm = activeTab === "roster" && allTermsMode ? undefined : term;

  // When selectedCourseId changes, load enrolled students for the entry grid
  useEffect(() => {
    if (!selectedCourseId) return;
    setLoadingRoster(true);
    api.getCourseAttendanceRoster(Number(selectedCourseId), activeQueryTerm)
      .then((data) => {
        setRosterData(data);
        const stList = data.students || [];
        setCourseStudents(stList);
        // Default all to PRESENT
        const initialMap: Record<number, { status: string; remarks?: string }> = {};
        stList.forEach((s: any) => {
          initialMap[s.student_id] = { status: "PRESENT", remarks: "" };
        });
        setStudentStatuses(initialMap);
      })
      .catch((e) => console.error("Failed to load roster", e))
      .finally(() => setLoadingRoster(false));
  }, [selectedCourseId, activeQueryTerm]);

  // When Alerts tab is active, load alerts
  useEffect(() => {
    if (activeTab === "alerts") {
      setLoadingAlerts(true);
      api.getAttendanceAlerts(undefined, allTermsMode ? undefined : term)
        .then((res) => setAlerts(res || []))
        .catch((e) => console.error("Failed to load alerts", e))
        .finally(() => setLoadingAlerts(false));
    }
  }, [activeTab, term, allTermsMode]);

  function handleMarkAll(status: string) {
    const updated = { ...studentStatuses };
    courseStudents.forEach((s) => {
      updated[s.student_id] = { status, remarks: updated[s.student_id]?.remarks || "" };
    });
    setStudentStatuses(updated);
  }

  function handleSingleStatus(studentId: number, status: string) {
    setStudentStatuses((prev) => ({
      ...prev,
      [studentId]: { ...prev[studentId], status },
    }));
  }

  async function handleSaveSession() {
    if (!selectedCourseId) return;
    setSavingSession(true);
    setEntryToast("");

    const records = courseStudents.map((s) => ({
      student_id: s.student_id,
      status: studentStatuses[s.student_id]?.status || "PRESENT",
      remarks: studentStatuses[s.student_id]?.remarks || null,
    }));

    try {
      await api.recordAttendanceSession({
        course_id: Number(selectedCourseId),
        date: sessionDate,
        slot,
        term,
        topic: topic || null,
        records,
      });
      setEntryToast("✓ Attendance session recorded successfully!");
      // Refresh roster data
      const refreshed = await api.getCourseAttendanceRoster(Number(selectedCourseId), term);
      setRosterData(refreshed);
      setCourseStudents(refreshed.students || []);
    } catch (err: any) {
      setEntryToast(`⚠️ Error: ${err.message || "Failed to record session"}`);
    } finally {
      setSavingSession(false);
    }
  }

  async function handleSavePolicy() {
    setSavingPolicy(true);
    setPolicyToast("");
    try {
      await api.updateAttendanceConfig(Number(thresholdPct), Number(condonationMinPct));
      setPolicyToast("✓ College Attendance Threshold updated successfully!");
    } catch (err: any) {
      setPolicyToast(`⚠️ Error: ${err.message}`);
    } finally {
      setSavingPolicy(false);
    }
  }

  async function handleBiometricImport(e: React.FormEvent) {
    e.preventDefault();
    if (!selectedCourseId || !bioCsvText.trim()) return;
    setImportingBio(true);
    setBioResultToast("");
    try {
      const res = await api.importBiometricAttendanceCsv({
        course_id: Number(selectedCourseId),
        date: sessionDate,
        slot,
        term,
        topic: topic || "Biometric / RFID CSV Import",
        csv_text: bioCsvText,
      });
      const unmatched = res.unmatched_roll_nos?.length ? ` (Unmatched: ${res.unmatched_roll_nos.join(", ")})` : "";
      setBioResultToast(`✓ Imported ${res.imported_count} student attendance records${unmatched}`);
      const refreshed = await api.getCourseAttendanceRoster(Number(selectedCourseId), term);
      setRosterData(refreshed);
      setCourseStudents(refreshed.students || []);
    } catch (err: any) {
      setBioResultToast(`⚠️ Error: ${err.message || "Biometric import failed"}`);
    } finally {
      setImportingBio(false);
    }
  }

  return (
    <div className="space-y-8 max-w-7xl mx-auto p-4 md:p-8 text-slate-800 min-h-screen">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-slate-200 pb-6">
        <div>
          <div className="flex items-center gap-2 text-xs font-semibold text-[#423A8E] mb-2">
            <span>CAMPUS ERP &amp; INSTITUTIONAL SUITE</span>
            <span>•</span>
            <span>PHASE 2: ATTENDANCE &amp; STATUTORY ALERTS</span>
          </div>
          <h1 className="text-3xl font-extrabold tracking-tight text-[#1e2432] flex items-center gap-3">
            <span>⏱️</span> Attendance &amp; Eligibility Management
          </h1>
          <p className="text-xs text-slate-500 mt-1 max-w-2xl">
            Lecture-wise daily attendance marking, automated statutory threshold tracking ({thresholdPct}% mandatory),
            and exam detention / condonation alerts with printable warning notices.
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
                Threshold: {thresholdPct}% • Condonation: {condonationMinPct}%
              </p>
            </div>
          </div>
        )}
      </div>

      {/* Tabs */}
      <div className="flex items-center bg-slate-50 border border-slate-200 p-1.5 rounded-2xl max-w-2xl">
        <button
          onClick={() => setActiveTab("entry")}
          className={`flex-1 py-2 rounded-xl text-xs font-bold transition flex items-center justify-center gap-1.5 ${
            activeTab === "entry" ? "bg-[#423A8E] text-white shadow-lg shadow-purple-600/30" : "text-slate-500 hover:text-[#1e2432]"
          }`}
        >
          <span>✍️</span> Daily Session Entry
        </button>
        <button
          onClick={() => setActiveTab("roster")}
          className={`flex-1 py-2 rounded-xl text-xs font-bold transition flex items-center justify-center gap-1.5 ${
            activeTab === "roster" ? "bg-[#423A8E] text-white shadow-lg shadow-purple-600/30" : "text-slate-500 hover:text-[#1e2432]"
          }`}
        >
          <span>📊</span> Cumulative Roster
        </button>
        <button
          onClick={() => setActiveTab("alerts")}
          className={`flex-1 py-2 rounded-xl text-xs font-bold transition flex items-center justify-center gap-1.5 ${
            activeTab === "alerts" ? "bg-[#423A8E] text-white shadow-lg shadow-purple-600/30" : "text-slate-500 hover:text-[#1e2432]"
          }`}
        >
          <span>🚨</span> Alerts &amp; Defaulters
        </button>
        <button
          onClick={() => setActiveTab("policy")}
          className={`flex-1 py-2 rounded-xl text-xs font-bold transition flex items-center justify-center gap-1.5 ${
            activeTab === "policy" ? "bg-[#423A8E] text-white shadow-lg shadow-purple-600/30" : "text-slate-500 hover:text-[#1e2432]"
          }`}
        >
          <span>⚙️</span> Policy
        </button>
      </div>

      {/* SHARED COURSE / PROGRAM DURATION / YEAR / SEMESTER / TERM SELECTOR BAR */}
      {(activeTab === "entry" || activeTab === "roster") && (
        <div className="space-y-3">
          <div className="glass-panel p-5 rounded-2xl border border-slate-200 shadow-lg space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-3">
              {/* Program / Course Duration */}
              <div>
                <label className="text-[10px] font-bold uppercase text-slate-500 tracking-wider block mb-1">
                  Degree / Program (Duration)
                </label>
                <select
                  value={programFilter}
                  onChange={(e) => {
                    setProgramFilter(e.target.value ? Number(e.target.value) : "");
                    setYearFilter("");
                    setSemesterFilter("");
                  }}
                  className="w-full bg-white border border-slate-200 rounded-xl px-3 py-2 text-xs font-bold text-[#1e2432] focus:outline-none focus:border-[#423A8E]"
                >
                  <option value="">All Programs (2 / 3 / 4 Yr)</option>
                  {availablePrograms.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.label}
                    </option>
                  ))}
                </select>
              </div>

              {/* Study Year (adapts dynamically to 2-Yr / 3-Yr / 4-Yr / 5-Yr duration!) */}
              <div>
                <label className="text-[10px] font-bold uppercase text-slate-500 tracking-wider block mb-1">
                  Student Year ({selectedProgramDuration}-Yr Course)
                </label>
                <select
                  value={yearFilter}
                  onChange={(e) => {
                    setYearFilter(e.target.value ? Number(e.target.value) : "");
                    setSemesterFilter("");
                  }}
                  className="w-full bg-white border border-slate-200 rounded-xl px-3 py-2 text-xs font-bold text-[#1e2432] focus:outline-none focus:border-[#423A8E]"
                >
                  <option value="">All Years (1–{selectedProgramDuration})</option>
                  {availableYears.map((y) => (
                    <option key={y} value={y}>
                      {formatStudyYearLabel(y, selectedProgramDuration)}
                    </option>
                  ))}
                </select>
              </div>

              {/* Semester */}
              <div>
                <label className="text-[10px] font-bold uppercase text-slate-500 tracking-wider block mb-1">
                  Semester
                </label>
                <select
                  value={semesterFilter}
                  onChange={(e) => {
                    const nextSem = e.target.value ? Number(e.target.value) : "";
                    setSemesterFilter(nextSem);
                    if (nextSem !== "" && termCycle !== "Full") {
                      setTermCycle(nextSem % 2 === 1 ? "Odd" : "Even");
                    }
                  }}
                  className="w-full bg-white border border-slate-200 rounded-xl px-3 py-2 text-xs font-bold text-[#1e2432] focus:outline-none focus:border-[#423A8E]"
                >
                  <option value="">All Semesters</option>
                  {availableSemesters.map((s) => (
                    <option key={s} value={s}>
                      {formatSemesterLabel(s)}
                    </option>
                  ))}
                </select>
              </div>

              {/* Academic Year */}
              <div>
                <label className="text-[10px] font-bold uppercase text-slate-500 tracking-wider block mb-1">
                  Academic Year *
                </label>
                <select
                  value={academicYearStart}
                  onChange={(e) => setAcademicYearStart(e.target.value)}
                  className="w-full bg-white border border-slate-200 rounded-xl px-3 py-2 text-xs font-bold text-[#423A8E] focus:outline-none focus:border-[#423A8E]"
                >
                  {["2024", "2025", "2026", "2027", "2028"].map((yr) => {
                    const shortNext = String((Number(yr) + 1) % 100).padStart(2, "0");
                    return (
                      <option key={yr} value={yr}>
                        {yr}–{shortNext} Batch Year
                      </option>
                    );
                  })}
                </select>
              </div>

              {/* Human-Readable Semester Cycle (explaining Odd / Even / Full Year!) */}
              <div className="lg:col-span-2">
                <label className="text-[10px] font-bold uppercase text-slate-500 tracking-wider block mb-1">
                  Academic Term / Half of Year *
                </label>
                <select
                  value={termCycle}
                  onChange={(e) => setTermCycle(e.target.value as TermCycle)}
                  className="w-full bg-white border border-slate-200 rounded-xl px-3 py-2 text-xs font-bold text-[#423A8E] focus:outline-none focus:border-[#423A8E]"
                >
                  <option value="Odd">Jul–Dec • Odd Semesters (Sem 1, 3, 5, 7)</option>
                  <option value="Even">Jan–Jun • Even Semesters (Sem 2, 4, 6, 8)</option>
                  <option value="Full">Full Academic Year ({academicYearStart}–{Number(academicYearStart) + 1} Annual)</option>
                </select>
              </div>
            </div>

            {/* Course Selector Row */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-3 items-end">
              <div className="lg:col-span-9">
                <label className="text-[10px] font-bold uppercase text-slate-500 tracking-wider block mb-1">
                  Select Subject / Course ({filteredCourses.length} available) *
                </label>
                {filteredCourses.length === 0 ? (
                  <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-900">
                    <span>No courses exist under this Program / Year / Semester filter yet.</span>
                    <button
                      type="button"
                      onClick={() => {
                        setProgramFilter("");
                        setYearFilter("");
                        setSemesterFilter("");
                      }}
                      className="px-2.5 py-1 rounded-lg bg-amber-600 text-white font-bold text-[11px]"
                    >
                      Show All Courses
                    </button>
                  </div>
                ) : (
                  <select
                    value={selectedCourseId}
                    onChange={(e) => {
                      const nextId = Number(e.target.value);
                      setSelectedCourseId(nextId);
                      const picked = courses.find((c) => c.id === nextId);
                      if (picked && termCycle !== "Full" && picked.semester) {
                        setTermCycle(picked.semester % 2 === 1 ? "Odd" : "Even");
                      }
                    }}
                    className="w-full bg-white border border-slate-200 rounded-xl px-3 py-2 text-xs font-bold text-[#1e2432] focus:outline-none focus:border-[#423A8E]"
                  >
                    {filteredCourses.map((c) => {
                      const y = c.year_of_study || Math.ceil((c.semester || 1) / 2);
                      const dur = c.program_duration_years;
                      const regInfo = c.regulation_code
                        ? `${c.regulation_code}${c.regulation_year ? ` (${c.regulation_year})` : ""}`
                        : "";
                      const progInfo = c.program_name ? ` • ${c.program_name}` : "";
                      return (
                        <option key={c.id} value={c.id}>
                          {c.code} - {c.title} | {formatStudyYearLabel(y, dur)} • Sem {c.semester}
                          {regInfo ? ` | ${regInfo}` : ""}
                          {progInfo}
                        </option>
                      );
                    })}
                  </select>
                )}
              </div>

              {activeTab === "roster" && (
                <div className="lg:col-span-3">
                  <label className="text-[10px] font-bold uppercase text-slate-500 tracking-wider block mb-1">
                    Roster Term Scope
                  </label>
                  <button
                    type="button"
                    onClick={() => setAllTermsMode((v) => !v)}
                    className={`w-full px-3 py-2 rounded-xl border text-xs font-bold transition ${
                      allTermsMode
                        ? "bg-[#423A8E] text-white border-[#423A8E]"
                        : "bg-slate-50 text-slate-700 border-slate-300 hover:bg-slate-100"
                    }`}
                  >
                    {allTermsMode ? "✓ Showing All Sessions" : "Current Session Only"}
                  </button>
                </div>
              )}
            </div>

            {selectedCourseObj && (
              <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-slate-200 text-[11px]">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="px-2.5 py-1 rounded-lg bg-[#423A8E]/10 border border-[#423A8E]/25 text-[#423A8E] font-bold">
                    {formatStudyYearLabel(
                      selectedCourseObj.year_of_study || Math.ceil((selectedCourseObj.semester || 1) / 2),
                      selectedCourseObj.program_duration_years
                    )}{" "}
                    • Semester {selectedCourseObj.semester}
                  </span>
                  <span className="px-2.5 py-1 rounded-lg bg-sky-50 border border-sky-200 text-sky-800 font-bold">
                    Session: {formatTermLabel(term)}
                  </span>
                  {selectedCourseObj.regulation_code && (
                    <span className="px-2.5 py-1 rounded-lg bg-slate-100 border border-slate-200 text-slate-700 font-semibold">
                      Reg: {selectedCourseObj.regulation_code}
                      {selectedCourseObj.regulation_year ? ` (${selectedCourseObj.regulation_year})` : ""}
                    </span>
                  )}
                  {(selectedCourseObj.department_name || selectedCourseObj.program_name) && (
                    <span className="text-slate-600 font-semibold">
                      {[
                        selectedCourseObj.department_name,
                        selectedCourseObj.program_name,
                        selectedCourseObj.program_duration_years
                          ? `${selectedCourseObj.program_duration_years}-Year Program`
                          : null,
                      ]
                        .filter(Boolean)
                        .join(" • ")}
                    </span>
                  )}
                </div>

                {activeTab === "entry" && courseStudents.length > 0 && (
                  <div className="flex flex-wrap items-center gap-2 font-bold">
                    <span className="px-2 py-0.5 rounded bg-emerald-50 border border-emerald-200 text-emerald-700">
                      Present: {entrySummaryCounts.present}
                    </span>
                    <span className="px-2 py-0.5 rounded bg-rose-50 border border-rose-200 text-rose-700">
                      Absent: {entrySummaryCounts.absent}
                    </span>
                    <span className="px-2 py-0.5 rounded bg-indigo-50 border border-indigo-200 text-indigo-700">
                      OD: {entrySummaryCounts.onDuty}
                    </span>
                    <span className="px-2 py-0.5 rounded bg-amber-50 border border-amber-200 text-amber-800">
                      Late: {entrySummaryCounts.late}
                    </span>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 1: DAILY SESSION ENTRY */}
      {activeTab === "entry" && (
        <div className="space-y-6">
          {/* Date, Slot & Topic Controls */}
          <div className="glass-panel p-5 rounded-2xl border border-slate-200 shadow-lg grid grid-cols-1 md:grid-cols-3 gap-4">
            <div>
              <label className="text-[10px] font-bold uppercase text-slate-500 tracking-wider block mb-1">
                Session Date *
              </label>
              <input
                type="date"
                value={sessionDate}
                onChange={(e) => setSessionDate(e.target.value)}
                className="w-full bg-white border border-slate-200 rounded-xl px-3 py-2 text-xs font-bold text-[#1e2432] focus:outline-none focus:border-[#423A8E]"
              />
            </div>

            <div>
              <label className="text-[10px] font-bold uppercase text-slate-500 tracking-wider block mb-1">
                Lecture Slot / Period *
              </label>
              <select
                value={slot}
                onChange={(e) => setSlot(e.target.value)}
                className="w-full bg-white border border-slate-200 rounded-xl px-3 py-2 text-xs font-bold text-[#1e2432] focus:outline-none focus:border-[#423A8E]"
              >
                <option value="Hour 1 (09:00 - 10:00)">Hour 1 (09:00 - 10:00)</option>
                <option value="Hour 2 (10:00 - 11:00)">Hour 2 (10:00 - 11:00)</option>
                <option value="Hour 3 (11:15 - 12:15)">Hour 3 (11:15 - 12:15)</option>
                <option value="Hour 4 (12:15 - 01:15)">Hour 4 (12:15 - 01:15)</option>
                <option value="Hour 5 (02:00 - 03:00)">Hour 5 (02:00 - 03:00)</option>
                <option value="Hour 6 (03:00 - 04:00)">Hour 6 (03:00 - 04:00)</option>
              </select>
            </div>

            <div>
              <label className="text-[10px] font-bold uppercase text-slate-500 tracking-wider block mb-1">
                Topic / Module Taught (Optional)
              </label>
              <input
                type="text"
                placeholder="e.g. Unit 2: Stack Array Implementation"
                value={topic}
                onChange={(e) => setTopic(e.target.value)}
                className="w-full bg-white border border-slate-200 rounded-xl px-3 py-2 text-xs font-bold text-[#1e2432] focus:outline-none focus:border-[#423A8E]"
              />
            </div>
          </div>

          {/* Quick Bulk Action Bar */}
          <div className="flex flex-col sm:flex-row items-center justify-between gap-3 bg-slate-50 p-3 rounded-2xl border border-slate-200">
            <div className="flex items-center gap-2">
              <span className="text-xs text-slate-500 font-semibold">Bulk Actions:</span>
              <button
                onClick={() => handleMarkAll("PRESENT")}
                className="px-3 py-1.5 rounded-lg text-xs font-bold bg-[#198754]/10 border border-[#198754]/30 text-[#198754] hover:bg-[#198754]/10 transition"
              >
                ✓ Mark All Present
              </button>
              <button
                onClick={() => handleMarkAll("ABSENT")}
                className="px-3 py-1.5 rounded-lg text-xs font-bold bg-[#DC3545]/10 border border-[#DC3545]/30 text-[#DC3545] hover:bg-[#DC3545]/10 transition"
              >
                ✕ Mark All Absent
              </button>
              <button
                type="button"
                onClick={() => {
                  setBioResultToast("");
                  setIsBioModalOpen(true);
                }}
                className="px-3 py-1.5 rounded-lg text-xs font-bold bg-[#00CCCD]/15 border border-[#009ea0]/35 text-[#008e90] hover:bg-[#00CCCD]/25 transition"
              >
                ⌚ Biometric CSV Sync
              </button>
            </div>

            <div className="flex items-center gap-3">
              {entryToast && (
                <span className={`text-xs font-bold ${entryToast.startsWith("✓") ? "text-[#198754]" : "text-amber-700"}`}>
                  {entryToast}
                </span>
              )}
              <button
                onClick={handleSaveSession}
                disabled={savingSession || courseStudents.length === 0}
                className="px-5 py-2.5 rounded-xl bg-[#423A8E] hover:bg-[#352e75] text-white font-extrabold text-xs shadow-lg shadow-purple-600/30 flex items-center gap-2 transition active:scale-95 disabled:opacity-50"
              >
                {savingSession ? "Saving..." : "💾 Save Attendance Session"}
              </button>
            </div>
          </div>

          {/* Students Entry Table */}
          <div className="glass-panel rounded-2xl border border-slate-200 overflow-hidden shadow-xl">
            <table className="w-full text-left text-xs text-slate-700">
              <thead className="bg-white text-slate-500 uppercase text-[10px] tracking-wider border-b border-slate-200">
                <tr>
                  <th className="px-4 py-3">Roll No / USN</th>
                  <th className="px-4 py-3">Student Name</th>
                  <th className="px-4 py-3">Attendance Status</th>
                  <th className="px-4 py-3">Optional Note / Reason</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {courseStudents.map((st) => {
                  const current = studentStatuses[st.student_id]?.status || "PRESENT";
                  return (
                    <tr key={st.student_id} className="hover:bg-slate-100 transition">
                      <td className="px-4 py-2.5 font-extrabold text-[#1e2432] font-mono">{st.roll_no}</td>
                      <td className="px-4 py-2.5 font-medium">{st.name}</td>
                      <td className="px-4 py-2.5">
                        <div className="flex items-center gap-1.5">
                          {(["PRESENT", "ABSENT", "ON_DUTY", "LATE"] as const).map((stat) => (
                            <button
                              key={stat}
                              type="button"
                              onClick={() => handleSingleStatus(st.student_id, stat)}
                              className={`px-3 py-1 rounded-lg text-[10px] font-extrabold transition ${
                                current === stat
                                  ? stat === "PRESENT"
                                    ? "bg-emerald-500 text-white shadow-md shadow-emerald-500/20"
                                    : stat === "ABSENT"
                                    ? "bg-rose-500 text-white shadow-md shadow-rose-500/20"
                                    : stat === "ON_DUTY"
                                    ? "bg-indigo-500 text-white shadow-md shadow-indigo-500/20"
                                    : "bg-amber-500 text-white shadow-md shadow-amber-500/20"
                                  : "bg-slate-100 text-slate-500 hover:text-[#1e2432]"
                              }`}
                            >
                              {stat === "ON_DUTY" ? "ON DUTY" : stat}
                            </button>
                          ))}
                        </div>
                      </td>
                      <td className="px-4 py-2.5">
                        <input
                          type="text"
                          placeholder="e.g. Sports meet / Sick leave"
                          value={studentStatuses[st.student_id]?.remarks || ""}
                          onChange={(e) =>
                            setStudentStatuses((prev) => ({
                              ...prev,
                              [st.student_id]: { ...prev[st.student_id], remarks: e.target.value },
                            }))
                          }
                          className="bg-white border border-slate-200 rounded-lg px-2.5 py-1 text-[11px] text-slate-800 focus:outline-none focus:border-[#423A8E] w-full max-w-xs"
                        />
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB 2: CUMULATIVE ROSTER */}
      {activeTab === "roster" && rosterData && (
        <div className="space-y-6">
          {/* Header Stats */}
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
            <div className="glass-panel p-4 rounded-2xl border border-slate-200 ">
              <p className="text-[10px] uppercase font-bold text-slate-500">Total Lectures Held</p>
              <p className="text-2xl font-black text-[#1e2432] mt-1">{rosterData.total_sessions_conducted}</p>
            </div>
            <div className="glass-panel p-4 rounded-2xl border border-slate-200 ">
              <p className="text-[10px] uppercase font-bold text-[#198754]">Eligible (≥ {thresholdPct}%)</p>
              <p className="text-2xl font-black text-[#198754] mt-1">
                {rosterData.students.filter((s: any) => s.status === "ELIGIBLE").length}
              </p>
            </div>
            <div className="glass-panel p-4 rounded-2xl border border-slate-200 ">
              <p className="text-[10px] uppercase font-bold text-amber-700">Condonation Risk ({condonationMinPct}%-{thresholdPct}%)</p>
              <p className="text-2xl font-black text-amber-700 mt-1">
                {rosterData.students.filter((s: any) => s.status === "CONDONATION_RISK").length}
              </p>
            </div>
            <div className="glass-panel p-4 rounded-2xl border border-slate-200 ">
              <p className="text-[10px] uppercase font-bold text-[#DC3545]">Detained (&lt; {condonationMinPct}%)</p>
              <p className="text-2xl font-black text-[#DC3545] mt-1">
                {rosterData.students.filter((s: any) => s.status === "DETAINED").length}
              </p>
            </div>
          </div>

          {/* Roster Table */}
          <div className="glass-panel rounded-2xl border border-slate-200 overflow-hidden shadow-xl">
            <table className="w-full text-left text-xs text-slate-700">
              <thead className="bg-white text-slate-500 uppercase text-[10px] tracking-wider border-b border-slate-200">
                <tr>
                  <th className="px-4 py-3">Roll No</th>
                  <th className="px-4 py-3">Student Name</th>
                  <th className="px-4 py-3">Held</th>
                  <th className="px-4 py-3">Attended</th>
                  <th className="px-4 py-3">Absent</th>
                  <th className="px-4 py-3">On Duty</th>
                  <th className="px-4 py-3">Percentage</th>
                  <th className="px-4 py-3">Statutory Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {rosterData.students.map((s: StudentRosterItem) => (
                  <tr key={s.student_id} className="hover:bg-slate-100 transition">
                    <td className="px-4 py-2.5 font-extrabold text-[#1e2432] font-mono">{s.roll_no}</td>
                    <td className="px-4 py-2.5 font-medium">
                      <Link
                        href={`/students/${s.student_id}?tab=campus`}
                        className="text-[#423A8E] hover:underline font-semibold"
                      >
                        {s.name}
                      </Link>
                    </td>
                    <td className="px-4 py-2.5 font-mono">{s.total_sessions}</td>
                    <td className="px-4 py-2.5 font-mono text-[#198754] font-bold">{s.present_count}</td>
                    <td className="px-4 py-2.5 font-mono text-[#DC3545]">{s.absent_count}</td>
                    <td className="px-4 py-2.5 font-mono text-[#423A8E]">{s.on_duty_count}</td>
                    <td className="px-4 py-2.5">
                      <div className="flex items-center gap-2">
                        <span className="font-extrabold font-mono text-[#1e2432] min-w-[45px]">{s.attendance_pct}%</span>
                        <div className="w-24 h-2 bg-slate-100 rounded-full overflow-hidden">
                          <div
                            className={`h-full rounded-full ${
                              s.status === "ELIGIBLE"
                                ? "bg-emerald-500"
                                : s.status === "CONDONATION_RISK"
                                ? "bg-amber-500"
                                : "bg-rose-500"
                            }`}
                            style={{ width: `${Math.min(s.attendance_pct, 100)}%` }}
                          ></div>
                        </div>
                      </div>
                    </td>
                    <td className="px-4 py-2.5">
                      {s.status === "ELIGIBLE" && (
                        <span className="px-2.5 py-1 rounded-full text-[10px] font-bold bg-[#198754]/10 border border-[#198754]/30 text-[#198754]">
                          ✓ ELIGIBLE
                        </span>
                      )}
                      {s.status === "CONDONATION_RISK" && (
                        <span className="px-2.5 py-1 rounded-full text-[10px] font-bold bg-amber-500/10 border border-amber-500/30 text-amber-700">
                          ⚠️ CONDONATION RISK
                        </span>
                      )}
                      {s.status === "DETAINED" && (
                        <span className="px-2.5 py-1 rounded-full text-[10px] font-bold bg-[#DC3545]/10 border border-[#DC3545]/30 text-[#DC3545]">
                          🛑 DETAINED (&lt;{condonationMinPct}%)
                        </span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB 3: ATTENDANCE ALERTS & DEFAULTERS */}
      {activeTab === "alerts" && (
        <div className="space-y-6">
          <div className="glass-panel p-5 rounded-2xl border border-slate-200 flex flex-col sm:flex-row items-center justify-between gap-4">
            <div>
              <h3 className="text-base font-bold text-[#1e2432] flex items-center gap-2">
                <span>🚨</span> Statutory Low Attendance Warning Register
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                Lists all students across courses with attendance below the mandatory {thresholdPct}% minimum.
              </p>
            </div>
            <div className="px-4 py-2 rounded-xl bg-[#DC3545]/10 border border-[#DC3545]/30 text-[#DC3545] text-xs font-black">
              {alerts.length} Defaulters Flagged
            </div>
          </div>

          <div className="glass-panel rounded-2xl border border-slate-200 overflow-hidden shadow-xl">
            <table className="w-full text-left text-xs text-slate-700">
              <thead className="bg-white text-slate-500 uppercase text-[10px] tracking-wider border-b border-slate-200">
                <tr>
                  <th className="px-4 py-3">Roll No</th>
                  <th className="px-4 py-3">Student Name</th>
                  <th className="px-4 py-3">Course</th>
                  <th className="px-4 py-3">Lectures Held</th>
                  <th className="px-4 py-3">Attended</th>
                  <th className="px-4 py-3">Attendance %</th>
                  <th className="px-4 py-3">Deficit %</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {alerts.map((al, idx) => (
                  <tr key={idx} className="hover:bg-slate-100 transition">
                    <td className="px-4 py-2.5 font-extrabold text-[#1e2432] font-mono">{al.roll_no}</td>
                    <td className="px-4 py-2.5 font-medium">{al.student_name}</td>
                    <td className="px-4 py-2.5 font-mono text-[#423A8E]">
                      {al.course_code} - {al.course_title}
                    </td>
                    <td className="px-4 py-2.5 font-mono">{al.total_sessions}</td>
                    <td className="px-4 py-2.5 font-mono text-[#DC3545] font-bold">{al.attended_sessions}</td>
                    <td className="px-4 py-2.5 font-black text-[#DC3545] font-mono">{al.attendance_pct}%</td>
                    <td className="px-4 py-2.5 font-bold text-amber-700 font-mono">-{al.deficit_pct}%</td>
                    <td className="px-4 py-2.5">
                      <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-[#DC3545]/10 border border-[#DC3545]/30 text-[#DC3545]">
                        {al.status}
                      </span>
                    </td>
                    <td className="px-4 py-2.5">
                      <button
                        onClick={() => setSelectedAlertForNotice(al)}
                        className="px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-800 text-[10px] font-bold transition flex items-center gap-1"
                      >
                        <span>📄</span> Warning Letter
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* Printable Warning Letter Modal */}
          {selectedAlertForNotice && (
            <div className="fixed inset-0 z-50 bg-slate-50 flex items-center justify-center p-4">
              <div className="bg-white text-slate-900 rounded-3xl p-8 max-w-xl w-full shadow-2xl space-y-6">
                <div className="border-b-2 border-slate-900 pb-4 text-center space-y-1">
                  <h2 className="text-xl font-black uppercase tracking-wider">{user?.college_name || "COLLEGE OF ENGINEERING & TECHNOLOGY"}</h2>
                  <p className="text-xs text-slate-600 font-semibold">OFFICE OF THE CONTROLLER OF EXAMINATIONS &amp; IQAC</p>
                  <p className="text-[10px] text-slate-500">STATUTORY NOTICE: LACK OF MANDATORY ATTENDANCE</p>
                </div>

                <div className="space-y-3 text-xs leading-relaxed">
                  <div className="flex justify-between border-b border-slate-200 pb-2">
                    <span><strong>Student:</strong> {selectedAlertForNotice.student_name}</span>
                    <span><strong>Roll No:</strong> {selectedAlertForNotice.roll_no}</span>
                  </div>
                  <div className="flex justify-between border-b border-slate-200 pb-2">
                    <span><strong>Course:</strong> {selectedAlertForNotice.course_code} - {selectedAlertForNotice.course_title}</span>
                    <span><strong>Current Term:</strong> {formatTermLabel(term)}</span>
                  </div>

                  <p className="pt-2 text-justify">
                    This is an official notice to inform you and your parents/guardians that your cumulative attendance in the
                    above course is currently <strong className="text-rose-600">{selectedAlertForNotice.attendance_pct}%</strong> ({selectedAlertForNotice.attended_sessions} out of {selectedAlertForNotice.total_sessions} classes), falling short of the mandatory university/college threshold of <strong>{thresholdPct}%</strong>.
                  </p>

                  <p className="text-justify text-slate-700">
                    As per university regulations, students with less than {thresholdPct}% attendance will be deemed <strong>DETAINED</strong> and ineligible to write the End-Semester Examination. Please report immediately to the Head of Department with valid medical or condonation documentation.
                  </p>
                </div>

                <div className="pt-6 border-t border-slate-200 flex justify-between items-end text-xs font-bold text-slate-700">
                  <div>
                    <p>Course Instructor</p>
                  </div>
                  <div className="text-center">
                    <p>Head of Department</p>
                  </div>
                  <div className="text-right">
                    <p>Principal / Dean</p>
                  </div>
                </div>

                <div className="pt-4 flex justify-end gap-2">
                  <button
                    onClick={() => window.print()}
                    className="px-4 py-2 rounded-xl bg-[#423A8E] text-white font-bold text-xs"
                  >
                    🖨️ Print Notice
                  </button>
                  <button
                    onClick={() => setSelectedAlertForNotice(null)}
                    className="px-4 py-2 rounded-xl bg-slate-200 text-slate-800 font-bold text-xs"
                  >
                    Close
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      {/* TAB 4: COLLEGE ATTENDANCE POLICY */}
      {activeTab === "policy" && (
        <div className="glass-panel p-6 rounded-3xl border border-slate-200 max-w-2xl mx-auto space-y-6">
          <div className="space-y-1">
            <h2 className="text-lg font-bold text-[#1e2432] flex items-center gap-2">
              <span>⚙️</span> College Statutory Attendance Thresholds
            </h2>
            <p className="text-xs text-slate-500">
              Configure the minimum attendance criteria for autonomous examinations and hall ticket generation.
            </p>
          </div>

          <div className="space-y-4">
            <div>
              <label className="text-xs font-bold text-slate-700 block mb-1">
                Mandatory Attendance Threshold (%):
              </label>
              <input
                type="number"
                min="50"
                max="100"
                value={thresholdPct}
                onChange={(e) => setThresholdPct(Number(e.target.value))}
                className="w-full bg-white border border-slate-200 rounded-xl px-3 py-2 text-sm font-bold text-[#1e2432] focus:outline-none focus:border-[#423A8E]"
              />
              <p className="text-[10px] text-slate-500 mt-1">Standard UGC/AICTE minimum is 75%.</p>
            </div>

            <div>
              <label className="text-xs font-bold text-slate-700 block mb-1">
                Medical Condonation Minimum (%):
              </label>
              <input
                type="number"
                min="40"
                max="95"
                value={condonationMinPct}
                onChange={(e) => setCondonationMinPct(Number(e.target.value))}
                className="w-full bg-white border border-slate-200 rounded-xl px-3 py-2 text-sm font-bold text-[#1e2432] focus:outline-none focus:border-[#423A8E]"
              />
              <p className="text-[10px] text-slate-500 mt-1">Students below this percentage are automatically detained.</p>
            </div>

            {policyToast && (
              <div className={`p-3 rounded-xl text-xs font-bold ${policyToast.startsWith("✓") ? "bg-[#198754]/10 text-[#198754] border border-[#198754]/30" : "bg-[#DC3545]/10 text-[#DC3545] border border-[#DC3545]/30"}`}>
                {policyToast}
              </div>
            )}

            <button
              onClick={handleSavePolicy}
              disabled={savingPolicy}
              className="w-full py-3 rounded-xl bg-[#423A8E] hover:bg-[#352e75] text-white font-extrabold text-xs shadow-lg shadow-purple-600/30 transition active:scale-95"
            >
              {savingPolicy ? "Saving Policy..." : "Save College Policy"}
            </button>
          </div>
        </div>
      )}

      {isBioModalOpen && (
        <div className="fixed inset-0 bg-slate-900/45 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-white max-w-lg w-full p-6 rounded-3xl border border-slate-200 shadow-2xl space-y-4">
            <div className="flex items-center justify-between border-b border-slate-200 pb-3">
              <div>
                <h3 className="text-base font-extrabold text-[#1e2432]">⌚ Biometric / RFID CSV Attendance Sync</h3>
                <p className="text-xs text-slate-500">
                  Upload or paste biometric CSV (`roll_no,status`) for {selectedCourseObj?.code || "selected course"} on {sessionDate}.
                </p>
              </div>
              <button type="button" onClick={() => setIsBioModalOpen(false)} className="text-slate-500 font-bold">
                ✕
              </button>
            </div>

            <form onSubmit={handleBiometricImport} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Load `.csv` file (optional)</label>
                <input
                  type="file"
                  accept=".csv,text/csv"
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    if (file) {
                      file.text().then((txt) => setBioCsvText(txt));
                    }
                  }}
                  className="text-xs text-slate-600"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  CSV Payload (`roll_no,status`) — accepts P/PRESENT, A/ABSENT, OD, LATE
                </label>
                <textarea
                  rows={6}
                  value={bioCsvText}
                  onChange={(e) => setBioCsvText(e.target.value)}
                  className="w-full rounded-xl bg-slate-50 border border-slate-300 p-3 font-mono text-xs"
                />
              </div>

              {bioResultToast && (
                <div
                  className={`p-3 rounded-xl text-xs font-bold ${
                    bioResultToast.startsWith("✓")
                      ? "bg-emerald-50 text-emerald-800 border border-emerald-200"
                      : "bg-red-50 text-red-700 border border-red-200"
                  }`}
                >
                  {bioResultToast}
                </div>
              )}

              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setIsBioModalOpen(false)}
                  className="px-4 py-2 rounded-xl text-xs font-semibold bg-slate-100"
                >
                  Close
                </button>
                <button
                  type="submit"
                  disabled={importingBio}
                  className="px-5 py-2 rounded-xl text-xs font-bold bg-[#423A8E] text-white disabled:opacity-60"
                >
                  {importingBio ? "Syncing..." : "Import Attendance Session"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
