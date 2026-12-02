"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { api, apiFetchRaw } from "@/lib/api";

type Student = {
  id: number;
  roll_no: string;
  name: string;
  email?: string;
  phone?: string;
  regulation_id: number;
  active_semester?: number | null;
  batch_year?: number | null;
  past_semesters?: number[];
  enrolled_course_ids?: number[];
  approval_status?: string;
};

type Regulation = {
  id: number;
  code: string;
  year: number;
  program_id: number;
};

type Program = {
  id: number;
  name: string;
  department_id: number;
};

type Course = {
  id: number;
  code: string;
  title: string;
  semester: number;
  regulation_id: number;
  credits?: number;
};

export default function StudentsPage() {
  const [students, setStudents] = useState<Student[]>([]);
  const [regulations, setRegulations] = useState<Regulation[]>([]);
  const [programs, setPrograms] = useState<Program[]>([]);
  const [courses, setCourses] = useState<Course[]>([]);
  
  // Filters & State
  const [academicYear, setAcademicYear] = useState("2026-2027");
  const [selectedProgramId, setSelectedProgramId] = useState<number | "">("");
  const [selectedSemesterFilter, setSelectedSemesterFilter] = useState<number | "" | "not_promoted">("");
  const [selectedBatchFilter, setSelectedBatchFilter] = useState<number | "">("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [toast, setToast] = useState("");

  // Multi-select & Bulk Enrollment States
  const [selectedStudentIds, setSelectedStudentIds] = useState<Set<number>>(new Set());
  const [isBulkEnrollModalOpen, setIsBulkEnrollModalOpen] = useState(false);
  const [bulkEnrollCourseId, setBulkEnrollCourseId] = useState<number | "">("");
  const [bulkEnrollTerm, setBulkEnrollTerm] = useState("2026-Odd");
  const [bulkEnrollBusy, setBulkEnrollBusy] = useState(false);

  // Create Student Modal State
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [rollNo, setRollNo] = useState("");
  const [studentName, setStudentName] = useState("");
  const [targetProgramId, setTargetProgramId] = useState<number | "">("");
  const [targetBatchYear, setTargetBatchYear] = useState<number | "">("");
  const [busy, setBusy] = useState(false);

  // Enrollment Modal State
  const [isEnrollModalOpen, setIsEnrollModalOpen] = useState(false);
  const [enrollStudentId, setEnrollStudentId] = useState<number | null>(null);
  const [enrollCourseId, setEnrollCourseId] = useState<number | "">("");
  const [enrollTerm, setEnrollTerm] = useState("2026-Odd");
  const [enrollBusy, setEnrollBusy] = useState(false);

  // View Student Details Modal State
  const [viewStudent, setViewStudent] = useState<Student | null>(null);

  // Bulk Promotion Modal State
  const [isBulkOpen, setIsBulkOpen] = useState(false);
  const [bulkProgramId, setBulkProgramId] = useState<number | "">("");
  const [bulkBatchYear, setBulkBatchYear] = useState<number | "">("");
  const [bulkTargetSemester, setBulkTargetSemester] = useState<number>(1);
  const [bulkTerm, setBulkTerm] = useState("2026-Odd");
  const [bulkBusy, setBulkBusy] = useState(false);

  // Bulk Student Import Modal State
  const [isBulkImportOpen, setIsBulkImportOpen] = useState(false);
  const [bulkImportProgramId, setBulkImportProgramId] = useState<number | "">("");
  const [bulkImportBatchYear, setBulkImportBatchYear] = useState<number | "">("");
  const [bulkCsvData, setBulkCsvData] = useState("");
  const [bulkImportBusy, setBulkImportBusy] = useState(false);

  // Phase 8B SIS Document Compliance Modal State
  const [isSisModalOpen, setIsSisModalOpen] = useState(false);
  const [sisSummary, setSisSummary] = useState<any>(null);
  const [sisRequirements, setSisRequirements] = useState<any[]>([]);
  const [sisBusy, setSisBusy] = useState(false);

  // 1-Click Student Portal Logins Modal State
  const [isPortalLoginsOpen, setIsPortalLoginsOpen] = useState(false);
  const [portalDefaultPassword, setPortalDefaultPassword] = useState("welcome123");
  const [portalEmailDomain, setPortalEmailDomain] = useState("");
  const [portalLoginsBusy, setPortalLoginsBusy] = useState(false);
  const [portalLoginsResult, setPortalLoginsResult] = useState<{
    created: number;
    linked: number;
    already_provisioned: number;
    skipped_count: number;
    default_email_domain: string;
    skipped: Array<{ roll_no: string; name: string; email: string; reason: string }>;
    credentials: Array<{ student_id: number; roll_no: string; name: string; email: string; status: string }>;
  } | null>(null);

  async function openSisDocsModal() {
    setIsSisModalOpen(true);
    setSisBusy(true);
    try {
      const [sum, reqs] = await Promise.all([
        api.getSisComplianceSummary().catch(() => null),
        api.listSisRequirements().catch(() => []),
      ]);
      setSisSummary(sum);
      setSisRequirements(Array.isArray(reqs) ? reqs : []);
    } finally {
      setSisBusy(false);
    }
  }

  async function handleProvisionStudentLogins(e: React.FormEvent) {
    e.preventDefault();
    setPortalLoginsBusy(true);
    setError(null);
    try {
      const ids = selectedStudentIds.size > 0 ? Array.from(selectedStudentIds) : undefined;
      const res = await api.provisionStudentLogins({
        student_ids: ids,
        default_password: portalDefaultPassword,
        email_domain: portalEmailDomain.trim() || undefined,
      });
      setPortalLoginsResult(res);
      setToast(
        `✓ Student portal logins ready: ${res.created} created, ${res.linked} linked, ${res.already_provisioned} already active.`
      );
      await loadInitialData();
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : "Failed to generate student logins");
    } finally {
      setPortalLoginsBusy(false);
    }
  }

  function downloadStudentCredentialsCsv() {
    if (!portalLoginsResult) return;
    const rows = [
      ["Roll No", "Student Name", "Login Email", "Initial Password (New Accounts)", "Status"],
      ...portalLoginsResult.credentials.map((c) => [
        c.roll_no,
        c.name,
        c.email,
        c.status === "CREATED" ? portalDefaultPassword : "(existing password kept)",
        c.status,
      ]),
    ];
    const csv = rows
      .map((r) => r.map((v) => `"${String(v).replace(/"/g, '""')}"`).join(","))
      .join("\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "campuspulse_student_logins.csv";
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  }

  useEffect(() => {
    loadInitialData();
    if (typeof window !== "undefined") {
      const initialYr = localStorage.getItem("obe_academic_year") || "2026-2027";
      const startYear = initialYr.split("-")[0].trim();
      setAcademicYear(initialYr);
      setEnrollTerm(`${startYear}-Odd`);
      setBulkEnrollTerm(`${startYear}-Odd`);
      setBulkTerm(`${startYear}-Odd`);
      
      const listener = () => {
        const yr = localStorage.getItem("obe_academic_year") || "2026-2027";
        const yrStart = yr.split("-")[0].trim();
        setAcademicYear(yr);
        setEnrollTerm(`${yrStart}-Odd`);
        setBulkEnrollTerm(`${yrStart}-Odd`);
        setBulkTerm(`${yrStart}-Odd`);
        loadInitialData();
      };
      window.addEventListener("academic_year_changed", listener);
      return () => window.removeEventListener("academic_year_changed", listener);
    }
  }, []);

  // Helper to calculate status for visual comparison
  const getCohortDisplayStatus = (batchYearVal: number | "", termVal: string, isTarget: boolean, targetSemVal?: number, actualSemVal?: number | null) => {
    if (!batchYearVal) return { label: "N/A", semester: "N/A" };
    
    let semesterNum = 1;
    if (isTarget && targetSemVal) {
      semesterNum = targetSemVal;
    } else if (!isTarget && actualSemVal) {
      semesterNum = actualSemVal;
    } else {
      const startYear = Number(termVal.split("-")[0].trim());
      const diffYears = startYear - Number(batchYearVal);
      if (diffYears < 0) return { label: "Not Admitted Yet", semester: "N/A" };
      const yearOfStudyTemp = diffYears + 1;
      const isOdd = termVal.endsWith("-Odd");
      semesterNum = isOdd ? (yearOfStudyTemp * 2 - 1) : (yearOfStudyTemp * 2);
    }

    const yearOfStudy = Math.ceil(semesterNum / 2);
    const suffix = ["th", "st", "nd", "rd", "th", "th", "th", "th", "th"][yearOfStudy] || "th";
    
    let semester = `Semester ${semesterNum}`;
    
    return {
      label: `${yearOfStudy}${suffix} Year`,
      semester: semester
    };
  };

  // Get all active semesters for the current selected program/batch cohort to show dynamic current semester
  const batchStudents = students.filter((s) => {
    const reg = regulations.find((r) => r.id === s.regulation_id);
    return reg && reg.program_id === Number(bulkProgramId) && (s.batch_year === Number(bulkBatchYear) || reg.year === Number(bulkBatchYear));
  });
  const activeSemesters = batchStudents
    .map((s) => s.active_semester)
    .filter((sem): sem is number => sem !== null && sem !== undefined);
  const batchCurrentSemester = activeSemesters.length > 0 ? Math.max(...activeSemesters) : null;

  const currentStatus = getCohortDisplayStatus(bulkBatchYear, `${academicYear.split("-")[0].trim()}-Odd`, false, undefined, batchCurrentSemester);
  const targetStatus = getCohortDisplayStatus(bulkBatchYear, bulkTerm, true, bulkTargetSemester);

  // Filter courses based on bulk promotion selections
  const bulkCourses = courses.filter((c) => {
    const matchingReg = regulations.find((r) => r.program_id === Number(bulkProgramId) && r.year === Number(bulkBatchYear));
    return matchingReg && c.regulation_id === matchingReg.id;
  });

  // Filter students based on selected semester and batch filters
  const displayedStudents = students.filter((s) => {
    const matchesSem = selectedSemesterFilter === ""
      ? true
      : selectedSemesterFilter === "not_promoted"
      ? (s.active_semester === null || s.active_semester === undefined)
      : s.active_semester === Number(selectedSemesterFilter);
    const matchesBatch = selectedBatchFilter === "" || s.batch_year === Number(selectedBatchFilter);
    return matchesSem && matchesBatch;
  });

  const activeBatchYears = Array.from(new Set(students.map((s) => s.batch_year).filter(Boolean))) as number[];
  activeBatchYears.sort((a, b) => b - a);

  // Get courses matching selected student's regulation
  const enrollCourses = courses.filter((c) => {
    if (!enrollStudentId) return false;
    const s = students.find((st) => st.id === enrollStudentId);
    return s && c.regulation_id === s.regulation_id;
  });

  const selectedStudentsList = students.filter((s) => selectedStudentIds.has(s.id));
  const selectedRegIds = Array.from(new Set(selectedStudentsList.map((s) => s.regulation_id)));
  const bulkEnrollCourses = courses.filter((c) => selectedRegIds.includes(c.regulation_id));

  async function fetchAllStudents(progsList: Program[]) {
    setLoading(true);
    try {
      const courseLists = await Promise.all(
        regulations.map((r) => api.listCourses(r.id).catch(() => []))
      );
      setCourses(courseLists.flat());

      const results = await Promise.all(
        progsList.map((p) =>
          apiFetchRaw(`/org/programs/${p.id}/active-roster`)
            .then((r) => (r.ok ? r.json() : []))
            .catch(() => [])
        )
      );
      const all: Student[] = results.flat();
      all.sort((a, b) => {
        const yearA = a.batch_year || 0;
        const yearB = b.batch_year || 0;
        if (yearB !== yearA) return yearB - yearA;
        return a.roll_no.localeCompare(b.roll_no);
      });
      setStudents(all);
    } catch (e) {
      setError(String(e));
    } finally {
      setLoading(false);
    }
  }

  async function loadInitialData() {
    setLoading(true);
    try {
      const activeYearStr = typeof window !== "undefined" ? (localStorage.getItem("obe_academic_year") || "2026-2027") : "2026-2027";
      const activeStartYear = Number(activeYearStr.split("-")[0].trim());

      const regs: Regulation[] = await api.listRegulations().catch(() => []);
      const progs: Program[] = await api.listPrograms().catch(() => []);
      setRegulations(regs);
      setPrograms(progs);
      
      if (progs.length > 0) {
        setSelectedProgramId(""); // Default to All Programs so all students show!
        setTargetProgramId(progs[0].id);
        setBulkProgramId(progs[0].id);
        setBulkImportProgramId(progs[0].id);
        
        // Find latest batch year for modal dropdowns
        const progRegs = regs.filter((r) => r.program_id === progs[0].id);
        const latestYear = progRegs.length > 0 ? Math.max(...progRegs.map(r => r.year)) : activeStartYear;
        setTargetBatchYear(latestYear);
        setBulkBatchYear(latestYear);
        setBulkImportBatchYear(latestYear);

        // Load all courses across all regulations
        const courseLists = await Promise.all(
          regs.map(r => api.listCourses(r.id).catch(() => []))
        );
        setCourses(courseLists.flat());

        // Fetch students active roster for all programs
        const results = await Promise.all(
          progs.map((p) =>
            apiFetchRaw(`/org/programs/${p.id}/active-roster`)
              .then((r) => (r.ok ? r.json() : []))
              .catch(() => [])
          )
        );
        const all: Student[] = results.flat();
        all.sort((a, b) => {
          const yearA = a.batch_year || 0;
          const yearB = b.batch_year || 0;
          if (yearB !== yearA) return yearB - yearA;
          return a.roll_no.localeCompare(b.roll_no);
        });
        setStudents(all);
      } else {
        setStudents([]);
        setCourses([]);
        setLoading(false);
      }
    } catch (e) {
      setError(String(e));
      setLoading(false);
    }
  }

  async function fetchStudentsForProgram(progId: number, regsList?: Regulation[]) {
    setLoading(true);
    try {
      const res = await apiFetchRaw(`/org/programs/${progId}/active-roster`);
      if (res.ok) {
        const data: Student[] = await res.json();
        data.sort((a, b) => {
          const yearA = a.batch_year || 0;
          const yearB = b.batch_year || 0;
          if (yearB !== yearA) return yearB - yearA;
          return a.roll_no.localeCompare(b.roll_no);
        });
        setStudents(data);
      } else {
        setStudents([]);
      }
    } catch (e) {
      setError(String(e));
    } finally {
      setLoading(false);
    }
  }

  async function handleProgramFilterChange(progId: number | "") {
    setSelectedProgramId(progId);
    setSelectedStudentIds(new Set());
    setSelectedBatchFilter("");
    if (progId !== "") {
      // Load courses for regulations of this specific program
      const activeRegs = regulations.filter((r) => r.program_id === Number(progId));
      const courseLists = await Promise.all(
        activeRegs.map(r => api.listCourses(r.id).catch(() => []))
      );
      setCourses(courseLists.flat());

      await fetchStudentsForProgram(Number(progId));
    } else {
      await fetchAllStudents(programs);
    }
  }

  async function handleBulkSelectionsChange(progId: number | "", yearVal: number | "") {
    setBulkProgramId(progId);
    setBulkBatchYear(yearVal);
    if (progId !== "" && yearVal !== "") {
      const reg = regulations.find((r) => r.program_id === Number(progId) && r.year === Number(yearVal));
      if (reg) {
        const crs = await api.listCourses(reg.id).catch(() => []);
        setCourses(crs);
      }
      // Auto-calculate the target term based on target semester and yearVal
      const targetYearOfStudy = Math.ceil(bulkTargetSemester / 2);
      const isOdd = bulkTargetSemester % 2 !== 0;
      const targetStartYear = Number(yearVal) + (targetYearOfStudy - 1);
      setBulkTerm(`${targetStartYear}-${isOdd ? "Odd" : "Even"}`);
    }
  }

  function handleBulkTargetSemesterChange(targetSem: number) {
    setBulkTargetSemester(targetSem);
    if (bulkBatchYear !== "") {
      const targetYearOfStudy = Math.ceil(targetSem / 2);
      const isOdd = targetSem % 2 !== 0;
      const targetStartYear = Number(bulkBatchYear) + (targetYearOfStudy - 1);
      setBulkTerm(`${targetStartYear}-${isOdd ? "Odd" : "Even"}`);
    }
  }

  async function handleCreateStudent(e: React.FormEvent) {
    e.preventDefault();
    if (!targetProgramId || !targetBatchYear) return;
    setBusy(true);
    setError(null);
    try {
      const matchingReg = regulations.find((r) => r.program_id === Number(targetProgramId) && r.year === Number(targetBatchYear));
      if (!matchingReg) {
        throw new Error("No active Regulation matches this Program and Admission Batch combo. Please create the regulation first.");
      }

      const res = await apiFetchRaw(`/regulations/${matchingReg.id}/students`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          roll_no: rollNo,
          name: studentName
        }),
      });
      if (!res.ok) throw new Error(await res.text());
      
      setRollNo("");
      setStudentName("");
      setIsModalOpen(false);
      setToast("Student profile registered successfully!");
      
      if (Number(targetProgramId) === Number(selectedProgramId)) {
        await fetchStudentsForProgram(Number(selectedProgramId));
      } else {
        setSelectedProgramId(Number(targetProgramId));
        await fetchStudentsForProgram(Number(targetProgramId));
      }
    } catch (e: any) {
      setError(e.message || String(e));
    } finally {
      setBusy(false);
    }
  }

  async function handleEnrollStudent(e: React.FormEvent) {
    e.preventDefault();
    if (!enrollStudentId || !enrollCourseId) return;
    setEnrollBusy(true);
    setError(null);
    try {
      const res = await apiFetchRaw(`/courses/${enrollCourseId}/enrollments`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          student_id: enrollStudentId,
          term: enrollTerm
        }),
      });
      if (!res.ok) throw new Error(await res.text());

      setIsEnrollModalOpen(false);
      setToast("✓ Enrolled successfully!");
    } catch (e: any) {
      setError(e.message || String(e));
    } finally {
      setEnrollBusy(false);
    }
  }

  function getYearAndSemLabel(semesterNum: number | null | undefined) {
    if (!semesterNum) return "Not Enrolled";
    const yearOfStudy = Math.ceil(semesterNum / 2);
    const suffixes = ["th", "st", "nd", "rd", "th", "th", "th", "th", "th"];
    const suffix = suffixes[yearOfStudy] || "th";
    return `${yearOfStudy}${suffix} Year (Semester ${semesterNum})`;
  }

  function formatTerm(termCode: string, targetSemester?: number) {
    if (!termCode) return "";
    const parts = termCode.split("-");
    if (parts.length !== 2) return termCode;
    const yearStart = Number(parts[0]);
    if (isNaN(yearStart)) return termCode;
    const isOdd = parts[1].toLowerCase() === "odd";
    
    let yearLabel = "";
    if (targetSemester) {
      const studyYear = Math.ceil(targetSemester / 2);
      const suffixes = ["th", "st", "nd", "rd", "th", "th", "th", "th", "th"];
      const suffix = suffixes[studyYear] || "th";
      yearLabel = `${studyYear}${suffix} Year — `;
    }
    return `${yearStart} - ${yearStart + 1} (${yearLabel}${isOdd ? "Odd Sem" : "Even Sem"})`;
  }

  async function handleBulkEnrollStudents(e: React.FormEvent) {
    e.preventDefault();
    if (selectedStudentIds.size === 0 || !bulkEnrollCourseId) return;
    setBulkEnrollBusy(true);
    setError(null);
    try {
      const res = await apiFetchRaw(`/courses/${bulkEnrollCourseId}/enrollments/bulk`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          student_ids: Array.from(selectedStudentIds),
          term: bulkEnrollTerm,
        }),
      });
      if (!res.ok) throw new Error(await res.text());

      const data = await res.json();
      setIsBulkEnrollModalOpen(false);
      setSelectedStudentIds(new Set());
      setBulkEnrollCourseId("");
      setToast(`✓ Successfully enrolled ${data.enrolled_count} students!`);
      await loadInitialData();
    } catch (e: any) {
      setError(e.message || String(e));
    } finally {
      setBulkEnrollBusy(false);
    }
  }

  async function handleBulkPromote(e: React.FormEvent) {
    e.preventDefault();
    if (!bulkProgramId || !bulkBatchYear || !bulkTargetSemester) return;
    setBulkBusy(true);
    setError(null);
    try {
      const res = await apiFetchRaw("/courses/enrollments/bulk-promote-program", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          program_id: Number(bulkProgramId),
          batch_year: Number(bulkBatchYear),
          target_semester: Number(bulkTargetSemester),
          term: bulkTerm,
        }),
      });
      if (!res.ok) throw new Error(await res.text());

      const data = await res.json();
      setIsBulkOpen(false);
      setToast(`✓ Successfully promoted batch! Enrolled ${data.students_count} students into all ${data.courses_count} semester courses (${data.enrollments_created} enrollments created).`);
    } catch (e: any) {
      setError(e.message || String(e));
    } finally {
      setBulkBusy(false);
    }
  }

  async function handleBulkImportStudents(e: React.FormEvent) {
    e.preventDefault();
    if (!bulkImportProgramId || !bulkImportBatchYear || !bulkCsvData.trim()) return;
    setBulkImportBusy(true);
    setError(null);
    try {
      const matchingReg = regulations.find((r) => r.program_id === Number(bulkImportProgramId) && r.year === Number(bulkImportBatchYear));
      if (!matchingReg) {
        throw new Error("No active Regulation matches this Program and Admission Batch combo. Please create the regulation first.");
      }

      const parsedList = [];
      const lines = bulkCsvData.split("\n");
      for (let i = 0; i < lines.length; i++) {
        const line = lines[i].trim();
        if (!line) continue;
        const parts = line.split(/[,;\t]/);
        const roll = parts[0]?.trim();
        const name = parts.slice(1).join(",").trim();
        if (roll && name) {
          parsedList.push({ roll_no: roll, name: name });
        }
      }

      if (parsedList.length === 0) {
        throw new Error("No valid student records found. Format should be: RollNumber, Student Name");
      }

      const res = await apiFetchRaw(`/regulations/${matchingReg.id}/students/bulk`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(parsedList),
      });
      if (!res.ok) throw new Error(await res.text());
      
      const importedStudents = await res.json();
      setToast(`✓ Successfully imported ${importedStudents.length} students!`);
      setBulkCsvData("");
      setIsBulkImportOpen(false);

      if (Number(bulkImportProgramId) === Number(selectedProgramId)) {
        await fetchStudentsForProgram(Number(selectedProgramId));
      } else {
        setSelectedProgramId(Number(bulkImportProgramId));
        await fetchStudentsForProgram(Number(bulkImportProgramId));
      }
    } catch (e: any) {
      setError(e.message || String(e));
    } finally {
      setBulkImportBusy(false);
    }
  }

  const currentAcademicStartYear = Number(academicYear.split("-")[0].trim());
  const batchYears = Array.from(new Set(regulations.map((r) => r.year)))
    .filter((year) => year <= currentAcademicStartYear)
    .sort((a, b) => b - a);

  return (
    <div className="min-h-screen bg-[#f4f6fa] text-slate-800 p-6 md:p-10 relative overflow-hidden space-y-8">
      {/* Ambient Glow */}
      <div className="glow-effect top-10 left-1/3 !bg-[radial-gradient(circle,rgba(168,85,247,0.18)_0%,rgba(0,0,0,0)_70%)]"></div>

      <div className="max-w-6xl mx-auto space-y-6 relative z-10">
        {/* Toast */}
        {toast && (
          <div className="fixed top-20 right-5 z-[9999] animate-bounce p-4 rounded-2xl bg-[#198754]/10 border border-[#198754]/30 text-[#198754] text-xs font-bold shadow-2xl flex items-center gap-3 backdrop-blur-md">
            <span className="w-2 h-2 rounded-full bg-emerald-400 animate-ping"></span>
            <span>{toast}</span>
            <button onClick={() => setToast("")} className="text-[#198754] hover:text-[#1e2432] font-bold ml-2">
              ✕
            </button>
          </div>
        )}

        {/* Header */}
        <header className="glass-panel p-6 rounded-3xl border border-slate-200 shadow-2xl space-y-5">
          {/* Row 1: Title & Info */}
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div className="flex items-center gap-4">
              <div className="h-12 w-12 rounded-2xl bg-gradient-to-tr from-purple-600 via-indigo-600 to-blue-600 flex items-center justify-center font-bold text-2xl text-white shadow-lg shadow-purple-600/30">
                🎓
              </div>
              <div>
                <div className="flex flex-wrap items-center gap-2.5">
                  <h1 className="text-2xl font-extrabold text-[#1e2432] tracking-tight">Student Roster Management</h1>
                  <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider bg-[#423A8E]/10 border border-[#423A8E]/30 text-[#423A8E]">
                    📅 Academic Year {academicYear}
                  </span>
                </div>
                <p className="text-xs text-slate-500 mt-0.5">
                  Manage Admission Profiles, Degree Cohorts, and Program Enrollments
                </p>
              </div>
            </div>
          </div>

          {/* Row 2: Filters & Action Buttons */}
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 pt-4 border-t border-slate-200">
            {/* Left: Filter Selectors */}
            <div className="flex flex-wrap items-center gap-3">
              <div className="flex flex-col gap-1">
                <span className="text-[10px] font-bold text-slate-500 uppercase tracking-wider">Filter Program</span>
                <select
                  value={selectedProgramId}
                  onChange={(e) => handleProgramFilterChange(e.target.value === "" ? "" : Number(e.target.value))}
                  className="bg-slate-50 border border-slate-200 rounded-xl px-4 py-2.5 text-xs font-bold text-[#423A8E] focus:outline-none focus:border-[#423A8E] min-w-[200px]"
                >
                  <option value="">-- All Programs (All Students) --</option>
                  {programs.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name}
                    </option>
                  ))}
                </select>
              </div>

              <div className="flex flex-col gap-1">
                <span className="text-[10px] font-bold text-slate-500 uppercase tracking-wider">Filter Semester</span>
                <select
                  value={selectedSemesterFilter}
                  onChange={(e) => {
                    setSelectedSemesterFilter(e.target.value === "" ? "" : e.target.value === "not_promoted" ? "not_promoted" : Number(e.target.value));
                    setSelectedStudentIds(new Set());
                  }}
                  className="bg-slate-50 border border-slate-200 rounded-xl px-4 py-2.5 text-xs font-bold text-[#423A8E] focus:outline-none focus:border-[#423A8E] min-w-[180px]"
                >
                  <option value="">-- All Semesters --</option>
                  <option value="not_promoted">Not Enrolled Yet</option>
                  {[1, 2, 3, 4, 5, 6, 7, 8].map((sem) => {
                    const yr = Math.ceil(sem / 2);
                    const suffixes = ["th", "st", "nd", "rd", "th", "th", "th", "th", "th"];
                    return (
                      <option key={sem} value={sem}>
                        {yr}{suffixes[yr] || "th"} Year — Semester {sem}
                      </option>
                    );
                  })}
                </select>
              </div>

              <div className="flex flex-col gap-1">
                <span className="text-[10px] font-bold text-slate-500 uppercase tracking-wider">Filter Batch</span>
                <select
                  value={selectedBatchFilter}
                  onChange={(e) => {
                    setSelectedBatchFilter(e.target.value === "" ? "" : Number(e.target.value));
                    setSelectedStudentIds(new Set());
                  }}
                  className="bg-slate-50 border border-slate-200 rounded-xl px-4 py-2.5 text-xs font-bold text-[#423A8E] focus:outline-none focus:border-[#423A8E] min-w-[150px]"
                >
                  <option value="">-- All Batches --</option>
                  {activeBatchYears.map((yr) => (
                    <option key={yr} value={yr}>
                      {yr} Admission Batch
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {/* Right: Action Buttons */}
            <div className="flex flex-wrap items-center gap-2.5 lg:self-end">
              <button
                onClick={() => {
                  setPortalLoginsResult(null);
                  setIsPortalLoginsOpen(true);
                }}
                className="px-4 py-2.5 rounded-xl text-xs font-bold bg-[#198754]/10 border border-[#198754]/30 hover:bg-[#198754]/20 text-[#198754] transition-all flex items-center gap-1.5"
              >
                🔑 Student Portal Logins
              </button>

              <button
                onClick={openSisDocsModal}
                className="px-4 py-2.5 rounded-xl text-xs font-bold bg-[#423A8E]/10 border border-[#423A8E]/30 hover:bg-[#423A8E]/20 text-[#423A8E] transition-all flex items-center gap-1.5"
              >
                🪪 Docs Vault &amp; Setup
              </button>

              <button
                onClick={() => {
                  if (!bulkProgramId && programs.length > 0) handleBulkSelectionsChange(programs[0].id, bulkBatchYear || currentAcademicStartYear);
                  setIsBulkOpen(true);
                }}
                className="px-4 py-2.5 rounded-xl text-xs font-bold bg-slate-50 border border-slate-300 hover:bg-slate-100 text-slate-800 transition-all flex items-center gap-1.5"
              >
                ⚡ Bulk Promote / Enroll
              </button>

              <button
                onClick={() => {
                  if (!bulkImportProgramId && programs.length > 0) setBulkImportProgramId(programs[0].id);
                  setIsBulkImportOpen(true);
                }}
                className="px-4 py-2.5 rounded-xl text-xs font-bold bg-slate-50 border border-slate-300 hover:bg-slate-100 text-slate-800 transition-all flex items-center gap-1.5"
              >
                📤 Bulk Import (CSV)
              </button>

              <button
                onClick={() => {
                  if (!targetProgramId && programs.length > 0) setTargetProgramId(programs[0].id);
                  setIsModalOpen(true);
                }}
                className="px-4 py-2.5 rounded-xl text-xs font-bold bg-[#423A8E] hover:bg-[#352e75] text-white shadow-md shadow-purple-600/30 transition-all"
              >
                + Register Student
              </button>
            </div>
          </div>
        </header>

        {error && (
          <div className="p-4 rounded-2xl bg-[#DC3545]/10 border border-[#DC3545]/30 text-[#DC3545] text-xs font-bold">
            {error}
          </div>
        )}

        {/* Academic Standing Statistics Bar */}
        <div className="grid grid-cols-1 sm:grid-cols-4 gap-4">
          <div className="glass-panel p-4 rounded-2xl border border-slate-200 flex items-center justify-between shadow-lg">
            <div>
              <p className="text-[10px] font-bold text-slate-500 uppercase tracking-wider">Total Active Cohort</p>
              <h3 className="text-xl font-black text-[#1e2432] mt-1">{displayedStudents.length}</h3>
            </div>
            <div className="text-xl">🎓</div>
          </div>
          <div className="glass-panel p-4 rounded-2xl border border-slate-200 flex items-center justify-between shadow-lg">
            <div>
              <p className="text-[10px] font-bold text-slate-500 uppercase tracking-wider">Regular / Promoted</p>
              <h3 className="text-xl font-black text-[#198754] mt-1">
                {(() => {
                  let reg = 0;
                  displayedStudents.forEach((s) => {
                    if (s.active_semester) {
                      const sCrs = courses.filter((c) => s.enrolled_course_ids?.includes(c.id));
                      const isArrear = sCrs.some((c) => c.semester < (s.active_semester || 0));
                      if (!isArrear) reg++;
                    }
                  });
                  return reg;
                })()}
              </h3>
            </div>
            <div className="text-xl">✅</div>
          </div>
          <div className="glass-panel p-4 rounded-2xl border border-slate-200 flex items-center justify-between shadow-lg">
            <div>
              <p className="text-[10px] font-bold text-slate-500 uppercase tracking-wider">Carrying Arrears</p>
              <h3 className="text-xl font-black text-amber-700 mt-1">
                {(() => {
                  let arr = 0;
                  displayedStudents.forEach((s) => {
                    if (s.active_semester) {
                      const sCrs = courses.filter((c) => s.enrolled_course_ids?.includes(c.id));
                      const isArrear = sCrs.some((c) => c.semester < (s.active_semester || 0));
                      if (isArrear) arr++;
                    }
                  });
                  return arr;
                })()}
              </h3>
            </div>
            <div className="text-xl">⚠️</div>
          </div>
          <div className="glass-panel p-4 rounded-2xl border border-slate-200 flex items-center justify-between shadow-lg">
            <div>
              <p className="text-[10px] font-bold text-slate-500 uppercase tracking-wider">Not Enrolled</p>
              <h3 className="text-xl font-black text-slate-500 mt-1">
                {displayedStudents.filter((s) => !s.active_semester).length}
              </h3>
            </div>
            <div className="text-xl">💤</div>
          </div>
        </div>

        {/* Student Table */}
        <div className="glass-panel p-6 rounded-3xl border border-slate-200 space-y-4">
          <div className="flex items-center justify-between border-b border-slate-200 pb-3">
            <h2 className="text-sm font-bold text-[#1e2432] uppercase tracking-wider flex items-center gap-2">
              <span>👤</span> Active Students ({displayedStudents.length})
            </h2>
            {selectedStudentIds.size > 0 && (
              <button
                onClick={() => setIsBulkEnrollModalOpen(true)}
                className="px-4 py-2 rounded-xl text-xs font-bold bg-[#423A8E] hover:bg-[#352e75] text-white shadow-md shadow-purple-600/30 transition-all cursor-pointer"
              >
                ⚡ Enroll Selected ({selectedStudentIds.size}) in Course
              </button>
            )}
          </div>

          {loading ? (
            <div className="h-40 glass-card rounded-2xl animate-pulse"></div>
          ) : displayedStudents.length === 0 ? (
            <div className="p-8 text-center text-xs text-slate-500">
              No students registered under this combination.
            </div>
          ) : (
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-slate-200 text-left text-slate-500">
                  <th className="py-3 px-3 w-10">
                    <input
                      type="checkbox"
                      checked={displayedStudents.length > 0 && displayedStudents.every((s) => selectedStudentIds.has(s.id))}
                      onChange={(e) => {
                        if (e.target.checked) {
                          setSelectedStudentIds(new Set(displayedStudents.map((s) => s.id)));
                        } else {
                          setSelectedStudentIds(new Set());
                        }
                      }}
                      className="rounded bg-slate-50 border-slate-200 text-purple-600 focus:ring-0 cursor-pointer"
                    />
                  </th>
                  <th className="py-3 px-3">Roll Number</th>
                  <th className="py-3 px-3">Student Name</th>
                  <th className="py-3 px-3">Degree Program</th>
                  <th className="py-3 px-3">Admission Year</th>
                  <th className="py-3 px-3">Current Year & Semester</th>
                  <th className="py-3 px-3">Academic Standing</th>
                  <th className="py-3 px-3">Completed Semesters</th>
                  <th className="py-3 px-3">Approval Status</th>
                  <th className="py-3 px-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {displayedStudents.map((s) => {
                  const reg = regulations.find((r) => r.id === s.regulation_id);
                  const prog = programs.find((p) => p.id === reg?.program_id);

                  return (
                    <tr key={s.id} className="hover:bg-slate-100 transition-colors">
                      <td className="py-3.5 px-3">
                        <input
                          type="checkbox"
                          checked={selectedStudentIds.has(s.id)}
                          onChange={(e) => {
                            const next = new Set(selectedStudentIds);
                            if (e.target.checked) {
                              next.add(s.id);
                            } else {
                              next.delete(s.id);
                            }
                            setSelectedStudentIds(next);
                          }}
                          className="rounded bg-slate-50 border-slate-200 text-purple-600 focus:ring-0 cursor-pointer"
                        />
                      </td>
                      <td className="py-3.5 px-3 font-mono text-slate-800">{s.roll_no}</td>
                      <td className="py-3.5 px-3 font-semibold text-slate-800">{s.name}</td>
                      <td className="py-3.5 px-3 text-slate-700 font-semibold text-xs">
                        {prog?.name || "B.Sc. Computer Science"}
                      </td>
                      <td className="py-3.5 px-3">
                        <div className="flex flex-col gap-1">
                          <span className="text-xs font-bold uppercase text-[#423A8E] px-2.5 py-0.5 rounded-full bg-[#423A8E]/10 border border-[#423A8E]/30 w-fit">
                            {reg?.code || "R2024"}
                          </span>
                          <span className="text-[10px] font-semibold text-slate-500">
                            Batch {s.batch_year || reg?.year || "2026"}
                          </span>
                        </div>
                      </td>
                      <td className="py-3.5 px-3">
                        {s.active_semester ? (
                          <span className="text-[10px] font-bold uppercase text-[#198754] px-2.5 py-0.5 rounded-full bg-[#198754]/10 border border-[#198754]/30">
                            {getYearAndSemLabel(s.active_semester)}
                          </span>
                        ) : (
                          <span className="text-[10px] font-bold uppercase text-slate-500 px-2.5 py-0.5 rounded-full bg-slate-100 border border-slate-300">
                            Not Enrolled
                          </span>
                        )}
                      </td>
                      <td className="py-3.5 px-3">
                        {(() => {
                          if (!s.active_semester) {
                            return (
                              <span className="text-[10px] font-bold uppercase text-slate-500 px-2.5 py-0.5 rounded-full bg-slate-100 border border-slate-300">
                                💤 Not Registered
                              </span>
                            );
                          }
                          const studentCourses = courses.filter((c) => s.enrolled_course_ids?.includes(c.id));
                          const arrearCourses = studentCourses.filter((c) => c.semester < (s.active_semester || 0));
                          if (arrearCourses.length > 0) {
                            return (
                              <div className="space-y-1">
                                <span className="text-[10px] font-bold uppercase text-amber-700 px-2.5 py-0.5 rounded-full bg-amber-500/10 border border-amber-500/20">
                                  ⚠️ Arrears ({arrearCourses.length})
                                </span>
                                <div className="text-[9px] text-slate-500 leading-tight">
                                  Backlogs: {arrearCourses.map(c => c.code).join(", ")}
                                </div>
                              </div>
                            );
                          }
                          return (
                            <span className="text-[10px] font-bold uppercase text-[#198754] px-2.5 py-0.5 rounded-full bg-[#198754]/10 border border-[#198754]/30">
                              ✅ Regular (Promoted)
                            </span>
                          );
                        })()}
                      </td>
                      <td className="py-3.5 px-3">
                        {s.past_semesters && s.past_semesters.length > 0 ? (
                          <div className="flex flex-wrap gap-1">
                            {s.past_semesters.map((sem) => (
                              <span key={sem} className="text-[10px] font-bold uppercase text-slate-500 px-2 py-0.5 rounded bg-slate-50 border border-slate-200">
                                Sem {sem}
                              </span>
                            ))}
                          </div>
                        ) : (
                          <span className="text-xs text-slate-500 italic">—</span>
                        )}
                      </td>
                      <td className="py-3.5 px-3">
                        {s.approval_status === "submitted" ? (
                          <span className="text-[10px] font-bold text-amber-700 bg-amber-50 border border-amber-200 px-2.5 py-1 rounded-full inline-flex items-center gap-1.5 shadow-sm">
                            <span className="w-1.5 h-1.5 rounded-full bg-amber-500 animate-pulse"></span>
                            Pending Approval
                          </span>
                        ) : s.approval_status === "draft" ? (
                          <span className="text-[10px] font-bold text-slate-700 bg-slate-100 border border-slate-300 px-2.5 py-1 rounded-full inline-flex items-center gap-1">
                            📝 Draft
                          </span>
                        ) : (
                          <span className="text-[10px] font-bold text-emerald-700 bg-emerald-50 border border-emerald-200 px-2.5 py-1 rounded-full inline-flex items-center gap-1">
                            ✓ Approved
                          </span>
                        )}
                      </td>
                      <td className="py-3.5 px-3 text-right">
                        <div className="flex items-center justify-end gap-2">
                          {s.approval_status === "submitted" && (
                            <button
                              onClick={async () => {
                                try {
                                  await api.transitionWorkflow("student", s.id, "approve_hod", "Approved by HOD");
                                  setToast(`Student ${s.roll_no} approved!`);
                                  window.location.reload();
                                } catch (err: any) {
                                  alert("Failed to approve: " + err.message);
                                }
                              }}
                              className="bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl px-2.5 py-1.5 text-xs font-bold transition-all shadow-sm"
                            >
                              ✓ Approve
                            </button>
                          )}
                          <Link
                            href={`/students/${s.id}`}
                            className="border border-[#423A8E]/30 bg-[#423A8E]/10 hover:bg-[#423A8E]/10 rounded-xl px-3 py-1.5 text-xs font-bold text-[#423A8E] transition-all"
                          >
                            🪪 360° Profile
                          </Link>
                          <button
                            onClick={() => setViewStudent(s)}
                            className="border border-[#423A8E]/30 bg-[#423A8E]/10 hover:bg-[#423A8E]/10 rounded-xl px-3 py-1.5 text-xs font-bold text-[#423A8E] transition-all cursor-pointer"
                          >
                            👁️ View Details
                          </button>
                          <button
                            onClick={() => {
                              setEnrollStudentId(s.id);
                              setIsEnrollModalOpen(true);
                            }}
                            className="border border-slate-300 rounded-xl px-3 py-1.5 text-xs font-bold text-slate-700 hover:bg-slate-100 transition-all cursor-pointer"
                          >
                            ⚡ Enroll
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
        </div>

        {/* Modal: Register Student */}
        {isModalOpen && (
          <div className="fixed inset-0 bg-slate-50 backdrop-blur-sm z-50 flex items-center justify-center p-4">
            <div className="glass-panel max-w-md w-full p-6 rounded-3xl border border-slate-200 shadow-2xl space-y-6">
              <div className="flex items-center justify-between border-b border-slate-200 pb-3">
                <h3 className="text-base font-bold text-[#1e2432]">Register Student Profile</h3>
                <button onClick={() => setIsModalOpen(false)} className="text-slate-500 hover:text-[#1e2432] font-bold">
                  ✕
                </button>
              </div>

              <form onSubmit={handleCreateStudent} className="space-y-4">
                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1.5">Target Program</label>
                    <select
                      required
                      value={targetProgramId}
                      onChange={(e) => setTargetProgramId(Number(e.target.value))}
                      className="w-full px-4 py-2.5 rounded-xl bg-slate-50 border border-slate-300 text-xs text-[#1e2432] focus:outline-none"
                    >
                      <option value="">-- Choose Program --</option>
                      {programs.map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.name}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1.5">Admission Batch Year</label>
                    <select
                      required
                      value={targetBatchYear}
                      onChange={(e) => setTargetBatchYear(Number(e.target.value))}
                      className="w-full px-4 py-2.5 rounded-xl bg-slate-50 border border-slate-300 text-xs text-[#1e2432] focus:outline-none"
                    >
                      <option value="">-- Choose Batch --</option>
                      {batchYears.map((year) => (
                        <option key={year} value={year}>
                          {year} Batch
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1.5">Roll Number</label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. 24CS001"
                    value={rollNo}
                    onChange={(e) => setRollNo(e.target.value)}
                    className="w-full px-4 py-2.5 rounded-xl bg-slate-50 border border-slate-300 text-xs text-[#1e2432] font-mono uppercase"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1.5">Student Full Name</label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. Aarav Sharma"
                    value={studentName}
                    onChange={(e) => setStudentName(e.target.value)}
                    className="w-full px-4 py-2.5 rounded-xl bg-slate-50 border border-slate-300 text-xs text-[#1e2432]"
                  />
                </div>

                <div className="flex justify-end gap-3 pt-2">
                  <button
                    type="button"
                    onClick={() => setIsModalOpen(false)}
                    className="px-4 py-2 rounded-xl text-xs font-semibold bg-slate-100 text-slate-700 hover:bg-slate-200"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={busy}
                    className="px-5 py-2 rounded-xl text-xs font-semibold bg-[#423A8E] text-white hover:bg-[#352e75] shadow-md shadow-purple-600/30"
                  >
                    {busy ? "Registering..." : "Save Profile"}
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}

        {/* Modal: Enroll Student */}
        {isEnrollModalOpen && (
          <div className="fixed inset-0 bg-slate-50 backdrop-blur-sm z-50 flex items-center justify-center p-4">
            <div className="glass-panel max-w-md w-full p-6 rounded-3xl border border-slate-200 shadow-2xl space-y-6">
              <div className="flex items-center justify-between border-b border-slate-200 pb-3">
                <h3 className="text-base font-bold text-[#1e2432]">Course Enrollment</h3>
                <button onClick={() => setIsEnrollModalOpen(false)} className="text-slate-500 hover:text-[#1e2432] font-bold">
                  ✕
                </button>
              </div>

              <form onSubmit={handleEnrollStudent} className="space-y-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1.5">Select Course</label>
                  <select
                    required
                    value={enrollCourseId}
                    onChange={(e) => setEnrollCourseId(Number(e.target.value))}
                    className="w-full px-4 py-2.5 rounded-xl bg-slate-50 border border-slate-300 text-xs text-[#1e2432] focus:outline-none"
                  >
                    <option value="">-- Choose Course --</option>
                    {enrollCourses.map((c) => {
                      const currentStudent = students.find((s) => s.id === enrollStudentId);
                      const isAlreadyEnrolled = currentStudent?.enrolled_course_ids?.includes(c.id) ?? false;
                      return (
                        <option key={c.id} value={c.id} disabled={isAlreadyEnrolled}>
                          [{c.code}] {c.title} (Semester {c.semester}) {isAlreadyEnrolled ? "— Already Enrolled ✓" : ""}
                        </option>
                      );
                    })}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1.5">Term / Semester</label>
                  <select
                    value={enrollTerm}
                    onChange={(e) => setEnrollTerm(e.target.value)}
                    className="w-full px-4 py-2.5 rounded-xl bg-slate-50 border border-slate-300 text-xs text-[#1e2432] focus:outline-none"
                  >
                    {(() => {
                      const selectedC = courses.find((c) => c.id === enrollCourseId);
                      const courseSem = selectedC ? selectedC.semester : undefined;
                      return (
                        <>
                          <option value={`${academicYear.split("-")[0].trim()}-Odd`}>
                            {formatTerm(`${academicYear.split("-")[0].trim()}-Odd`, courseSem)}
                          </option>
                          <option value={`${academicYear.split("-")[0].trim()}-Even`}>
                            {formatTerm(`${academicYear.split("-")[0].trim()}-Even`, courseSem)}
                          </option>
                        </>
                      );
                    })()}
                  </select>
                </div>

                <div className="flex justify-end gap-3 pt-2">
                  <button
                    type="button"
                    onClick={() => setIsEnrollModalOpen(false)}
                    className="px-4 py-2 rounded-xl text-xs font-semibold bg-slate-100 text-slate-700 hover:bg-slate-200"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={enrollBusy}
                    className="px-5 py-2 rounded-xl text-xs font-semibold bg-[#423A8E] text-white hover:bg-[#352e75] shadow-md"
                  >
                    {enrollBusy ? "Enrolling..." : "⚡ Enroll Student"}
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}

        {/* Modal: Bulk Enroll Selected Students */}
        {isBulkEnrollModalOpen && (
          <div className="fixed inset-0 bg-slate-50 backdrop-blur-sm z-50 flex items-center justify-center p-4">
            <div className="glass-panel max-w-md w-full p-6 rounded-3xl border border-slate-200 shadow-2xl space-y-6">
              <div className="flex items-center justify-between border-b border-slate-200 pb-3">
                <div>
                  <h3 className="text-base font-bold text-[#1e2432]">Bulk Course Enrollment</h3>
                  <p className="text-[10px] text-slate-500 mt-0.5">Enrolling {selectedStudentIds.size} selected students</p>
                </div>
                <button
                  onClick={() => {
                    setIsBulkEnrollModalOpen(false);
                    setBulkEnrollCourseId("");
                  }}
                  className="text-slate-500 hover:text-[#1e2432] font-bold cursor-pointer"
                >
                  ✕
                </button>
              </div>

              <form onSubmit={handleBulkEnrollStudents} className="space-y-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1.5">Select Course</label>
                  <select
                    required
                    value={bulkEnrollCourseId}
                    onChange={(e) => setBulkEnrollCourseId(Number(e.target.value))}
                    className="w-full px-4 py-2.5 rounded-xl bg-slate-50 border border-slate-300 text-xs text-[#1e2432] focus:outline-none focus:border-[#423A8E]"
                  >
                    <option value="">-- Choose Course --</option>
                    {bulkEnrollCourses.map((c) => (
                      <option key={c.id} value={c.id}>
                        [{c.code}] {c.title} (Semester {c.semester})
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1.5">Term / Semester</label>
                  <select
                    value={bulkEnrollTerm}
                    onChange={(e) => setBulkEnrollTerm(e.target.value)}
                    className="w-full px-4 py-2.5 rounded-xl bg-slate-50 border border-slate-300 text-xs text-[#1e2432] focus:outline-none"
                  >
                    {(() => {
                      const bulkC = courses.find((c) => c.id === bulkEnrollCourseId);
                      const bulkCourseSem = bulkC ? bulkC.semester : undefined;
                      return (
                        <>
                          <option value={`${academicYear.split("-")[0].trim()}-Odd`}>
                            {formatTerm(`${academicYear.split("-")[0].trim()}-Odd`, bulkCourseSem)}
                          </option>
                          <option value={`${academicYear.split("-")[0].trim()}-Even`}>
                            {formatTerm(`${academicYear.split("-")[0].trim()}-Even`, bulkCourseSem)}
                          </option>
                        </>
                      );
                    })()}
                  </select>
                </div>

                <div className="flex justify-end gap-3 pt-2">
                  <button
                    type="button"
                    onClick={() => {
                      setIsBulkEnrollModalOpen(false);
                      setBulkEnrollCourseId("");
                    }}
                    className="px-4 py-2 rounded-xl text-xs font-semibold bg-slate-100 text-slate-700 hover:bg-slate-200 cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={bulkEnrollBusy}
                    className="px-5 py-2 rounded-xl text-xs font-semibold bg-[#423A8E] text-white hover:bg-[#352e75] shadow-md cursor-pointer"
                  >
                    {bulkEnrollBusy ? "Enrolling..." : "⚡ Enroll Selected"}
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}

        {/* Modal: Bulk Promotion */}
        {isBulkOpen && (
          <div className="fixed inset-0 bg-slate-50 backdrop-blur-sm z-50 flex items-center justify-center p-4">
            <div className="glass-panel max-w-md w-full p-6 rounded-3xl border border-slate-200 shadow-2xl space-y-6">
              <div className="flex items-center justify-between border-b border-slate-200 pb-3">
                <div>
                  <h3 className="text-base font-bold text-[#1e2432]">Bulk Enroll / Promote</h3>
                  <p className="text-[10px] text-slate-500 mt-0.5">Enroll an entire cohort batch into a course</p>
                </div>
                <button onClick={() => setIsBulkOpen(false)} className="text-slate-500 hover:text-[#1e2432] font-bold">
                  ✕
                </button>
              </div>

              <form onSubmit={handleBulkPromote} className="space-y-4">
                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1.5">Select Program</label>
                    <select
                      required
                      value={bulkProgramId}
                      onChange={(e) => handleBulkSelectionsChange(Number(e.target.value), bulkBatchYear)}
                      className="w-full px-4 py-2.5 rounded-xl bg-slate-50 border border-slate-300 text-xs text-[#1e2432] focus:outline-none"
                    >
                      {programs.map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.name}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1.5">Select Admission Batch</label>
                    <select
                      required
                      value={bulkBatchYear}
                      onChange={(e) => handleBulkSelectionsChange(bulkProgramId, Number(e.target.value))}
                      className="w-full px-4 py-2.5 rounded-xl bg-slate-50 border border-slate-300 text-xs text-[#1e2432] focus:outline-none"
                    >
                      {batchYears.map((year) => (
                        <option key={year} value={year}>
                          {year} Batch
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                {bulkBatchYear && (
                  <div className="glass-panel p-4 rounded-2xl border border-slate-200 space-y-3">
                    <span className="text-[10px] font-bold text-slate-500 uppercase tracking-wider block">
                      🔄 Promotion Journey Summary
                    </span>
                    <div className="grid grid-cols-2 gap-4 text-xs">
                      {/* Current Status */}
                      <div className="space-y-1 border-r border-slate-200 pr-2">
                        <span className="text-slate-500 text-[10px] uppercase font-bold block">Current State</span>
                        <div className="font-semibold text-slate-800">
                          📅 {academicYear}
                        </div>
                        <div className="text-[#423A8E] font-bold text-sm">
                          🎓 {currentStatus.label} ({currentStatus.semester})
                        </div>
                      </div>

                      {/* Promoted Target Status */}
                      <div className="space-y-1 pl-2">
                        <span className="text-slate-500 text-[10px] uppercase font-bold block">Target Promoted State</span>
                        <div className="font-semibold text-slate-800">
                          📅 {bulkTerm.split("-")[0]}-{Number(bulkTerm.split("-")[0]) + 1} Term
                        </div>
                        <div className="text-[#198754] font-bold text-sm">
                          🎓 {targetStatus.label} ({targetStatus.semester})
                        </div>
                      </div>
                    </div>
                  </div>
                )}

                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1.5">Target Semester</label>
                    <select
                      required
                      value={bulkTargetSemester}
                      onChange={(e) => handleBulkTargetSemesterChange(Number(e.target.value))}
                      className="w-full px-4 py-2.5 rounded-xl bg-slate-50 border border-slate-300 text-xs text-[#1e2432] focus:outline-none"
                    >
                      {[1, 2, 3, 4, 5, 6, 7, 8].map((sem) => (
                        <option key={sem} value={sem}>
                          Semester {sem}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1.5">Term / Semester</label>
                    <select
                      value={bulkTerm}
                      onChange={(e) => setBulkTerm(e.target.value)}
                      className="w-full px-4 py-2.5 rounded-xl bg-slate-50 border border-slate-300 text-xs text-[#1e2432] focus:outline-none"
                    >
                      {["2024-2025", "2025-2026", "2026-2027", "2027-2028", "2028-2029"].map((yr) => {
                        const yrStart = yr.split("-")[0].trim();
                        return (
                          <optgroup key={yr} label={`${yr} Academic Year`}>
                            <option value={`${yrStart}-Odd`}>{formatTerm(`${yrStart}-Odd`)}</option>
                            <option value={`${yrStart}-Even`}>{formatTerm(`${yrStart}-Even`)}</option>
                          </optgroup>
                        );
                      })}
                    </select>
                  </div>
                </div>

                <div className="flex justify-end gap-3 pt-2">
                  <button
                    type="button"
                    onClick={() => setIsBulkOpen(false)}
                    className="px-4 py-2 rounded-xl text-xs font-semibold bg-slate-100 text-slate-700 hover:bg-slate-200"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={bulkBusy}
                    className="px-5 py-2 rounded-xl text-xs font-semibold bg-[#423A8E] text-white hover:bg-[#352e75] shadow-md"
                  >
                    {bulkBusy ? "Promoting..." : "⚡ Promote & Enroll Bulk"}
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}

        {/* Modal: Bulk Import Students */}
        {isBulkImportOpen && (
          <div className="fixed inset-0 bg-slate-50 backdrop-blur-sm z-50 flex items-center justify-center p-4">
            <div className="glass-panel max-w-lg w-full p-6 rounded-3xl border border-slate-200 shadow-2xl space-y-6">
              <div className="flex items-center justify-between border-b border-slate-200 pb-3">
                <div>
                  <h3 className="text-base font-bold text-[#1e2432]">Bulk Import Student Profiles</h3>
                  <p className="text-[10px] text-slate-500 mt-0.5">Register multiple student admission profiles in one go</p>
                </div>
                <button onClick={() => setIsBulkImportOpen(false)} className="text-slate-500 hover:text-[#1e2432] font-bold">
                  ✕
                </button>
              </div>

              <form onSubmit={handleBulkImportStudents} className="space-y-4">
                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1.5">Target Degree Program</label>
                    <select
                      required
                      value={bulkImportProgramId}
                      onChange={(e) => setBulkImportProgramId(Number(e.target.value))}
                      className="w-full px-4 py-2.5 rounded-xl bg-slate-50 border border-slate-300 text-xs text-[#1e2432] focus:outline-none"
                    >
                      <option value="">-- Choose Program --</option>
                      {programs.map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.name}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1.5">Admission Batch Year</label>
                    <select
                      required
                      value={bulkImportBatchYear}
                      onChange={(e) => setBulkImportBatchYear(Number(e.target.value))}
                      className="w-full px-4 py-2.5 rounded-xl bg-slate-50 border border-slate-300 text-xs text-[#1e2432] focus:outline-none"
                    >
                      <option value="">-- Choose Batch --</option>
                      {batchYears.map((year) => (
                        <option key={year} value={year}>
                          {year} Batch
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div>
                  <div className="flex justify-between items-center mb-1.5">
                    <label className="block text-xs font-semibold text-slate-700">Upload or Paste Student ERP CSV List</label>
                    <span className="text-[10px] text-slate-500 font-mono">Format: RollNumber, Full Name</span>
                  </div>
                  <div className="space-y-2">
                    <input
                      type="file"
                      accept=".csv,.txt"
                      onChange={(e) => {
                        const file = e.target.files?.[0];
                        if (file) {
                          const reader = new FileReader();
                          reader.onload = (evt) => {
                            const text = evt.target?.result as string;
                            if (text) setBulkCsvData(text);
                          };
                          reader.readAsText(file);
                        }
                      }}
                      className="w-full text-xs text-slate-700 file:mr-3 file:py-2 file:px-4 file:rounded-xl file:border-0 file:text-xs file:font-bold file:bg-[#423A8E]/10 file:text-[#423A8E] hover:file:bg-purple-600/30 file:cursor-pointer"
                    />
                    <textarea
                      required
                      rows={6}
                      value={bulkCsvData}
                      onChange={(e) => setBulkCsvData(e.target.value)}
                      placeholder={`e.g.\n26CS001, Aarav Sharma\n26CS002, Diya Patel\n26CS003, Vikram Malhotra`}
                      className="w-full px-4 py-2.5 rounded-xl bg-slate-50 border border-slate-300 text-xs text-[#1e2432] focus:outline-none font-mono placeholder:text-slate-600"
                    />
                  </div>
                </div>

                <div className="flex justify-end gap-3 pt-2">
                  <button
                    type="button"
                    onClick={() => setIsBulkImportOpen(false)}
                    className="px-4 py-2 rounded-xl text-xs font-semibold bg-slate-100 text-slate-700 hover:bg-slate-200"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={bulkImportBusy}
                    className="px-5 py-2 rounded-xl text-xs font-semibold bg-[#423A8E] text-white hover:bg-[#352e75] shadow-md"
                  >
                    {bulkImportBusy ? "Importing..." : "📤 Import Roster"}
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}

        {/* Modal: View Student Details */}
        {viewStudent && (
          <div className="fixed inset-0 bg-slate-50 backdrop-blur-sm z-50 flex items-center justify-center p-4">
            <div className="glass-panel max-w-lg w-full p-6 rounded-3xl border border-slate-200 shadow-2xl space-y-6 relative overflow-hidden">
              {/* Header */}
              <div className="flex items-start justify-between border-b border-slate-200 pb-4">
                <div className="flex items-center gap-3">
                  <div className="h-12 w-12 rounded-2xl bg-gradient-to-tr from-purple-600 to-indigo-600 flex items-center justify-center font-bold text-xl text-white shadow-lg shadow-purple-600/30">
                    🎓
                  </div>
                  <div>
                    <h3 className="text-lg font-extrabold text-[#1e2432] tracking-tight">{viewStudent.name}</h3>
                    <p className="text-xs font-mono text-[#423A8E] font-semibold">{viewStudent.roll_no}</p>
                  </div>
                </div>
                <button
                  onClick={() => setViewStudent(null)}
                  className="text-slate-500 hover:text-[#1e2432] font-bold p-1 rounded-lg hover:bg-slate-100 transition cursor-pointer"
                >
                  ✕
                </button>
              </div>

              {/* Details Grid */}
              <div className="space-y-4">
                {(() => {
                  const reg = regulations.find((r) => r.id === viewStudent.regulation_id);
                  const prog = programs.find((p) => p.id === reg?.program_id);
                  const studentCourses = courses.filter((c) => viewStudent.enrolled_course_ids?.includes(c.id));
                  const isArrear = viewStudent.active_semester && studentCourses.some((c) => c.semester < (viewStudent.active_semester || 0));

                  return (
                    <>
                      <div className="grid grid-cols-2 gap-3 text-xs">
                        <div className="p-3 rounded-2xl bg-slate-50 border border-slate-200 space-y-1">
                          <span className="text-[10px] font-bold uppercase text-slate-500 tracking-wider block">Degree Program</span>
                          <p className="font-bold text-slate-800">{prog?.name || "B.Tech Computer Science"}</p>
                        </div>
                        <div className="p-3 rounded-2xl bg-slate-50 border border-slate-200 space-y-1">
                          <span className="text-[10px] font-bold uppercase text-slate-500 tracking-wider block">Regulation & Batch</span>
                          <p className="font-bold text-[#423A8E]">{reg?.code || "R2024"} (Batch {viewStudent.batch_year || reg?.year || "2026"})</p>
                        </div>
                        <div className="p-3 rounded-2xl bg-slate-50 border border-slate-200 space-y-1">
                          <span className="text-[10px] font-bold uppercase text-slate-500 tracking-wider block">Active Level</span>
                          <p className="font-bold text-[#198754]">{getYearAndSemLabel(viewStudent.active_semester)}</p>
                        </div>
                        <div className="p-3 rounded-2xl bg-slate-50 border border-slate-200 space-y-1">
                          <span className="text-[10px] font-bold uppercase text-slate-500 tracking-wider block">Academic Standing</span>
                          <p className={`font-bold ${isArrear ? "text-amber-700" : "text-[#198754]"}`}>
                            {isArrear ? "⚠️ Arrears / Backlogs" : "✅ Regular (Passed)"}
                          </p>
                        </div>
                        <div className="p-3 rounded-2xl bg-slate-50 border border-slate-200 space-y-1 col-span-2 flex items-center justify-between">
                          <div>
                            <span className="text-[10px] font-bold uppercase text-slate-500 tracking-wider block">Contact Information</span>
                            <p className="font-mono text-[11px] text-slate-700">{viewStudent.email || `${viewStudent.roll_no.toLowerCase()}@crescent.edu`}</p>
                          </div>
                          <span className="font-mono text-[11px] text-[#423A8E] font-bold">{viewStudent.phone || "+91 98765 43210"}</span>
                        </div>
                      </div>

                      {/* Completed Semesters History */}
                      {viewStudent.past_semesters && viewStudent.past_semesters.length > 0 && (
                        <div className="space-y-1.5">
                          <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500 block">Passed Semesters History</span>
                          <div className="flex flex-wrap gap-1.5">
                            {viewStudent.past_semesters.map((sem) => (
                              <span key={sem} className="text-[10px] font-bold text-[#198754] px-2.5 py-0.5 rounded-full bg-[#198754]/10 border border-[#198754]/30">
                                ✓ Semester {sem} Passed
                              </span>
                            ))}
                          </div>
                        </div>
                      )}

                      {/* Enrolled Courses List */}
                      <div className="space-y-2">
                        <h4 className="text-xs font-bold uppercase tracking-wider text-slate-500 flex items-center justify-between">
                          <span>Active Enrolled Courses ({studentCourses.length})</span>
                        </h4>
                        {studentCourses.length === 0 ? (
                          <p className="text-xs text-slate-500 italic p-3 rounded-xl bg-slate-50 border border-slate-200">
                            No active course enrollments yet.
                          </p>
                        ) : (
                          <div className="space-y-1.5 max-h-40 overflow-y-auto pr-1">
                            {studentCourses.map((c) => (
                              <div key={c.id} className="p-2.5 rounded-xl bg-slate-50 border border-slate-200 flex items-center justify-between text-xs">
                                <div>
                                  <span className="font-mono font-bold text-[#423A8E]">{c.code}</span>
                                  <p className="text-slate-700 font-medium text-[11px]">{c.title}</p>
                                </div>
                                <div className="text-right">
                                  <span className="text-[10px] font-bold text-slate-500 px-2 py-0.5 rounded bg-slate-100">
                                    Sem {c.semester} • {c.credits || 4} Credits
                                  </span>
                                </div>
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    </>
                  );
                })()}
              </div>

              <div className="flex items-center justify-between pt-3 border-t border-slate-200">
                <div className="flex items-center gap-2">
                  <Link
                    href={`/students/${viewStudent.id}`}
                    className="px-3.5 py-2 rounded-xl text-xs font-bold bg-[#423A8E] text-white hover:bg-[#352e75] transition flex items-center gap-1.5"
                  >
                    🪪 Full 360° Profile &amp; Docs &rarr;
                  </Link>
                  <a
                    href="/remediation"
                    className="px-3.5 py-2 rounded-xl text-xs font-bold bg-[#423A8E]/10 text-[#423A8E] border border-[#423A8E]/30 hover:bg-[#423A8E]/20 transition flex items-center gap-1.5"
                  >
                    🤖 AI Remediation Plan
                  </a>
                </div>
                <button
                  onClick={() => setViewStudent(null)}
                  className="px-5 py-2 rounded-xl text-xs font-bold bg-slate-100 text-slate-700 hover:bg-slate-200 transition cursor-pointer"
                >
                  Close Profile
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Modal: SIS Documents Verification Queue & Checklist */}
        {isSisModalOpen && (
          <div className="fixed inset-0 bg-slate-50 backdrop-blur-sm z-50 flex items-center justify-center p-4">
            <div className="glass-panel max-w-3xl w-full p-6 rounded-3xl border border-slate-200 shadow-2xl space-y-5 max-h-[90vh] overflow-y-auto">
              <div className="flex items-center justify-between border-b border-slate-200 pb-3">
                <div>
                  <h3 className="text-base font-bold text-[#1e2432] flex items-center gap-2">
                    <span>🪪</span> Student Profiles &amp; Document Vault Governance
                  </h3>
                  <p className="text-[11px] text-slate-500">
                    Institution-wide document checklist &amp; pending verification queue
                  </p>
                </div>
                <button onClick={() => setIsSisModalOpen(false)} className="text-slate-500 hover:text-[#1e2432] font-bold">✕</button>
              </div>

              {sisBusy ? (
                <div className="p-8 text-center text-xs text-slate-500">Loading document queue...</div>
              ) : (
                <div className="space-y-5">
                  {/* KPIs */}
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
                    <div className="p-3 rounded-2xl bg-slate-50 border border-slate-200">
                      <span className="text-[10px] uppercase text-slate-500 font-bold">Profiles Done</span>
                      <p className="text-lg font-black text-[#1e2432] mt-0.5">
                        {sisSummary?.profiles_completed ?? 0} / {sisSummary?.total_students ?? 0}
                      </p>
                    </div>
                    <div className="p-3 rounded-2xl bg-slate-50 border border-slate-200">
                      <span className="text-[10px] uppercase text-slate-500 font-bold">Total Docs</span>
                      <p className="text-lg font-black text-[#423A8E] mt-0.5">{sisSummary?.total_documents ?? 0}</p>
                    </div>
                    <div className="p-3 rounded-2xl bg-slate-50 border border-slate-200">
                      <span className="text-[10px] uppercase text-slate-500 font-bold">Verified</span>
                      <p className="text-lg font-black text-[#198754] mt-0.5">{sisSummary?.verified_documents ?? 0}</p>
                    </div>
                    <div className="p-3 rounded-2xl bg-slate-50 border border-slate-200">
                      <span className="text-[10px] uppercase text-slate-500 font-bold">Pending Review</span>
                      <p className="text-lg font-black text-amber-700 mt-0.5">{sisSummary?.pending_documents ?? 0}</p>
                    </div>
                  </div>

                  {/* Checklist Requirements */}
                  <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200 space-y-3">
                    <div className="flex items-center justify-between">
                      <h4 className="text-xs font-bold uppercase text-[#423A8E]">Required Document Checklist ({sisRequirements.length})</h4>
                      <button
                        onClick={async () => {
                          await api.seedSisDefaultRequirements();
                          await openSisDocsModal();
                          setToast("✓ Seeded default required documents for your institution!");
                        }}
                        className="px-3 py-1 rounded-xl text-[11px] font-bold bg-[#198754]/10 text-[#198754] border border-[#198754]/30 hover:bg-emerald-600/30"
                      >
                        🌱 Seed School / College Defaults
                      </button>
                    </div>
                    <div className="flex flex-wrap gap-2">
                      {sisRequirements.map((r) => (
                        <span key={r.id} className="text-[11px] px-2.5 py-1 rounded-xl bg-white border border-slate-200 text-slate-800 font-semibold">
                          {r.label} {r.is_mandatory ? "*" : "(Opt)"}
                        </span>
                      ))}
                      {sisRequirements.length === 0 && (
                        <span className="text-xs text-slate-500">Click Seed Defaults to populate checklist requirements.</span>
                      )}
                    </div>
                  </div>

                  {/* Pending Verification Queue */}
                  <div className="space-y-2">
                    <h4 className="text-xs font-bold uppercase text-amber-700">Pending Document Review Queue</h4>
                    {(sisSummary?.pending_queue || []).length === 0 ? (
                      <p className="text-xs text-slate-500 p-4 rounded-2xl bg-slate-50 border border-slate-200">
                        All uploaded student documents have been reviewed!
                      </p>
                    ) : (
                      <div className="space-y-2 max-h-60 overflow-y-auto pr-1">
                        {(sisSummary?.pending_queue || []).map((doc: any) => (
                          <div key={doc.id} className="p-3 rounded-2xl bg-slate-50 border border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
                            <div>
                              <p className="font-bold text-[#1e2432]">
                                {doc.student_name || `Student #${doc.student_id}`} ({doc.roll_no}) — {doc.title}
                              </p>
                              <p className="text-[10px] text-slate-500 font-mono">{doc.doc_type}</p>
                            </div>
                            <div className="flex items-center gap-2 shrink-0">
                              <Link
                                href={`/students/${doc.student_id}`}
                                className="px-2.5 py-1 rounded-lg bg-slate-100 text-[#423A8E] font-bold"
                              >
                                Inspect
                              </Link>
                              <button
                                onClick={async () => {
                                  await api.verifyStudentDocument(doc.id, "VERIFIED", "Approved via queue");
                                  await openSisDocsModal();
                                  setToast("Verified document!");
                                }}
                                className="px-2.5 py-1 rounded-lg bg-[#198754]/10 text-[#198754] border border-[#198754]/30 font-bold"
                              >
                                ✓ Verify
                              </button>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              )}
            </div>
          </div>
        )}

        {/* MODAL: 1-CLICK STUDENT PORTAL LOGINS */}
        {isPortalLoginsOpen && (
          <div className="fixed inset-0 bg-slate-900/45 backdrop-blur-sm z-50 flex items-center justify-center p-4">
            <div className="glass-panel max-w-2xl w-full p-6 rounded-3xl border border-slate-200 space-y-5 max-h-[90vh] overflow-y-auto shadow-2xl">
              <div className="flex items-center justify-between border-b border-slate-200 pb-3">
                <div>
                  <h3 className="text-base font-extrabold text-[#1e2432]">
                    🔑 1-Click Student Portal Login Generator
                  </h3>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Creates linked <code>STUDENT_PORTAL</code> accounts so students sign in with their student email at <code>/login</code>.
                  </p>
                </div>
                <button
                  onClick={() => setIsPortalLoginsOpen(false)}
                  className="text-slate-500 hover:text-[#1e2432] font-bold"
                >
                  ✕
                </button>
              </div>

              <form onSubmit={handleProvisionStudentLogins} className="space-y-4 text-xs">
                <div className="p-3 rounded-2xl bg-[#423A8E]/10 border border-[#423A8E]/20 text-[#423A8E] font-semibold">
                  Scope:{" "}
                  {selectedStudentIds.size > 0
                    ? `${selectedStudentIds.size} selected student(s) in table`
                    : "All students in this institution without an active portal login yet"}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block font-bold text-slate-700 mb-1">
                      Default Initial Password (min 6 chars)
                    </label>
                    <input
                      type="text"
                      required
                      minLength={6}
                      value={portalDefaultPassword}
                      onChange={(e) => setPortalDefaultPassword(e.target.value)}
                      placeholder="e.g. welcome123"
                      className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 border border-slate-300 text-[#1e2432] font-mono"
                    />
                  </div>
                  <div>
                    <label className="block font-bold text-slate-700 mb-1">
                      Fallback Email Domain (if student email missing)
                    </label>
                    <input
                      type="text"
                      value={portalEmailDomain}
                      onChange={(e) => setPortalEmailDomain(e.target.value)}
                      placeholder="Auto from college code (e.g. alpha.edu)"
                      className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 border border-slate-300 text-[#1e2432]"
                    />
                  </div>
                </div>

                <div className="flex justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setIsPortalLoginsOpen(false)}
                    className="px-4 py-2 rounded-xl bg-slate-100 text-slate-700 font-bold"
                  >
                    Close
                  </button>
                  <button
                    type="submit"
                    disabled={portalLoginsBusy}
                    className="px-5 py-2 rounded-xl bg-[#198754] hover:bg-[#157347] text-white font-bold disabled:opacity-50"
                  >
                    {portalLoginsBusy ? "Generating..." : "🔑 Generate Student Logins"}
                  </button>
                </div>
              </form>

              {portalLoginsResult && (
                <div className="space-y-4 pt-3 border-t border-slate-200">
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs">
                    <div className="p-3 rounded-xl bg-[#198754]/10 border border-[#198754]/25">
                      <p className="text-[10px] font-bold uppercase text-[#198754]">Created</p>
                      <p className="text-lg font-extrabold text-[#1e2432]">{portalLoginsResult.created}</p>
                    </div>
                    <div className="p-3 rounded-xl bg-blue-50 border border-blue-200">
                      <p className="text-[10px] font-bold uppercase text-blue-700">Linked</p>
                      <p className="text-lg font-extrabold text-[#1e2432]">{portalLoginsResult.linked}</p>
                    </div>
                    <div className="p-3 rounded-xl bg-slate-100 border border-slate-200">
                      <p className="text-[10px] font-bold uppercase text-slate-600">Already Active</p>
                      <p className="text-lg font-extrabold text-[#1e2432]">{portalLoginsResult.already_provisioned}</p>
                    </div>
                    <div className="p-3 rounded-xl bg-amber-50 border border-amber-200">
                      <p className="text-[10px] font-bold uppercase text-amber-700">Skipped</p>
                      <p className="text-lg font-extrabold text-[#1e2432]">{portalLoginsResult.skipped_count}</p>
                    </div>
                  </div>

                  {portalLoginsResult.credentials.length > 0 && (
                    <div className="space-y-2">
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-bold text-[#1e2432]">
                          Student Login Directory ({portalLoginsResult.credentials.length})
                        </span>
                        <button
                          type="button"
                          onClick={downloadStudentCredentialsCsv}
                          className="px-3 py-1.5 rounded-xl bg-[#423A8E] text-white text-[11px] font-bold"
                        >
                          ⬇️ Download Login Sheet (.csv)
                        </button>
                      </div>
                      <div className="max-h-56 overflow-y-auto border border-slate-200 rounded-2xl divide-y divide-slate-100 text-xs">
                        {portalLoginsResult.credentials.map((c) => (
                          <div key={c.student_id} className="px-3 py-2 flex items-center justify-between gap-2 bg-white">
                            <div className="min-w-0">
                              <p className="font-bold text-[#1e2432] truncate">
                                {c.roll_no} — {c.name}
                              </p>
                              <p className="text-[11px] font-mono text-[#423A8E] truncate">{c.email}</p>
                            </div>
                            <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-slate-100 text-slate-700 shrink-0">
                              {c.status}
                            </span>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
