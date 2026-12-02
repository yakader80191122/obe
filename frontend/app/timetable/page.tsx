"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { api } from "@/lib/api";

const DAYS = ["MON", "TUE", "WED", "THU", "FRI", "SAT"];

function formatFacultyOption(u: any): string {
  const name = u.full_name || u.email.split("@")[0];
  const extras = [u.designation, u.department_name].filter(Boolean).join(" • ");
  const role = u.custom_role_name || (u.role ? u.role.toUpperCase() : "");
  return `${name}${extras ? ` — ${extras}` : ""} (${u.email})${role ? ` [${role}]` : ""}`;
}

export default function TimetableAndRegistrationPage() {
  const [me, setMe] = useState<any>(null);
  const [term, setTerm] = useState("2026-Odd");
  const [activeTab, setActiveTab] = useState<"grid" | "registrations" | "sections" | "setup">("grid");
  const [loading, setLoading] = useState(true);
  const [toast, setToast] = useState("");
  const [error, setError] = useState<string | null>(null);

  // Reference Catalogs
  const [regulations, setRegulations] = useState<any[]>([]);
  const [courses, setCourses] = useState<any[]>([]);
  const [usersList, setUsersList] = useState<any[]>([]);
  const [studentsList, setStudentsList] = useState<any[]>([]);

  // Phase 9 Data
  const [rooms, setRooms] = useState<any[]>([]);
  const [periods, setPeriods] = useState<any[]>([]);
  const [sections, setSections] = useState<any[]>([]);
  const [entries, setEntries] = useState<any[]>([]);
  const [windows, setWindows] = useState<any[]>([]);
  const [quotas, setQuotas] = useState<any[]>([]);
  const [regRequests, setRegRequests] = useState<any[]>([]);

  // Filter Mode for Grid
  const [filterMode, setFilterMode] = useState<"section" | "room" | "faculty" | "my">("section");
  const [filterSectionId, setFilterSectionId] = useState<number | "">("");
  const [filterRoomId, setFilterRoomId] = useState<number | "">("");
  const [filterFacultyId, setFilterFacultyId] = useState<number | "">("");

  // Modal: Manual Slot Entry
  const [isSlotModalOpen, setIsSlotModalOpen] = useState(false);
  const [slotSectionId, setSlotSectionId] = useState<number | "">("");
  const [slotCourseId, setSlotCourseId] = useState<number | "">("");
  const [slotFacultyId, setSlotFacultyId] = useState<number | "">("");
  const [slotRoomId, setSlotRoomId] = useState<number | "">("");
  const [slotDay, setSlotDay] = useState("MON");
  const [slotPeriod, setSlotPeriod] = useState<number>(1);
  const [slotType, setSlotType] = useState("LECTURE");
  const [slotError, setSlotError] = useState<string | null>(null);
  const [savingSlot, setSavingSlot] = useState(false);

  // Modal: Auto-Generate Timetable
  const [isAutoModalOpen, setIsAutoModalOpen] = useState(false);
  const [autoSectionId, setAutoSectionId] = useState<number | "">("");
  const [autoDays, setAutoDays] = useState<string[]>(["MON", "TUE", "WED", "THU", "FRI"]);
  const [autoClearExisting, setAutoClearExisting] = useState(true);
  const [autoSpecs, setAutoSpecs] = useState<
    Record<number, { enabled: boolean; hours: number; faculty_id: string; room_id: string }>
  >({});
  const [autoGenerating, setAutoGenerating] = useState(false);

  // Forms: Rooms / Periods / Sections
  const [newRoomCode, setNewRoomCode] = useState("");
  const [newRoomName, setNewRoomName] = useState("");
  const [newRoomCap, setNewRoomCap] = useState(60);
  const [newRoomType, setNewRoomType] = useState("LECTURE");

  const [newPerNum, setNewPerNum] = useState(1);
  const [newPerLabel, setNewPerLabel] = useState("");
  const [newPerStart, setNewPerStart] = useState("09:00");
  const [newPerEnd, setNewPerEnd] = useState("09:50");
  const [newPerBreak, setNewPerBreak] = useState(false);

  const [newSecRegId, setNewSecRegId] = useState<number | "">("");
  const [newSecSem, setNewSecSem] = useState(1);
  const [newSecCode, setNewSecCode] = useState("");
  const [newSecName, setNewSecName] = useState("");
  const [newSecRoomId, setNewSecRoomId] = useState<number | "">("");

  // Forms: Registration Window, Quotas, Individual & Fixed Bulk
  const [winRegId, setWinRegId] = useState<number | "">("");
  const [winTitle, setWinTitle] = useState("Term Course Registration");
  const [winMode, setWinMode] = useState("CBCS_ELECTIVE");
  const [winMinCr, setWinMinCr] = useState(12);
  const [winMaxCr, setWinMaxCr] = useState(28);
  const [winOpen, setWinOpen] = useState(true);

  const [quotaCourseId, setQuotaCourseId] = useState<number | "">("");
  const [quotaMaxSeats, setQuotaMaxSeats] = useState(60);
  const [quotaIsElective, setQuotaIsElective] = useState(true);
  const [quotaPrereqId, setQuotaPrereqId] = useState<number | "">("");

  const [regStudentId, setRegStudentId] = useState<number | "">("");
  const [regCourseId, setRegCourseId] = useState<number | "">("");

  const [bulkCourseIds, setBulkCourseIds] = useState<number[]>([]);
  const [bulkStudentIds, setBulkStudentIds] = useState<number[]>([]);

  const loadAll = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const userMe = await api.me();
      setMe(userMe);

      const perms: string[] = userMe.permissions || ["*"];
      const canManage =
        perms.includes("*") || perms.includes("timetable.manage") || perms.includes("timetable.*");

      const [regsRes, rmRes, perRes, secRes, winRes, quoRes, reqRes] = await Promise.all([
        api.listRegulations(1, 100).catch(() => []),
        api.listTimetableRooms().catch(() => []),
        api.listTimetablePeriods().catch(() => []),
        api.listTimetableSections(term).catch(() => []),
        api.listRegistrationWindows(term).catch(() => []),
        api.listCourseQuotas(term).catch(() => []),
        api.listRegistrationRequests(term).catch(() => []),
      ]);

      const regList = Array.isArray(regsRes) ? regsRes : [];
      setRegulations(regList);
      if (regList.length > 0) {
        if (!newSecRegId) setNewSecRegId(regList[0].id);
        if (!winRegId) setWinRegId(regList[0].id);
      }

      // Fetch courses across all regulations
      const allCourses: any[] = [];
      for (const r of regList) {
        const cList = await api.listCourses(r.id).catch(() => []);
        if (Array.isArray(cList)) {
          allCourses.push(...cList.map((c: any) => ({ ...c, reg_code: r.code })));
        }
      }
      setCourses(allCourses);
      if (allCourses.length > 0 && !quotaCourseId) setQuotaCourseId(allCourses[0].id);
      if (allCourses.length > 0 && !regCourseId) setRegCourseId(allCourses[0].id);
      if (allCourses.length > 0 && !slotCourseId) setSlotCourseId(allCourses[0].id);

      setRooms(Array.isArray(rmRes) ? rmRes : []);
      setPeriods(Array.isArray(perRes) ? perRes : []);
      const sList = Array.isArray(secRes) ? secRes : [];
      setSections(sList);
      if (sList.length > 0 && !filterSectionId) {
        setFilterSectionId(sList[0].id);
        setAutoSectionId(sList[0].id);
        setSlotSectionId(sList[0].id);
      }
      setWindows(Array.isArray(winRes) ? winRes : []);
      setQuotas(Array.isArray(quoRes) ? quoRes : []);
      setRegRequests(Array.isArray(reqRes) ? reqRes : []);

      if (canManage) {
        const [facRes, stuRes] = await Promise.all([
          api.listFacultyDirectory(1, 200).catch(() => api.listUsers(1, 100).catch(() => [])),
          api.listStudents().catch(() => []),
        ]);
        setUsersList(Array.isArray(facRes) ? facRes : []);
        setStudentsList(Array.isArray(stuRes) ? stuRes : []);
      } else {
        api.listFacultyDirectory(1, 200).then((facRes) => {
          if (Array.isArray(facRes)) setUsersList(facRes);
        }).catch(() => {});
        if (userMe.linked_student_id) {
          setRegStudentId(userMe.linked_student_id);
          setFilterMode("my");
        }
      }

      if (filterMode === "my") {
        const mySched = await api.getMyTimetableSchedule(term).catch(() => []);
        setEntries(Array.isArray(mySched) ? mySched : []);
      } else {
        const entRes = await api.listTimetableEntries(term).catch(() => []);
        setEntries(Array.isArray(entRes) ? entRes : []);
      }
    } catch (e: any) {
      setError(e?.message || "Failed to load timetable workspace");
    } finally {
      setLoading(false);
    }
  }, [term]);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  // Reload entries when switching filterMode cleanly
  useEffect(() => {
    if (!me) return;
    if (filterMode === "my") {
      api.getMyTimetableSchedule(term).then((r) => setEntries(Array.isArray(r) ? r : [])).catch(() => { });
    } else {
      api.listTimetableEntries(term).then((r) => setEntries(Array.isArray(r) ? r : [])).catch(() => { });
    }
  }, [filterMode, term, me]);

  const userPerms: string[] = me?.permissions || ["*"];
  const hasPerm = (k: string) =>
    userPerms.includes("*") || userPerms.includes(k) || userPerms.includes(`${k.split(".")[0]}.*`);
  const canManageTimetable = hasPerm("timetable.manage");
  const canSelfRegister = hasPerm("timetable.register_self");

  const terms = me?.institution_config?.terminology || {};
  const isSchoolMode = me?.institution_config?.institution_type === "SCHOOL_K12";

  const visibleEntries = useMemo(() => {
    if (filterMode === "my") return entries;
    if (filterMode === "section" && filterSectionId) {
      return entries.filter((e) => e.section_id === Number(filterSectionId));
    }
    if (filterMode === "room" && filterRoomId) {
      return entries.filter((e) => e.room_id === Number(filterRoomId));
    }
    if (filterMode === "faculty" && filterFacultyId) {
      return entries.filter((e) => e.faculty_id === Number(filterFacultyId));
    }
    return entries;
  }, [entries, filterMode, filterSectionId, filterRoomId, filterFacultyId]);

  // Initialize auto-generator course list when opening modal
  function openAutoGenModal() {
    const initial: Record<number, { enabled: boolean; hours: number; faculty_id: string; room_id: string }> = {};
    const targetSec = sections.find((s) => s.id === Number(autoSectionId || filterSectionId));
    courses.forEach((c) => {
      if (!targetSec || c.regulation_id === targetSec.regulation_id) {
        initial[c.id] = {
          enabled: true,
          hours: Math.min(5, Math.max(2, c.credits || 3)),
          faculty_id: "",
          room_id: targetSec?.homeroom_id ? String(targetSec.homeroom_id) : "",
        };
      }
    });
    setAutoSpecs(initial);
    setIsAutoModalOpen(true);
  }

  async function handleSaveSlot(e: React.FormEvent) {
    e.preventDefault();
    setSlotError(null);
    setSavingSlot(true);
    try {
      await api.createTimetableEntry({
        term,
        section_id: Number(slotSectionId),
        course_id: Number(slotCourseId),
        faculty_id: slotFacultyId ? Number(slotFacultyId) : null,
        room_id: slotRoomId ? Number(slotRoomId) : null,
        day_of_week: slotDay,
        period_number: Number(slotPeriod),
        slot_type: slotType,
      });
      setIsSlotModalOpen(false);
      await loadAll();
      setToast("✓ Clash-free timetable slot added!");
    } catch (e: any) {
      setSlotError(e?.message || "Scheduling conflict detected");
    } finally {
      setSavingSlot(false);
    }
  }

  async function handleAutoGenerate(e: React.FormEvent) {
    e.preventDefault();
    if (!autoSectionId) return alert("Select target section first");
    const specs = Object.entries(autoSpecs)
      .filter(([, cfg]) => cfg.enabled)
      .map(([cid, cfg]) => ({
        course_id: Number(cid),
        faculty_id: cfg.faculty_id ? Number(cfg.faculty_id) : null,
        room_id: cfg.room_id ? Number(cfg.room_id) : null,
        hours_per_week: Number(cfg.hours),
        slot_type: "LECTURE",
      }));
    if (specs.length === 0) return alert("Select at least one subject/course to schedule.");

    setAutoGenerating(true);
    try {
      const res = await api.autoGenerateTimetable({
        section_id: Number(autoSectionId),
        term,
        working_days: autoDays,
        course_specs: specs,
        clear_existing: autoClearExisting,
      });
      setIsAutoModalOpen(false);
      setFilterMode("section");
      setFilterSectionId(Number(autoSectionId));
      await loadAll();
      const unp = res.unplaced?.length ? ` (${res.unplaced.length} course(s) had limited slots)` : "";
      setToast(`🤖 Generated ${res.scheduled_count} conflict-free weekly slots!${unp}`);
    } catch (e: any) {
      alert(e?.message || "Auto-generation failed");
    } finally {
      setAutoGenerating(false);
    }
  }

  async function handleSeedPeriods() {
    try {
      await api.seedDefaultTimetablePeriods(me?.institution_config?.institution_type);
      await loadAll();
      setToast("✓ Seeded default bell schedule!");
    } catch (e: any) {
      alert(e?.message || "Failed to seed periods");
    }
  }

  async function handleCreateRoom(e: React.FormEvent) {
    e.preventDefault();
    try {
      await api.createTimetableRoom({
        code: newRoomCode,
        name: newRoomName,
        capacity: Number(newRoomCap),
        room_type: newRoomType,
      });
      setNewRoomCode("");
      setNewRoomName("");
      await loadAll();
      setToast("✓ Room added!");
    } catch (e: any) {
      alert(e?.message || "Failed to create room");
    }
  }

  async function handleCreatePeriod(e: React.FormEvent) {
    e.preventDefault();
    try {
      await api.upsertTimetablePeriod({
        period_number: Number(newPerNum),
        label: newPerLabel,
        start_time: newPerStart,
        end_time: newPerEnd,
        is_break: newPerBreak,
      });
      setNewPerLabel("");
      await loadAll();
      setToast("✓ Bell slot saved!");
    } catch (e: any) {
      alert(e?.message || "Failed to save bell slot");
    }
  }

  async function handleCreateSection(e: React.FormEvent) {
    e.preventDefault();
    if (!newSecRegId) return alert("Select curriculum/regulation");
    try {
      await api.createTimetableSection({
        regulation_id: Number(newSecRegId),
        term,
        semester: Number(newSecSem),
        code: newSecCode,
        name: newSecName,
        homeroom_id: newSecRoomId ? Number(newSecRoomId) : null,
      });
      setNewSecCode("");
      setNewSecName("");
      await loadAll();
      setToast("✓ Section created!");
    } catch (e: any) {
      alert(e?.message || "Failed to create section");
    }
  }

  async function handleSaveWindow(e: React.FormEvent) {
    e.preventDefault();
    if (!winRegId) return;
    try {
      await api.upsertRegistrationWindow({
        regulation_id: Number(winRegId),
        term,
        title: winTitle,
        mode: winMode,
        min_credits: Number(winMinCr),
        max_credits: Number(winMaxCr),
        is_open: winOpen,
      });
      await loadAll();
      setToast("✓ Registration window updated!");
    } catch (e: any) {
      alert(e?.message || "Failed to save window");
    }
  }

  async function handleSaveQuota(e: React.FormEvent) {
    e.preventDefault();
    if (!quotaCourseId) return;
    try {
      await api.upsertCourseQuota({
        course_id: Number(quotaCourseId),
        term,
        max_seats: Number(quotaMaxSeats),
        is_elective: quotaIsElective,
        prerequisite_course_id: quotaPrereqId ? Number(quotaPrereqId) : null,
      });
      await loadAll();
      setToast("✓ Seat quota & prerequisite saved!");
    } catch (e: any) {
      alert(e?.message || "Failed to save quota");
    }
  }

  async function handleRegisterStudent(e: React.FormEvent) {
    e.preventDefault();
    if (!regStudentId || !regCourseId) return;
    try {
      const res = await api.registerStudentCourse({
        student_id: Number(regStudentId),
        course_id: Number(regCourseId),
        term,
      });
      await loadAll();
      setToast(`✓ Registration recorded (${res.status}) & synced to OBE enrollments!`);
    } catch (e: any) {
      alert(e?.message || "Registration blocked by rule");
    }
  }

  async function handleFixedBulkAssign(e: React.FormEvent) {
    e.preventDefault();
    if (bulkCourseIds.length === 0 || bulkStudentIds.length === 0) {
      return alert("Select at least 1 student and 1 course/subject.");
    }
    try {
      const res = await api.bulkFixedClassAssign({
        student_ids: bulkStudentIds,
        course_ids: bulkCourseIds,
        term,
      });
      setBulkCourseIds([]);
      setBulkStudentIds([]);
      await loadAll();
      setToast(`✓ Bulk assigned ${res.assigned_pairs} mandatory course enrollments!`);
    } catch (e: any) {
      alert(e?.message || "Bulk assignment failed");
    }
  }

  return (
    <div className="min-h-screen bg-[#f4f6fa] text-slate-800 p-6 md:p-8 space-y-6">
      {toast && (
        <div className="fixed top-20 right-5 z-50 p-4 rounded-2xl bg-[#198754]/10 border border-[#198754]/30 text-[#198754] text-xs font-bold shadow-2xl flex items-center gap-3 backdrop-blur-md print:hidden">
          <span>{toast}</span>
          <button onClick={() => setToast("")} className="font-bold">✕</button>
        </div>
      )}

      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-slate-200 pb-6 print:hidden">
        <div>
          <div className="flex items-center gap-2 mb-1">
            <span className="text-xs font-semibold px-2.5 py-0.5 rounded-full bg-[#423A8E]/10 text-[#423A8E] border border-[#423A8E]/30">
              {isSchoolMode ? "SCHOOL BELL SCHEDULE & SUBJECTS" : "CBCS REGISTRATION & TIMETABLE ENGINE"}
            </span>
          </div>
          <h1 className="text-2xl md:text-3xl font-extrabold text-[#1e2432] flex items-center gap-2.5">
            <span>🗓️</span> Course Registration &amp; Automated Timetable
          </h1>
          <p className="text-xs text-slate-500 mt-1 max-w-2xl">
            Conflict-free automated weekly schedules preventing instructor, room, and section collisions alongside
            {isSchoolMode ? " bulk fixed-class subject assignment." : " CBCS elective seat quotas, prerequisites & credit caps."}
          </p>
        </div>
        |
        <div className="flex flex-wrap items-center gap-2.5">
          <div className="flex items-center gap-2 bg-slate-50 border border-slate-300 rounded-xl px-3 py-1.5">
            <span className="text-[10px] uppercase font-bold text-slate-500">{terms.semester || "Term"}:</span>
            <select
              value={term}
              onChange={(e) => setTerm(e.target.value)}
              className="bg-transparent text-xs font-bold text-[#423A8E] focus:outline-none"
            >
              <option value="2026-Odd" className="bg-slate-50">2026-Odd</option>
              <option value="2026-Even" className="bg-slate-50">2026-Even</option>
              <option value="2026-2027" className="bg-slate-50">2026-2027 (Annual)</option>
              <option value="2025-Odd" className="bg-slate-50">2025-Odd</option>
            </select>
          </div>

          <button
            onClick={() => window.print()}
            className="px-3.5 py-2 rounded-xl text-xs font-bold bg-slate-100 hover:bg-slate-200 text-slate-800 border border-slate-300"
          >
            🖨️ Print Schedule
          </button>

          {canManageTimetable && (
            <>
              <button
                onClick={openAutoGenModal}
                className="px-4 py-2 rounded-xl text-xs font-bold bg-gradient-to-r from-indigo-600 to-purple-600 hover:opacity-90 text-white shadow-lg shadow-indigo-600/20"
              >
                🤖 Auto-Generate Timetable
              </button>
              <button
                onClick={() => {
                  setSlotError(null);
                  setIsSlotModalOpen(true);
                }}
                className="px-4 py-2 rounded-xl text-xs font-bold bg-[#198754] hover:bg-[#157347] text-white"
              >
                + Add Slot
              </button>
            </>
          )}
        </div>
      </div>

      {/* Tabs */}
      <div className="flex border-b border-slate-200 space-x-2 overflow-x-auto print:hidden">
        <button
          onClick={() => setActiveTab("grid")}
          className={`pb-3 px-4 text-sm font-bold border-b-2 whitespace-nowrap ${activeTab === "grid" ? "border-[#423A8E] text-[#423A8E]" : "border-transparent text-slate-500 hover:text-[#1e2432]"
            }`}
        >
          🗓️ Weekly Timetable Grid ({visibleEntries.length})
        </button>
        {(canManageTimetable || canSelfRegister) && (
          <button
            onClick={() => setActiveTab("registrations")}
            className={`pb-3 px-4 text-sm font-bold border-b-2 whitespace-nowrap ${activeTab === "registrations" ? "border-[#423A8E] text-[#423A8E]" : "border-transparent text-slate-500 hover:text-[#1e2432]"
              }`}
          >
            📝 {isSchoolMode ? "Class Subject Assignment" : "Course & Elective Registration"} ({regRequests.length})
          </button>
        )}
        {canManageTimetable && (
          <>
            <button
              onClick={() => setActiveTab("sections")}
              className={`pb-3 px-4 text-sm font-bold border-b-2 whitespace-nowrap ${activeTab === "sections" ? "border-[#423A8E] text-[#423A8E]" : "border-transparent text-slate-500 hover:text-[#1e2432]"
                }`}
            >
              🏫 Sections / Batches ({sections.length})
            </button>
            <button
              onClick={() => setActiveTab("setup")}
              className={`pb-3 px-4 text-sm font-bold border-b-2 whitespace-nowrap ${activeTab === "setup" ? "border-[#423A8E] text-[#423A8E]" : "border-transparent text-slate-500 hover:text-[#1e2432]"
                }`}
            >
              🔔 Bell Schedule &amp; Rooms ({periods.length} / {rooms.length})
            </button>
          </>
        )}
      </div>

      {error && (
        <div className="p-4 rounded-2xl bg-[#DC3545]/10 border border-[#DC3545]/30 text-[#DC3545] text-xs font-bold">
          {error}
        </div>
      )}

      {/* TAB 1: WEEKLY TIMETABLE GRID */}
      {activeTab === "grid" && (
        <div className="space-y-4">
          {/* Grid Filter Toolbar */}
          <div className="glass-panel p-4 rounded-2xl border border-slate-200 space-y-3.5 print:hidden">
            <div className="flex flex-wrap items-center justify-between gap-3">
              {/* Filter Mode Buttons */}
              <div className="flex items-center gap-1.5 p-1 bg-slate-100 rounded-xl border border-slate-200">
                <button
                  type="button"
                  onClick={() => setFilterMode("section")}
                  className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all flex items-center gap-1.5 ${
                    filterMode === "section" ? "bg-[#423A8E] text-white shadow-sm" : "text-slate-600 hover:text-slate-900"
                  }`}
                >
                  <span>👥</span> By Class / Section
                </button>
                <button
                  type="button"
                  onClick={() => setFilterMode("faculty")}
                  className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all flex items-center gap-1.5 ${
                    filterMode === "faculty" ? "bg-[#423A8E] text-white shadow-sm" : "text-slate-600 hover:text-slate-900"
                  }`}
                >
                  <span>👨‍🏫</span> By {terms.faculty || "Teacher"}
                </button>
                <button
                  type="button"
                  onClick={() => setFilterMode("room")}
                  className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all flex items-center gap-1.5 ${
                    filterMode === "room" ? "bg-[#423A8E] text-white shadow-sm" : "text-slate-600 hover:text-slate-900"
                  }`}
                >
                  <span>🏛️</span> By Room / Lab
                </button>
                <button
                  type="button"
                  onClick={() => setFilterMode("my")}
                  className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all flex items-center gap-1.5 ${
                    filterMode === "my" ? "bg-[#198754] text-white shadow-sm" : "text-slate-600 hover:text-slate-900"
                  }`}
                >
                  <span>👤</span> My Schedule
                </button>
              </div>

              {/* Selector Dropdown based on Mode */}
              <div className="flex items-center gap-2">
                {filterMode === "section" && (
                  <div className="flex items-center gap-2">
                    <span className="text-[11px] font-bold text-slate-500 hidden sm:inline">Select Class:</span>
                    <select
                      value={filterSectionId}
                      onChange={(e) => setFilterSectionId(e.target.value ? Number(e.target.value) : "")}
                      className="bg-white border border-slate-300 rounded-xl px-3 py-1.5 text-xs font-bold text-[#1e2432] shadow-sm max-w-[340px] truncate"
                    >
                      <option value="">All Classes / Sections (Combined)</option>
                      {sections.map((s) => {
                        const count = entries.filter((e) => e.section_id === s.id).length;
                        const sem = s.semester ? `Semester ${s.semester}` : "";
                        return (
                          <option key={s.id} value={s.id}>
                            {s.name} ({s.code}){sem ? ` • ${sem}` : ""} • {count} {count === 1 ? "class" : "classes"}
                          </option>
                        );
                      })}
                    </select>
                  </div>
                )}

                {filterMode === "room" && (
                  <div className="flex items-center gap-2">
                    <span className="text-[11px] font-bold text-slate-500 hidden sm:inline">Select Room:</span>
                    <select
                      value={filterRoomId}
                      onChange={(e) => setFilterRoomId(e.target.value ? Number(e.target.value) : "")}
                      className="bg-white border border-slate-300 rounded-xl px-3 py-1.5 text-xs font-bold text-[#1e2432] shadow-sm max-w-[340px] truncate"
                    >
                      <option value="">All Rooms / Labs</option>
                      {rooms.map((r) => {
                        const count = entries.filter((e) => e.room_id === r.id).length;
                        return (
                          <option key={r.id} value={r.id}>
                            {r.code} — {r.name} ({r.building}) • {count} {count === 1 ? "class" : "classes"}
                          </option>
                        );
                      })}
                    </select>
                  </div>
                )}

                {filterMode === "faculty" && (
                  <div className="flex items-center gap-2">
                    <span className="text-[11px] font-bold text-slate-500 hidden sm:inline">Select Instructor:</span>
                    <select
                      value={filterFacultyId}
                      onChange={(e) => setFilterFacultyId(e.target.value ? Number(e.target.value) : "")}
                      className="bg-white border border-slate-300 rounded-xl px-3 py-1.5 text-xs font-bold text-[#1e2432] shadow-sm max-w-[340px] truncate"
                    >
                      <option value="">All Instructors</option>
                      {usersList.map((u) => {
                        const count = entries.filter((e) => e.faculty_id === u.id).length;
                        return (
                          <option key={u.id} value={u.id}>
                            {formatFacultyOption(u)} • {count} {count === 1 ? "class" : "classes"}
                          </option>
                        );
                      })}
                    </select>
                  </div>
                )}
              </div>
            </div>

            {/* Quick Status / Indicator Banner */}
            <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-200/80 text-xs">
              <div className="flex items-center gap-2">
                <span className="w-2 h-2 rounded-full bg-emerald-500 inline-block animate-pulse"></span>
                <span className="font-extrabold text-[#1e2432]">
                  {filterMode === "section" && (
                    filterSectionId
                      ? `Showing Schedule for: ${sections.find((s) => s.id === Number(filterSectionId))?.name || "Section"} (${sections.find((s) => s.id === Number(filterSectionId))?.code || ""})`
                      : "Showing Schedule for: All Classes / Sections"
                  )}
                  {filterMode === "faculty" && (() => {
                    const selectedFac = usersList.find((u) => u.id === Number(filterFacultyId));
                    return selectedFac
                      ? `Showing Schedule for: ${formatFacultyOption(selectedFac)}`
                      : "Showing Schedule for: All Teachers";
                  })()}
                  {filterMode === "room" && (
                    filterRoomId
                      ? `Showing Room Schedule: ${rooms.find((r) => r.id === Number(filterRoomId))?.code} (${rooms.find((r) => r.id === Number(filterRoomId))?.name})`
                      : "Showing Schedule for: All Rooms"
                  )}
                  {filterMode === "my" && "Showing: Your Personal Weekly Schedule"}
                </span>
                <span className="text-slate-300">•</span>
                <span className="font-semibold text-[#423A8E] bg-[#423A8E]/10 px-2 py-0.5 rounded-full text-[11px]">
                  {term.includes("Odd") ? "Odd Semesters (Sem 1, 3, 5, 7 • Jul–Dec)" : term.includes("Even") ? "Even Semesters (Sem 2, 4, 6, 8 • Jan–Jun)" : term}
                </span>
              </div>

              <div className="flex items-center gap-2.5">
                <span className="font-bold text-slate-500 text-[11px]">
                  {visibleEntries.length} {visibleEntries.length === 1 ? "Slot" : "Slots"} Scheduled
                </span>
                {filterMode === "section" && filterSectionId && (
                  <button
                    type="button"
                    onClick={() => setFilterSectionId("")}
                    className="text-[11px] font-bold text-[#423A8E] hover:underline"
                  >
                    View All Classes
                  </button>
                )}
              </div>
            </div>
          </div>

          {periods.length === 0 ? (
            <div className="glass-panel p-8 rounded-3xl border border-slate-200 text-center space-y-3">
              <p className="text-sm font-bold text-slate-700">No bell schedule periods configured yet.</p>
              {canManageTimetable && (
                <button
                  onClick={handleSeedPeriods}
                  className="px-4 py-2 rounded-xl text-xs font-bold bg-[#423A8E] hover:bg-[#352e75] text-white"
                >
                  🌱 Seed {isSchoolMode ? "School Bell Schedule" : "College Hourly Schedule"}
                </button>
              )}
            </div>
          ) : (
            <div className="glass-panel rounded-3xl border border-slate-200 overflow-x-auto">
              <table className="w-full text-xs border-collapse min-w-[780px]">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200">
                    <th className="p-3 text-left font-bold text-slate-500 w-36">Period / Time</th>
                    {DAYS.map((day) => (
                      <th key={day} className="p-3 text-center font-extrabold text-[#423A8E] border-l border-slate-200">
                        {day}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {periods.map((p) => (
                    <tr key={p.id} className={p.is_break ? "bg-white" : "hover:bg-slate-50"}>
                      <td className="p-3 align-top">
                        <p className="font-extrabold text-[#1e2432]">{p.label}</p>
                        <p className="text-[10px] font-mono text-slate-500">{p.start_time} – {p.end_time}</p>
                      </td>
                      {p.is_break ? (
                        <td colSpan={6} className="p-2 text-center text-[11px] font-bold uppercase tracking-widest text-amber-700/80 border-l border-slate-200">
                          ☕ {p.label}
                        </td>
                      ) : (
                        DAYS.map((day) => {
                          const cellItems = visibleEntries.filter(
                            (e) => e.day_of_week === day && e.period_number === p.period_number
                          );
                          return (
                            <td key={day} className="p-2 align-top border-l border-slate-200 min-w-[125px]">
                              {cellItems.length === 0 ? (
                                <span className="block text-center text-slate-700 py-3">—</span>
                              ) : (
                                <div className="space-y-1.5">
                                  {cellItems.map((item) => {
                                    const facMeta = [item.faculty_designation, item.department_code || item.department_name]
                                      .filter(Boolean)
                                      .join(" • ");
                                    return (
                                      <div
                                        key={item.id}
                                        className="p-2.5 rounded-xl bg-[#423A8E]/10 border border-[#423A8E]/30 space-y-1 relative group"
                                        title={`${item.course_code} — ${item.course_title}\nFaculty: ${item.faculty_name || "Unassigned"}${facMeta ? ` (${facMeta})` : ""}${item.faculty_phone ? `\nPhone: ${item.faculty_phone}` : ""}${item.room_code ? `\nRoom: ${item.room_code}${item.room_name ? ` (${item.room_name})` : ""}` : ""}`}
                                      >
                                        <div className="flex items-center justify-between gap-1">
                                          <div className="flex items-center gap-1.5 min-w-0">
                                            <span className="font-mono font-extrabold text-[#423A8E] text-[11px]">
                                              {item.course_code}
                                            </span>
                                            {item.slot_type && (
                                              <span className="px-1.5 py-0.2 rounded text-[8.5px] font-bold uppercase bg-white/80 text-[#423A8E] border border-[#423A8E]/20">
                                                {item.slot_type}
                                              </span>
                                            )}
                                          </div>
                                          {canManageTimetable && (
                                            <button
                                              onClick={async () => {
                                                await api.deleteTimetableEntry(item.id);
                                                await loadAll();
                                              }}
                                              className="opacity-0 group-hover:opacity-100 text-[#DC3545] text-[10px] font-bold print:hidden"
                                              title="Remove slot"
                                            >
                                              ✕
                                            </button>
                                          )}
                                        </div>
                                        <p className="text-[11px] font-bold text-[#1e2432] line-clamp-1">{item.course_title}</p>
                                        <p className="text-[10px] font-medium text-slate-600 truncate">
                                          {item.section_name || item.section_code}
                                          {item.room_code ? ` • Room ${item.room_code}` : ""}
                                        </p>
                                        <div className="pt-1 mt-0.5 border-t border-[#423A8E]/15 space-y-0.5">
                                          <p className="text-[10px] font-bold text-[#1e2432] truncate">
                                            👨‍🏫 {item.faculty_name || item.faculty_email || "Faculty Unassigned"}
                                          </p>
                                          {(facMeta || item.faculty_email) && (
                                            <p className="text-[9px] text-[#423A8E] truncate">
                                              {facMeta || item.faculty_email}
                                            </p>
                                          )}
                                        </div>
                                      </div>
                                    );
                                  })}
                                </div>
                              )}
                            </td>
                          );
                        })
                      )}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* TAB 2: COURSE REGISTRATION */}
      {activeTab === "registrations" && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            {/* Left Forms */}
            <div className="lg:col-span-5 space-y-5">
              {/* Student / Staff Register Form */}
              <form onSubmit={handleRegisterStudent} className="glass-panel p-5 rounded-3xl border border-slate-200 space-y-3">
                <h3 className="text-sm font-bold text-[#1e2432] uppercase tracking-wider">
                  {canSelfRegister && !canManageTimetable ? "Register Elective Course" : "Register Student for Course"}
                </h3>
                {canManageTimetable && (
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">Student</label>
                    <select
                      required
                      value={regStudentId}
                      onChange={(e) => setRegStudentId(e.target.value ? Number(e.target.value) : "")}
                      className="w-full px-3 py-2 rounded-xl bg-slate-50 border border-slate-300 text-xs text-[#1e2432]"
                    >
                      <option value="">-- Choose Student --</option>
                      {studentsList.map((st) => (
                        <option key={st.id} value={st.id}>{st.roll_no} — {st.name}</option>
                      ))}
                    </select>
                  </div>
                )}
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">{terms.course || "Course"}</label>
                  <select
                    required
                    value={regCourseId}
                    onChange={(e) => setRegCourseId(e.target.value ? Number(e.target.value) : "")}
                    className="w-full px-3 py-2 rounded-xl bg-slate-50 border border-slate-300 text-xs text-[#1e2432]"
                  >
                    <option value="">-- Choose Course --</option>
                    {courses.map((c) => (
                      <option key={c.id} value={c.id}>{c.code} — {c.title} ({c.credits} Cr)</option>
                    ))}
                  </select>
                </div>
                <button type="submit" className="w-full py-2.5 rounded-xl text-xs font-bold bg-[#423A8E] hover:bg-[#352e75] text-white">
                  ✓ Submit Registration
                </button>
              </form>

              {canManageTimetable && (
                <>
                  {/* Window Config */}
                  <form onSubmit={handleSaveWindow} className="glass-panel p-5 rounded-3xl border border-slate-200 space-y-3">
                    <h3 className="text-sm font-bold text-[#1e2432] uppercase tracking-wider">Registration Window &amp; Credit Limits</h3>
                    <div className="grid grid-cols-2 gap-3">
                      <div>
                        <label className="block text-xs font-semibold text-slate-700 mb-1">{terms.regulation || "Regulation"}</label>
                        <select value={winRegId} onChange={(e) => setWinRegId(Number(e.target.value))} className="w-full px-3 py-2 rounded-xl bg-slate-50 border border-slate-300 text-xs text-[#1e2432]">
                          {regulations.map((r) => <option key={r.id} value={r.id}>{r.code}</option>)}
                        </select>
                      </div>
                      <div>
                        <label className="block text-xs font-semibold text-slate-700 mb-1">Mode</label>
                        <select value={winMode} onChange={(e) => setWinMode(e.target.value)} className="w-full px-3 py-2 rounded-xl bg-slate-50 border border-slate-300 text-xs text-[#1e2432]">
                          <option value="CBCS_ELECTIVE">CBCS Electives (Credit Cap)</option>
                          <option value="FIXED_CLASS">Fixed Class / Cohort</option>
                        </select>
                      </div>
                      <div>
                        <label className="block text-xs font-semibold text-slate-700 mb-1">Min Credits</label>
                        <input type="number" value={winMinCr} onChange={(e) => setWinMinCr(Number(e.target.value))} className="w-full px-3 py-2 rounded-xl bg-slate-50 border border-slate-300 text-xs text-[#1e2432]" />
                      </div>
                      <div>
                        <label className="block text-xs font-semibold text-slate-700 mb-1">Max Credits</label>
                        <input type="number" value={winMaxCr} onChange={(e) => setWinMaxCr(Number(e.target.value))} className="w-full px-3 py-2 rounded-xl bg-slate-50 border border-slate-300 text-xs text-[#1e2432]" />
                      </div>
                    </div>
                    <label className="flex items-center gap-2 text-xs text-slate-800">
                      <input type="checkbox" checked={winOpen} onChange={(e) => setWinOpen(e.target.checked)} className="accent-emerald-500" />
                      <span>Window Open for Registration</span>
                    </label>
                    <button type="submit" className="w-full py-2 rounded-xl text-xs font-bold bg-[#423A8E] hover:bg-[#352e75] text-white">
                      Save Registration Window
                    </button>
                  </form>

                  {/* Seat Quota & Prerequisite */}
                  <form onSubmit={handleSaveQuota} className="glass-panel p-5 rounded-3xl border border-slate-200 space-y-3">
                    <h3 className="text-sm font-bold text-[#1e2432] uppercase tracking-wider">Seat Quotas &amp; Prerequisites</h3>
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">Course</label>
                      <select value={quotaCourseId} onChange={(e) => setQuotaCourseId(Number(e.target.value))} className="w-full px-3 py-2 rounded-xl bg-slate-50 border border-slate-300 text-xs text-[#1e2432]">
                        {courses.map((c) => <option key={c.id} value={c.id}>{c.code} — {c.title}</option>)}
                      </select>
                    </div>
                    <div className="grid grid-cols-2 gap-3">
                      <div>
                        <label className="block text-xs font-semibold text-slate-700 mb-1">Max Seats</label>
                        <input type="number" min={1} value={quotaMaxSeats} onChange={(e) => setQuotaMaxSeats(Number(e.target.value))} className="w-full px-3 py-2 rounded-xl bg-slate-50 border border-slate-300 text-xs text-[#1e2432]" />
                      </div>
                      <div>
                        <label className="block text-xs font-semibold text-slate-700 mb-1">Prerequisite Course</label>
                        <select value={quotaPrereqId} onChange={(e) => setQuotaPrereqId(e.target.value ? Number(e.target.value) : "")} className="w-full px-3 py-2 rounded-xl bg-slate-50 border border-slate-300 text-xs text-[#1e2432]">
                          <option value="">None</option>
                          {courses.map((c) => <option key={c.id} value={c.id}>{c.code}</option>)}
                        </select>
                      </div>
                    </div>
                    <label className="flex items-center gap-2 text-xs text-slate-800">
                      <input type="checkbox" checked={quotaIsElective} onChange={(e) => setQuotaIsElective(e.target.checked)} className="accent-indigo-500" />
                      <span>Mark as Elective Course</span>
                    </label>
                    <button type="submit" className="w-full py-2 rounded-xl text-xs font-bold bg-slate-100 hover:bg-slate-200 text-[#423A8E] border border-slate-300">
                      Save Quota &amp; Rule
                    </button>
                  </form>
                </>
              )}
            </div>

            {/* Right Lists */}
            <div className="lg:col-span-7 space-y-5">
              {canManageTimetable && (
                <form onSubmit={handleFixedBulkAssign} className="glass-panel p-5 rounded-3xl border border-emerald-500/25 bg-[#198754]/10 space-y-3">
                  <h3 className="text-sm font-bold text-[#198754] uppercase tracking-wider">
                    ⚡ Quick Fixed-Class / Core Bulk Assignment ({isSchoolMode ? "Class Subjects" : "Core Semester"})
                  </h3>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <p className="text-[11px] font-bold text-slate-500 mb-1">Select Students ({bulkStudentIds.length})</p>
                      <div className="max-h-32 overflow-y-auto p-2 rounded-xl bg-white border border-slate-200 space-y-1">
                        {studentsList.map((st) => (
                          <label key={st.id} className="flex items-center gap-2 text-xs cursor-pointer">
                            <input
                              type="checkbox"
                              checked={bulkStudentIds.includes(st.id)}
                              onChange={() =>
                                setBulkStudentIds((prev) =>
                                  prev.includes(st.id) ? prev.filter((x) => x !== st.id) : [...prev, st.id]
                                )
                              }
                            />
                            <span className="truncate">{st.roll_no} — {st.name}</span>
                          </label>
                        ))}
                      </div>
                    </div>
                    <div>
                      <p className="text-[11px] font-bold text-slate-500 mb-1">Select Mandatory Subjects ({bulkCourseIds.length})</p>
                      <div className="max-h-32 overflow-y-auto p-2 rounded-xl bg-white border border-slate-200 space-y-1">
                        {courses.map((c) => (
                          <label key={c.id} className="flex items-center gap-2 text-xs cursor-pointer">
                            <input
                              type="checkbox"
                              checked={bulkCourseIds.includes(c.id)}
                              onChange={() =>
                                setBulkCourseIds((prev) =>
                                  prev.includes(c.id) ? prev.filter((x) => x !== c.id) : [...prev, c.id]
                                )
                              }
                            />
                            <span className="truncate">{c.code} — {c.title}</span>
                          </label>
                        ))}
                      </div>
                    </div>
                  </div>
                  <button type="submit" className="px-4 py-2 rounded-xl text-xs font-bold bg-[#198754] hover:bg-[#157347] text-white">
                    Assign Selected Subjects to Students
                  </button>
                </form>
              )}

              {/* Course Quotas Summary */}
              {quotas.length > 0 && (
                <div className="glass-panel p-5 rounded-3xl border border-slate-200 space-y-3">
                  <h3 className="text-sm font-bold text-[#1e2432] uppercase tracking-wider">Seat Availability ({term})</h3>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    {quotas.map((q) => (
                      <div key={q.id} className="p-3 rounded-2xl bg-slate-50 border border-slate-200 text-xs flex items-center justify-between">
                        <div>
                          <p className="font-bold text-[#1e2432]">{q.course_code} — {q.course_title}</p>
                          <p className="text-[10px] text-slate-500">
                            {q.is_elective ? "Elective" : "Core"} {q.prerequisite_code ? `• Prereq: ${q.prerequisite_code}` : ""}
                          </p>
                        </div>
                        <span className={`px-2 py-0.5 rounded-full font-mono text-[11px] font-bold ${q.enrolled_count >= q.max_seats ? "bg-[#DC3545]/10 text-[#DC3545]" : "bg-[#198754]/10 text-[#198754]"}`}>
                          {q.enrolled_count}/{q.max_seats}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Registration Requests Table */}
              <div className="glass-panel p-5 rounded-3xl border border-slate-200 space-y-3">
                <h3 className="text-sm font-bold text-[#1e2432] uppercase tracking-wider">Course Registration Records ({regRequests.length})</h3>
                <div className="space-y-2 max-h-72 overflow-y-auto pr-1">
                  {regRequests.length === 0 ? (
                    <p className="text-xs text-slate-500 italic">No registrations recorded for {term} yet.</p>
                  ) : (
                    regRequests.map((r) => (
                      <div key={r.id} className="p-3 rounded-2xl bg-slate-50 border border-slate-200 flex items-center justify-between gap-2 text-xs">
                        <div>
                          <p className="font-bold text-[#1e2432]">{r.roll_no} {r.student_name} → <span className="text-[#423A8E]">{r.course_code}</span> ({r.credits} Cr)</p>
                          {r.remarks && <p className="text-[10px] text-slate-500">{r.remarks}</p>}
                        </div>
                        <div className="flex items-center gap-2 shrink-0">
                          <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${r.status === "APPROVED" ? "bg-[#198754]/10 text-[#198754]" : r.status === "WAITLISTED" ? "bg-amber-500/20 text-amber-700" : "bg-slate-100 text-slate-500"}`}>
                            {r.status}
                          </span>
                          {canManageTimetable && r.status !== "APPROVED" && (
                            <button
                              onClick={async () => {
                                await api.updateRegistrationRequestStatus(r.id, "APPROVED");
                                await loadAll();
                              }}
                              className="px-2 py-1 rounded-lg bg-[#198754]/10 text-[#198754] text-[10px] font-bold"
                            >
                              Approve
                            </button>
                          )}
                          {canManageTimetable && r.status === "APPROVED" && (
                            <button
                              onClick={async () => {
                                await api.updateRegistrationRequestStatus(r.id, "DROPPED");
                                await loadAll();
                              }}
                              className="px-2 py-1 rounded-lg bg-[#DC3545]/10 text-[#DC3545] text-[10px] font-bold"
                            >
                              Drop
                            </button>
                          )}
                        </div>
                      </div>
                    ))
                  )}
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* TAB 3: SECTIONS */}
      {activeTab === "sections" && canManageTimetable && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <form onSubmit={handleCreateSection} className="lg:col-span-4 glass-panel p-5 rounded-3xl border border-slate-200 space-y-3 h-fit">
            <h3 className="text-sm font-bold text-[#1e2432] uppercase tracking-wider">Create Class / Academic Section</h3>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">{terms.regulation || "Curriculum"}</label>
              <select required value={newSecRegId} onChange={(e) => setNewSecRegId(Number(e.target.value))} className="w-full px-3 py-2 rounded-xl bg-slate-50 border border-slate-300 text-xs text-[#1e2432]">
                {regulations.map((r) => <option key={r.id} value={r.id}>{r.code}</option>)}
              </select>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Section Code</label>
                <input required placeholder="e.g. CSE-3A or 10-A" value={newSecCode} onChange={(e) => setNewSecCode(e.target.value)} className="w-full px-3 py-2 rounded-xl bg-slate-50 border border-slate-300 text-xs text-[#1e2432] font-mono uppercase" />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">{terms.semester || "Sem / Grade"}</label>
                <input type="number" min={1} max={12} value={newSecSem} onChange={(e) => setNewSecSem(Number(e.target.value))} className="w-full px-3 py-2 rounded-xl bg-slate-50 border border-slate-300 text-xs text-[#1e2432]" />
              </div>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Display Name</label>
              <input required placeholder="e.g. Grade 10 Section A" value={newSecName} onChange={(e) => setNewSecName(e.target.value)} className="w-full px-3 py-2 rounded-xl bg-slate-50 border border-slate-300 text-xs text-[#1e2432]" />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Default Homeroom (Optional)</label>
              <select value={newSecRoomId} onChange={(e) => setNewSecRoomId(e.target.value ? Number(e.target.value) : "")} className="w-full px-3 py-2 rounded-xl bg-slate-50 border border-slate-300 text-xs text-[#1e2432]">
                <option value="">None</option>
                {rooms.map((r) => <option key={r.id} value={r.id}>{r.code} — {r.name}</option>)}
              </select>
            </div>
            <button type="submit" className="w-full py-2.5 rounded-xl text-xs font-bold bg-[#423A8E] hover:bg-[#352e75] text-white">
              + Add Section
            </button>
          </form>

          <div className="lg:col-span-8 glass-panel p-5 rounded-3xl border border-slate-200 space-y-3">
            <h3 className="text-sm font-bold text-[#1e2432] uppercase tracking-wider">Registered Sections ({term})</h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {sections.map((s) => (
                <div key={s.id} className="p-4 rounded-2xl bg-slate-50 border border-slate-200 flex items-center justify-between text-xs">
                  <div>
                    <p className="font-mono font-extrabold text-[#423A8E]">{s.code}</p>
                    <p className="font-bold text-[#1e2432]">{s.name}</p>
                    <p className="text-[10px] text-slate-500">{s.regulation_code} • {terms.semester || "Sem"} {s.semester} {s.homeroom_code ? `• Room ${s.homeroom_code}` : ""}</p>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      onClick={() => {
                        setAutoSectionId(s.id);
                        openAutoGenModal();
                      }}
                      className="px-2.5 py-1.5 rounded-xl bg-[#423A8E]/10 text-[#423A8E] font-bold"
                    >
                      Auto-Schedule
                    </button>
                    <button
                      onClick={async () => {
                        await api.deleteTimetableSection(s.id);
                        await loadAll();
                      }}
                      className="px-2 py-1.5 rounded-xl bg-slate-100 text-[#DC3545] font-bold"
                    >
                      ✕
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* TAB 4: BELL SCHEDULE & ROOMS */}
      {activeTab === "setup" && canManageTimetable && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {/* Rooms */}
          <div className="glass-panel p-6 rounded-3xl border border-slate-200 space-y-4">
            <h3 className="text-sm font-bold text-[#1e2432] uppercase tracking-wider">Campus Classrooms &amp; Labs</h3>
            <form onSubmit={handleCreateRoom} className="grid grid-cols-2 gap-2.5">
              <input required placeholder="Code (e.g. LH-101)" value={newRoomCode} onChange={(e) => setNewRoomCode(e.target.value)} className="px-3 py-2 rounded-xl bg-slate-50 border border-slate-300 text-xs text-[#1e2432] font-mono uppercase" />
              <input required placeholder="Room Name" value={newRoomName} onChange={(e) => setNewRoomName(e.target.value)} className="px-3 py-2 rounded-xl bg-slate-50 border border-slate-300 text-xs text-[#1e2432]" />
              <input type="number" min={1} value={newRoomCap} onChange={(e) => setNewRoomCap(Number(e.target.value))} placeholder="Capacity" className="px-3 py-2 rounded-xl bg-slate-50 border border-slate-300 text-xs text-[#1e2432]" />
              <select value={newRoomType} onChange={(e) => setNewRoomType(e.target.value)} className="px-3 py-2 rounded-xl bg-slate-50 border border-slate-300 text-xs text-[#1e2432]">
                <option value="LECTURE">Lecture Hall</option>
                <option value="LAB">Laboratory</option>
                <option value="HOMEROOM">Homeroom</option>
                <option value="SMART_CLASS">Smart Classroom</option>
              </select>
              <button type="submit" className="col-span-2 py-2 rounded-xl text-xs font-bold bg-[#423A8E] hover:bg-[#352e75] text-white">
                + Add Classroom / Lab
              </button>
            </form>
            <div className="space-y-2 max-h-72 overflow-y-auto">
              {rooms.map((r) => (
                <div key={r.id} className="p-3 rounded-xl bg-slate-50 border border-slate-200 flex items-center justify-between text-xs">
                  <span><strong className="text-[#423A8E] font-mono">{r.code}</strong> — {r.name} ({r.capacity} seats, {r.room_type})</span>
                  <button onClick={async () => { await api.deleteTimetableRoom(r.id); await loadAll(); }} className="text-[#DC3545] font-bold">✕</button>
                </div>
              ))}
            </div>
          </div>

          {/* Bell Schedule */}
          <div className="glass-panel p-6 rounded-3xl border border-slate-200 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-[#1e2432] uppercase tracking-wider">Daily Bell / Period Schedule</h3>
              <button onClick={handleSeedPeriods} className="px-3 py-1 rounded-xl text-xs font-bold bg-[#198754]/10 text-[#198754] border border-[#198754]/30">
                🌱 Seed Defaults
              </button>
            </div>
            <form onSubmit={handleCreatePeriod} className="grid grid-cols-2 gap-2.5">
              <input type="number" min={1} max={15} value={newPerNum} onChange={(e) => setNewPerNum(Number(e.target.value))} placeholder="Period #" className="px-3 py-2 rounded-xl bg-slate-50 border border-slate-300 text-xs text-[#1e2432]" />
              <input required placeholder="Label (e.g. Period 1)" value={newPerLabel} onChange={(e) => setNewPerLabel(e.target.value)} className="px-3 py-2 rounded-xl bg-slate-50 border border-slate-300 text-xs text-[#1e2432]" />
              <input required placeholder="Start (09:00)" value={newPerStart} onChange={(e) => setNewPerStart(e.target.value)} className="px-3 py-2 rounded-xl bg-slate-50 border border-slate-300 text-xs text-[#1e2432]" />
              <input required placeholder="End (09:50)" value={newPerEnd} onChange={(e) => setNewPerEnd(e.target.value)} className="px-3 py-2 rounded-xl bg-slate-50 border border-slate-300 text-xs text-[#1e2432]" />
              <label className="col-span-2 flex items-center gap-2 text-xs text-slate-700">
                <input type="checkbox" checked={newPerBreak} onChange={(e) => setNewPerBreak(e.target.checked)} className="accent-amber-500" />
                <span>Mark as Recess / Lunch Break (excluded from teaching slots)</span>
              </label>
              <button type="submit" className="col-span-2 py-2 rounded-xl text-xs font-bold bg-[#423A8E] hover:bg-[#352e75] text-white">
                Save Bell Slot
              </button>
            </form>
            <div className="space-y-1.5 max-h-60 overflow-y-auto">
              {periods.map((p) => (
                <div key={p.id} className="p-2.5 rounded-xl bg-slate-50 border border-slate-200 flex items-center justify-between text-xs">
                  <span>
                    <strong className="text-[#1e2432]">#{p.period_number} {p.label}</strong> ({p.start_time} – {p.end_time}) {p.is_break ? "☕ BREAK" : ""}
                  </span>
                  <button onClick={async () => { await api.deleteTimetablePeriod(p.id); await loadAll(); }} className="text-[#DC3545] font-bold">✕</button>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* MODAL: ADD MANUAL TIMETABLE SLOT */}
      {isSlotModalOpen && (
        <div className="fixed inset-0 bg-slate-50 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="glass-panel max-w-md w-full p-6 rounded-3xl border border-slate-200 space-y-4">
            <div className="flex items-center justify-between border-b border-slate-200 pb-3">
              <h3 className="text-base font-bold text-[#1e2432]">Add Clash-Checked Timetable Slot</h3>
              <button onClick={() => setIsSlotModalOpen(false)} className="text-slate-500 hover:text-[#1e2432] font-bold">✕</button>
            </div>
            {slotError && (
              <div className="p-3 rounded-xl bg-[#DC3545]/10 border border-[#DC3545]/30 text-[#DC3545] text-xs font-bold">
                ⚠️ {slotError}
              </div>
            )}
            <form onSubmit={handleSaveSlot} className="space-y-3 text-xs">
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Section</label>
                <select required value={slotSectionId} onChange={(e) => setSlotSectionId(Number(e.target.value))} className="w-full px-3 py-2 rounded-xl bg-slate-50 border border-slate-300 text-[#1e2432]">
                  <option value="">-- Choose Section --</option>
                  {sections.map((s) => <option key={s.id} value={s.id}>{s.code} — {s.name}</option>)}
                </select>
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">{terms.course || "Course"}</label>
                <select required value={slotCourseId} onChange={(e) => setSlotCourseId(Number(e.target.value))} className="w-full px-3 py-2 rounded-xl bg-slate-50 border border-slate-300 text-[#1e2432]">
                  {courses.map((c) => <option key={c.id} value={c.id}>{c.code} — {c.title}</option>)}
                </select>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Day</label>
                  <select value={slotDay} onChange={(e) => setSlotDay(e.target.value)} className="w-full px-3 py-2 rounded-xl bg-slate-50 border border-slate-300 text-[#1e2432]">
                    {DAYS.map((d) => <option key={d} value={d}>{d}</option>)}
                  </select>
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Period</label>
                  <select value={slotPeriod} onChange={(e) => setSlotPeriod(Number(e.target.value))} className="w-full px-3 py-2 rounded-xl bg-slate-50 border border-slate-300 text-[#1e2432]">
                    {periods.filter((p) => !p.is_break).map((p) => <option key={p.id} value={p.period_number}>{p.label} ({p.start_time})</option>)}
                  </select>
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">{terms.faculty || "Teacher"} (Optional)</label>
                  <select value={slotFacultyId} onChange={(e) => setSlotFacultyId(e.target.value ? Number(e.target.value) : "")} className="w-full px-3 py-2 rounded-xl bg-slate-50 border border-slate-300 text-[#1e2432]">
                    <option value="">Unassigned</option>
                    {usersList.map((u) => (
                      <option key={u.id} value={u.id}>{formatFacultyOption(u)}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Room (Optional)</label>
                  <select value={slotRoomId} onChange={(e) => setSlotRoomId(e.target.value ? Number(e.target.value) : "")} className="w-full px-3 py-2 rounded-xl bg-slate-50 border border-slate-300 text-[#1e2432]">
                    <option value="">Unassigned</option>
                    {rooms.map((r) => <option key={r.id} value={r.id}>{r.code}</option>)}
                  </select>
                </div>
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Slot Type</label>
                <select value={slotType} onChange={(e) => setSlotType(e.target.value)} className="w-full px-3 py-2 rounded-xl bg-slate-50 border border-slate-300 text-[#1e2432]">
                  <option value="LECTURE">LECTURE</option>
                  <option value="LAB">LAB</option>
                  <option value="TUTORIAL">TUTORIAL</option>
                  <option value="ACTIVITY">ACTIVITY</option>
                </select>
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button type="button" onClick={() => setIsSlotModalOpen(false)} className="px-4 py-2 rounded-xl bg-slate-100 text-slate-700">Cancel</button>
                <button type="submit" disabled={savingSlot} className="px-5 py-2 rounded-xl bg-[#198754] text-white font-bold">
                  {savingSlot ? "Checking Clashes..." : "Save Slot"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL: AUTO-GENERATE CLASH-FREE TIMETABLE */}
      {isAutoModalOpen && (
        <div className="fixed inset-0 bg-slate-50 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="glass-panel max-w-2xl w-full p-6 rounded-3xl border border-slate-200 space-y-4 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between border-b border-slate-200 pb-3">
              <h3 className="text-base font-bold text-[#1e2432]">🤖 Automated Clash-Free Timetable Generator</h3>
              <button onClick={() => setIsAutoModalOpen(false)} className="text-slate-500 hover:text-[#1e2432] font-bold">✕</button>
            </div>
            <form onSubmit={handleAutoGenerate} className="space-y-4 text-xs">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Target Section</label>
                  <select required value={autoSectionId} onChange={(e) => setAutoSectionId(Number(e.target.value))} className="w-full px-3 py-2 rounded-xl bg-slate-50 border border-slate-300 text-[#1e2432]">
                    {sections.map((s) => <option key={s.id} value={s.id}>{s.code} — {s.name}</option>)}
                  </select>
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Working Days</label>
                  <div className="flex flex-wrap gap-1.5 pt-1">
                    {DAYS.map((d) => (
                      <button
                        type="button"
                        key={d}
                        onClick={() => setAutoDays((prev) => prev.includes(d) ? prev.filter((x) => x !== d) : [...prev, d])}
                        className={`px-2 py-1 rounded-lg font-bold ${autoDays.includes(d) ? "bg-[#423A8E] text-white" : "bg-slate-100 text-slate-500"}`}
                      >
                        {d}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              <div className="space-y-2">
                <p className="font-bold text-slate-700">Configure Weekly Hours, Teachers &amp; Rooms:</p>
                <div className="space-y-2 max-h-64 overflow-y-auto pr-1">
                  {Object.entries(autoSpecs).map(([cidStr, cfg]) => {
                    const crs = courses.find((c) => c.id === Number(cidStr));
                    if (!crs) return null;
                    return (
                      <div key={cidStr} className="p-2.5 rounded-xl bg-slate-50 border border-slate-200 grid grid-cols-1 sm:grid-cols-12 gap-2 items-center">
                        <label className="sm:col-span-4 flex items-center gap-2 font-bold text-[#1e2432] cursor-pointer">
                          <input
                            type="checkbox"
                            checked={cfg.enabled}
                            onChange={(e) => setAutoSpecs((prev) => ({ ...prev, [Number(cidStr)]: { ...cfg, enabled: e.target.checked } }))}
                          />
                          <span className="truncate">{crs.code} — {crs.title}</span>
                        </label>
                        <input
                          type="number"
                          min={1}
                          max={10}
                          value={cfg.hours}
                          onChange={(e) => setAutoSpecs((prev) => ({ ...prev, [Number(cidStr)]: { ...cfg, hours: Number(e.target.value) } }))}
                          className="sm:col-span-2 px-2 py-1 rounded-lg bg-white border border-slate-300 text-[#1e2432]"
                          title="Hours per week"
                        />
                        <select
                          value={cfg.faculty_id}
                          onChange={(e) => setAutoSpecs((prev) => ({ ...prev, [Number(cidStr)]: { ...cfg, faculty_id: e.target.value } }))}
                          className="sm:col-span-3 px-2 py-1 rounded-lg bg-white border border-slate-300 text-[#1e2432]"
                        >
                          <option value="">Any {terms.faculty || "Teacher"}</option>
                          {usersList.map((u) => (
                            <option key={u.id} value={u.id}>{formatFacultyOption(u)}</option>
                          ))}
                        </select>
                        <select
                          value={cfg.room_id}
                          onChange={(e) => setAutoSpecs((prev) => ({ ...prev, [Number(cidStr)]: { ...cfg, room_id: e.target.value } }))}
                          className="sm:col-span-3 px-2 py-1 rounded-lg bg-white border border-slate-300 text-[#1e2432]"
                        >
                          <option value="">Section Homeroom</option>
                          {rooms.map((r) => <option key={r.id} value={r.id}>{r.code}</option>)}
                        </select>
                      </div>
                    );
                  })}
                </div>
              </div>

              <label className="flex items-center gap-2 text-slate-700">
                <input type="checkbox" checked={autoClearExisting} onChange={(e) => setAutoClearExisting(e.target.checked)} className="accent-indigo-500" />
                <span>Clear existing slots for this section in {term} before generating</span>
              </label>

              <div className="flex justify-end gap-2 pt-2 border-t border-slate-200">
                <button type="button" onClick={() => setIsAutoModalOpen(false)} className="px-4 py-2 rounded-xl bg-slate-100 text-slate-700">Cancel</button>
                <button type="submit" disabled={autoGenerating} className="px-5 py-2 rounded-xl bg-gradient-to-r from-indigo-600 to-purple-600 text-white font-bold">
                  {autoGenerating ? "Generating..." : "🤖 Generate Conflict-Free Schedule"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

