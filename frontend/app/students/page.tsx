"use client";

import { useEffect, useState } from "react";
import { api } from "@/lib/api";

type Student = {
  id: number;
  roll_no: string;
  name: string;
  regulation_id: number;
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
};

export default function StudentsPage() {
  const [students, setStudents] = useState<Student[]>([]);
  const [regulations, setRegulations] = useState<Regulation[]>([]);
  const [programs, setPrograms] = useState<Program[]>([]);
  const [courses, setCourses] = useState<Course[]>([]);
  
  // Filters & State
  const [academicYear, setAcademicYear] = useState("2026-2027");
  const [selectedProgramId, setSelectedProgramId] = useState<number | "">("");
  const [selectedBatchYear, setSelectedBatchYear] = useState<number | "">("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [toast, setToast] = useState("");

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

  // Bulk Promotion Modal State
  const [isBulkOpen, setIsBulkOpen] = useState(false);
  const [bulkProgramId, setBulkProgramId] = useState<number | "">("");
  const [bulkBatchYear, setBulkBatchYear] = useState<number | "">("");
  const [bulkCourseId, setBulkCourseId] = useState<number | "">("");
  const [bulkTerm, setBulkTerm] = useState("2026-Odd");
  const [bulkBusy, setBulkBusy] = useState(false);

  // Bulk Student Import Modal State
  const [isBulkImportOpen, setIsBulkImportOpen] = useState(false);
  const [bulkImportProgramId, setBulkImportProgramId] = useState<number | "">("");
  const [bulkImportBatchYear, setBulkImportBatchYear] = useState<number | "">("");
  const [bulkCsvData, setBulkCsvData] = useState("");
  const [bulkImportBusy, setBulkImportBusy] = useState(false);

  useEffect(() => {
    loadInitialData();
    if (typeof window !== "undefined") {
      setAcademicYear("2026-2027");
      setEnrollTerm("2026-Odd");
      setBulkTerm("2026-Odd");
      
      const listener = () => {
        const yr = localStorage.getItem("obe_academic_year") || "2026-2027";
        setAcademicYear(yr);
        setEnrollTerm(`${yr.split("-")[0]}-Odd`);
        setBulkTerm(`${yr.split("-")[0]}-Odd`);
        loadInitialData();
      };
      window.addEventListener("academic_year_changed", listener);
      return () => window.removeEventListener("academic_year_changed", listener);
    }
  }, []);

  // Filter courses based on bulk promotion selections
  const bulkCourses = courses.filter((c) => {
    const matchingReg = regulations.find((r) => r.program_id === Number(bulkProgramId) && r.year === Number(bulkBatchYear));
    return matchingReg ? c.semester > 0 : false; // we'll fetch them dynamically on program/batch selection
  });

  async function loadInitialData() {
    setLoading(true);
    try {
      const activeYearStr = typeof window !== "undefined" ? (localStorage.getItem("obe_academic_year") || "2026-2027") : "2026-2027";
      const activeStartYear = Number(activeYearStr.split("-")[0]);

      const regs: Regulation[] = await api.listRegulations().catch(() => []);
      const progs: Program[] = await api.listPrograms().catch(() => []);
      setRegulations(regs);
      setPrograms(progs);
      
      if (progs.length > 0) {
        setSelectedProgramId(progs[0].id);
        setTargetProgramId(progs[0].id);
        setBulkProgramId(progs[0].id);
      }
      
      // Select the latest regulation batch year as default (filtered by current active academic year)
      const years = Array.from(new Set(regs.map((r: Regulation) => r.year)))
        .filter((y) => y <= activeStartYear)
        .sort((a: number, b: number) => b - a);

      let defaultYear: number | "" = "";
      if (years.length > 0) {
        defaultYear = years[0];
        setSelectedBatchYear(defaultYear);
        setTargetBatchYear(defaultYear);
        setBulkBatchYear(defaultYear);
      } else {
        setSelectedBatchYear("");
        setTargetBatchYear("");
        setBulkBatchYear("");
      }

      if (progs.length > 0 && regs.length > 0 && defaultYear !== "") {
        const defaultReg = regs.find((r: Regulation) => r.program_id === progs[0].id && r.year === defaultYear);
        if (defaultReg) {
          const crs = await api.listCourses(defaultReg.id).catch(() => []);
          setCourses(crs);
          await fetchStudents(defaultReg.id);
        } else {
          setStudents([]);
          setCourses([]);
          setLoading(false);
        }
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

  async function fetchStudents(regId: number) {
    setLoading(true);
    try {
      const res = await fetch(`${process.env.NEXT_PUBLIC_API_URL || "http://localhost:8000"}/regulations/${regId}/students`, {
        credentials: "include"
      });
      if (res.ok) {
        setStudents(await res.json());
      }
    } catch (e) {
      setError(String(e));
    } finally {
      setLoading(false);
    }
  }

  async function handleFilterChange(progId: number | "", yearVal: number | "") {
    setSelectedProgramId(progId);
    setSelectedBatchYear(yearVal);
    
    if (progId !== "" && yearVal !== "") {
      const reg = regulations.find((r) => r.program_id === Number(progId) && r.year === Number(yearVal));
      if (reg) {
        await fetchStudents(reg.id);
        const crs = await api.listCourses(reg.id).catch(() => []);
        setCourses(crs);
      } else {
        setStudents([]);
        setCourses([]);
      }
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
      } else {
        setCourses([]);
      }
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

      const res = await fetch(`${process.env.NEXT_PUBLIC_API_URL || "http://localhost:8000"}/regulations/${matchingReg.id}/students`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          roll_no: rollNo,
          name: studentName
        }),
        credentials: "include"
      });
      if (!res.ok) throw new Error(await res.text());
      const newStudentObj = await res.json();
      
      setRollNo("");
      setStudentName("");
      setIsModalOpen(false);
      setToast("Student profile registered successfully!");
      
      if (Number(matchingReg.id) === Number(regulations.find((r) => r.program_id === Number(selectedProgramId) && r.year === Number(selectedBatchYear))?.id)) {
        setStudents((prev) => [...prev, newStudentObj].sort((a, b) => a.roll_no.localeCompare(b.roll_no)));
      } else {
        setSelectedProgramId(Number(targetProgramId));
        setSelectedBatchYear(Number(targetBatchYear));
        await fetchStudents(matchingReg.id);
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
      const res = await fetch(`${process.env.NEXT_PUBLIC_API_URL || "http://localhost:8000"}/courses/${enrollCourseId}/enrollments`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          student_id: enrollStudentId,
          term: enrollTerm
        }),
        credentials: "include"
      });
      if (!res.ok) throw new Error(await res.text());

      setIsEnrollModalOpen(false);
      setToast("Student enrolled in course successfully!");
    } catch (e: any) {
      setError(e.message || String(e));
    } finally {
      setEnrollBusy(false);
    }
  }

  async function handleBulkEnroll(e: React.FormEvent) {
    e.preventDefault();
    if (!bulkProgramId || !bulkBatchYear || !bulkCourseId) return;
    setBulkBusy(true);
    setError(null);
    try {
      const matchingReg = regulations.find((r) => r.program_id === Number(bulkProgramId) && r.year === Number(bulkBatchYear));
      if (!matchingReg) {
        throw new Error("No regulation exists for this Program & Batch combination");
      }

      // 1. Fetch all students matching this specific Program and Batch regulation
      const sRes = await fetch(`${process.env.NEXT_PUBLIC_API_URL || "http://localhost:8000"}/regulations/${matchingReg.id}/students`, {
        credentials: "include"
      });
      if (!sRes.ok) throw new Error("Failed to load students for promotion");
      const regStudents: Student[] = await sRes.json();
      const studentIds = regStudents.map((s) => s.id);

      if (studentIds.length === 0) {
        throw new Error("No students registered in this Program Batch cohort to promote");
      }

      // 2. Post bulk enrollment
      const res = await fetch(`${process.env.NEXT_PUBLIC_API_URL || "http://localhost:8000"}/courses/${bulkCourseId}/enrollments/bulk`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          student_ids: studentIds,
          term: bulkTerm
        }),
        credentials: "include"
      });
      if (!res.ok) throw new Error(await res.text());
      const data = await res.json();

      setIsBulkOpen(false);
      setToast(`Successfully promoted & enrolled ${data.enrolled_count} students!`);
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

      const res = await fetch(`${process.env.NEXT_PUBLIC_API_URL || "http://localhost:8000"}/regulations/${matchingReg.id}/students/bulk`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(parsedList),
        credentials: "include"
      });
      if (!res.ok) throw new Error(await res.text());
      
      const importedStudents = await res.json();
      setToast(`✓ Successfully imported ${importedStudents.length} students!`);
      setBulkCsvData("");
      setIsBulkImportOpen(false);

      if (Number(matchingReg.id) === Number(regulations.find((r) => r.program_id === Number(selectedProgramId) && r.year === Number(selectedBatchYear))?.id)) {
        await fetchStudents(matchingReg.id);
      } else {
        setSelectedProgramId(Number(bulkImportProgramId));
        setSelectedBatchYear(Number(bulkImportBatchYear));
        await fetchStudents(matchingReg.id);
      }
    } catch (e: any) {
      setError(e.message || String(e));
    } finally {
      setBulkImportBusy(false);
    }
  }

  const currentAcademicStartYear = Number(academicYear.split("-")[0]);
  const batchYears = Array.from(new Set(regulations.map((r) => r.year)))
    .filter((year) => year <= currentAcademicStartYear)
    .sort((a, b) => b - a);

  return (
    <div className="min-h-screen bg-[#090d16] text-slate-100 p-6 md:p-10 relative overflow-hidden space-y-8">
      {/* Ambient Glow */}
      <div className="glow-effect top-10 left-1/3 !bg-[radial-gradient(circle,rgba(168,85,247,0.18)_0%,rgba(0,0,0,0)_70%)]"></div>

      <div className="max-w-6xl mx-auto space-y-6 relative z-10">
        {/* Toast */}
        {toast && (
          <div className="fixed top-20 right-5 z-[9999] animate-bounce p-4 rounded-2xl bg-emerald-500/20 border border-emerald-500/40 text-emerald-300 text-xs font-bold shadow-2xl flex items-center gap-3 backdrop-blur-md">
            <span className="w-2 h-2 rounded-full bg-emerald-400 animate-ping"></span>
            <span>{toast}</span>
            <button onClick={() => setToast("")} className="text-emerald-400 hover:text-white font-bold ml-2">
              ✕
            </button>
          </div>
        )}

        {/* Header */}
        <header className="flex flex-col md:flex-row md:items-center justify-between gap-4 glass-panel p-6 rounded-3xl border border-slate-800 shadow-2xl">
          <div className="flex items-center gap-4">
            <div className="h-12 w-12 rounded-2xl bg-gradient-to-tr from-purple-600 via-indigo-600 to-blue-600 flex items-center justify-center font-bold text-2xl text-white shadow-lg shadow-purple-600/30">
              🎓
            </div>
            <div>
              <div className="flex items-center gap-2.5">
                <h1 className="text-2xl font-extrabold text-white tracking-tight">Student Roster Management</h1>
                <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider bg-purple-500/15 border border-purple-500/30 text-purple-300">
                  📅 Academic Year {academicYear}
                </span>
              </div>
              <p className="text-xs text-slate-400 mt-0.5">
                Manage Admission Profiles, Degree Cohorts, and Program Enrollments
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            {/* Program Dropdown Filter */}
            <select
              value={selectedProgramId}
              onChange={(e) => handleFilterChange(Number(e.target.value), selectedBatchYear)}
              className="bg-slate-900 border border-slate-800 rounded-xl px-3 py-2.5 text-xs font-bold text-purple-300 focus:outline-none focus:border-purple-500"
            >
              {programs.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </select>

            {/* Batch Dropdown Filter */}
            <select
              value={selectedBatchYear}
              onChange={(e) => handleFilterChange(selectedProgramId, Number(e.target.value))}
              className="bg-slate-900 border border-slate-800 rounded-xl px-3 py-2.5 text-xs font-bold text-purple-300 focus:outline-none focus:border-purple-500"
            >
              {batchYears.map((year) => (
                <option key={year} value={year}>
                  {year} Batch
                </option>
              ))}
            </select>

            <button
              onClick={() => setIsBulkOpen(true)}
              className="px-4 py-2.5 rounded-xl text-xs font-bold bg-slate-900 border border-slate-700 hover:bg-slate-800 text-slate-200 transition-all flex items-center gap-1.5"
            >
              ⚡ Bulk Promote / Enroll
            </button>

            <button
              onClick={() => setIsBulkImportOpen(true)}
              className="px-4 py-2.5 rounded-xl text-xs font-bold bg-slate-900 border border-slate-700 hover:bg-slate-800 text-slate-200 transition-all flex items-center gap-1.5"
            >
              📤 Bulk Import (CSV)
            </button>

            <button
              onClick={() => setIsModalOpen(true)}
              className="px-4 py-2.5 rounded-xl text-xs font-bold bg-purple-600 hover:bg-purple-500 text-white shadow-md shadow-purple-600/30 transition-all"
            >
              + Register Student
            </button>
          </div>
        </header>

        {error && (
          <div className="p-4 rounded-2xl bg-rose-500/10 border border-rose-500/30 text-rose-300 text-xs font-bold">
            {error}
          </div>
        )}

        {/* Student Table */}
        <div className="glass-panel p-6 rounded-3xl border border-slate-800 space-y-4">
          <div className="flex items-center justify-between border-b border-slate-800 pb-3">
            <h2 className="text-sm font-bold text-white uppercase tracking-wider flex items-center gap-2">
              <span>👤</span> Active Students ({students.length})
            </h2>
          </div>

          {loading ? (
            <div className="h-40 glass-card rounded-2xl animate-pulse"></div>
          ) : students.length === 0 ? (
            <div className="p-8 text-center text-xs text-slate-400">
              No students registered under this combination.
            </div>
          ) : (
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-slate-800 text-left text-slate-400">
                  <th className="py-3 px-3">Roll Number</th>
                  <th className="py-3 px-3">Student Name</th>
                  <th className="py-3 px-3">Degree Program</th>
                  <th className="py-3 px-3">Regulation Cohort</th>
                  <th className="py-3 px-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/60">
                {students.map((s) => {
                  const reg = regulations.find((r) => r.id === s.regulation_id);
                  const prog = programs.find((p) => p.id === reg?.program_id);

                  return (
                    <tr key={s.id} className="hover:bg-slate-800/20 transition-colors">
                      <td className="py-3.5 px-3 font-mono text-slate-200">{s.roll_no}</td>
                      <td className="py-3.5 px-3 font-semibold text-slate-200">{s.name}</td>
                      <td className="py-3.5 px-3 text-slate-300 font-semibold text-xs">
                        {prog?.name || "B.Sc. Computer Science"}
                      </td>
                      <td className="py-3.5 px-3">
                        <span className="text-xs font-bold uppercase text-purple-400 px-2.5 py-0.5 rounded-full bg-purple-500/10 border border-purple-500/20">
                          {reg?.code || "RCS2024"}
                        </span>
                      </td>
                      <td className="py-3.5 px-3 text-right">
                        <button
                          onClick={() => {
                            setEnrollStudentId(s.id);
                            setIsEnrollModalOpen(true);
                          }}
                          className="border border-slate-700 rounded-xl px-3 py-1.5 text-xs font-bold text-slate-300 hover:bg-slate-800 transition-all"
                        >
                          ⚡ Enroll in Course
                        </button>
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
          <div className="fixed inset-0 bg-black/70 backdrop-blur-sm z-50 flex items-center justify-center p-4">
            <div className="glass-panel max-w-md w-full p-6 rounded-3xl border border-slate-800 shadow-2xl space-y-6">
              <div className="flex items-center justify-between border-b border-slate-800 pb-3">
                <h3 className="text-base font-bold text-white">Register Student Profile</h3>
                <button onClick={() => setIsModalOpen(false)} className="text-slate-400 hover:text-white font-bold">
                  ✕
                </button>
              </div>

              <form onSubmit={handleCreateStudent} className="space-y-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-300 mb-1.5">Roll Number</label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. 24CS005"
                    value={rollNo}
                    onChange={(e) => setRollNo(e.target.value)}
                    className="w-full px-4 py-2.5 rounded-xl bg-slate-900 border border-slate-700 text-xs text-white focus:outline-none focus:border-purple-500"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-300 mb-1.5">Student Full Name</label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. Rohan Verma"
                    value={studentName}
                    onChange={(e) => setStudentName(e.target.value)}
                    className="w-full px-4 py-2.5 rounded-xl bg-slate-900 border border-slate-700 text-xs text-white focus:outline-none focus:border-purple-500"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-300 mb-1.5">Degree Program</label>
                  <select
                    value={targetProgramId}
                    onChange={(e) => setTargetProgramId(Number(e.target.value))}
                    className="w-full px-4 py-2.5 rounded-xl bg-slate-900 border border-slate-700 text-xs text-white font-semibold focus:outline-none focus:border-purple-500"
                  >
                    {programs.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-300 mb-1.5">Admission Batch Year</label>
                  <select
                    value={targetBatchYear}
                    onChange={(e) => setTargetBatchYear(Number(e.target.value))}
                    className="w-full px-4 py-2.5 rounded-xl bg-slate-900 border border-slate-700 text-xs text-white font-semibold focus:outline-none focus:border-purple-500"
                  >
                    {batchYears.map((year) => (
                      <option key={year} value={year}>
                        Batch {year}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="flex justify-end gap-3 pt-2">
                  <button
                    type="button"
                    onClick={() => setIsModalOpen(false)}
                    className="px-4 py-2 rounded-xl text-xs font-semibold bg-slate-800 text-slate-300 hover:bg-slate-700"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={busy}
                    className="px-5 py-2 rounded-xl text-xs font-semibold bg-purple-600 text-white hover:bg-purple-500 shadow-md shadow-purple-600/30 disabled:opacity-50"
                  >
                    {busy ? "Registering..." : "Register Profile"}
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}

        {/* Modal: Enroll Student */}
        {isEnrollModalOpen && (
          <div className="fixed inset-0 bg-black/70 backdrop-blur-sm z-50 flex items-center justify-center p-4">
            <div className="glass-panel max-w-md w-full p-6 rounded-3xl border border-slate-800 shadow-2xl space-y-6">
              <div className="flex items-center justify-between border-b border-slate-800 pb-3">
                <h3 className="text-base font-bold text-white">Enroll in Course</h3>
                <button onClick={() => setIsEnrollModalOpen(false)} className="text-slate-400 hover:text-white font-bold">
                  ✕
                </button>
              </div>

              <form onSubmit={handleEnrollStudent} className="space-y-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-300 mb-1.5">Select Course</label>
                  <select
                    required
                    value={enrollCourseId}
                    onChange={(e) => setEnrollCourseId(Number(e.target.value))}
                    className="w-full px-4 py-2.5 rounded-xl bg-slate-900 border border-slate-700 text-xs text-white focus:outline-none focus:border-purple-500"
                  >
                    <option value="">-- Choose Course --</option>
                    {courses.map((c) => (
                      <option key={c.id} value={c.id}>
                        [{c.code}] {c.title}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-300 mb-1.5">Term / Semester</label>
                  <select
                    value={enrollTerm}
                    onChange={(e) => setEnrollTerm(e.target.value)}
                    className="w-full px-4 py-2.5 rounded-xl bg-slate-900 border border-slate-700 text-xs text-white focus:outline-none"
                  >
                    <option value={`${academicYear.split("-")[0]}-Odd`}>
                      {academicYear} - Odd Semester
                    </option>
                    <option value={`${academicYear.split("-")[0]}-Even`}>
                      {academicYear} - Even Semester
                    </option>
                  </select>
                </div>

                <div className="flex justify-end gap-3 pt-2">
                  <button
                    type="button"
                    onClick={() => setIsEnrollModalOpen(false)}
                    className="px-4 py-2 rounded-xl text-xs font-semibold bg-slate-800 text-slate-300 hover:bg-slate-700"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={enrollBusy}
                    className="px-5 py-2 rounded-xl text-xs font-semibold bg-purple-600 text-white hover:bg-purple-500 shadow-md"
                  >
                    {enrollBusy ? "Enrolling..." : "Enroll Student"}
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}

        {/* Modal: Bulk Promote / Enroll */}
        {isBulkOpen && (
          <div className="fixed inset-0 bg-black/70 backdrop-blur-sm z-50 flex items-center justify-center p-4">
            <div className="glass-panel max-w-md w-full p-6 rounded-3xl border border-slate-800 shadow-2xl space-y-6">
              <div className="flex items-center justify-between border-b border-slate-800 pb-3">
                <h3 className="text-base font-bold text-white">Bulk Program Promotion & Course Enrollment</h3>
                <button onClick={() => setIsBulkOpen(false)} className="text-slate-400 hover:text-white font-bold">
                  ✕
                </button>
              </div>

              <form onSubmit={handleBulkEnroll} className="space-y-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-300 mb-1.5">Select Degree Program</label>
                  <select
                    required
                    value={bulkProgramId}
                    onChange={(e) => handleBulkSelectionsChange(Number(e.target.value), bulkBatchYear)}
                    className="w-full px-4 py-2.5 rounded-xl bg-slate-900 border border-slate-700 text-xs text-white focus:outline-none"
                  >
                    {programs.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-300 mb-1.5">Select Admission Batch</label>
                  <select
                    required
                    value={bulkBatchYear}
                    onChange={(e) => handleBulkSelectionsChange(bulkProgramId, Number(e.target.value))}
                    className="w-full px-4 py-2.5 rounded-xl bg-slate-900 border border-slate-700 text-xs text-white focus:outline-none"
                  >
                    {batchYears.map((year) => (
                      <option key={year} value={year}>
                        Batch {year}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-300 mb-1.5">Select Promotion Course</label>
                  <select
                    required
                    value={bulkCourseId}
                    onChange={(e) => setBulkCourseId(Number(e.target.value))}
                    className="w-full px-4 py-2.5 rounded-xl bg-slate-900 border border-slate-700 text-xs text-white focus:outline-none"
                  >
                    <option value="">-- Choose Course --</option>
                    {bulkCourses.map((c) => (
                      <option key={c.id} value={c.id}>
                        [{c.code}] {c.title} (Semester {c.semester})
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-300 mb-1.5">Term / Semester</label>
                  <select
                    value={bulkTerm}
                    onChange={(e) => setBulkTerm(e.target.value)}
                    className="w-full px-4 py-2.5 rounded-xl bg-slate-900 border border-slate-700 text-xs text-white focus:outline-none"
                  >
                    <option value={`${academicYear.split("-")[0]}-Odd`}>
                      {academicYear} - Odd Semester
                    </option>
                    <option value={`${academicYear.split("-")[0]}-Even`}>
                      {academicYear} - Even Semester
                    </option>
                  </select>
                </div>

                <div className="flex justify-end gap-3 pt-2">
                  <button
                    type="button"
                    onClick={() => setIsBulkOpen(false)}
                    className="px-4 py-2 rounded-xl text-xs font-semibold bg-slate-800 text-slate-300 hover:bg-slate-700"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={bulkBusy}
                    className="px-5 py-2 rounded-xl text-xs font-semibold bg-purple-600 text-white hover:bg-purple-500 shadow-md"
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
          <div className="fixed inset-0 bg-black/70 backdrop-blur-sm z-50 flex items-center justify-center p-4">
            <div className="glass-panel max-w-lg w-full p-6 rounded-3xl border border-slate-800 shadow-2xl space-y-6">
              <div className="flex items-center justify-between border-b border-slate-800 pb-3">
                <div>
                  <h3 className="text-base font-bold text-white">Bulk Import Student Profiles</h3>
                  <p className="text-[10px] text-slate-400 mt-0.5">Register multiple student admission profiles in one go</p>
                </div>
                <button onClick={() => setIsBulkImportOpen(false)} className="text-slate-400 hover:text-white font-bold">
                  ✕
                </button>
              </div>

              <form onSubmit={handleBulkImportStudents} className="space-y-4">
                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-semibold text-slate-300 mb-1.5">Target Degree Program</label>
                    <select
                      required
                      value={bulkImportProgramId}
                      onChange={(e) => setBulkImportProgramId(Number(e.target.value))}
                      className="w-full px-4 py-2.5 rounded-xl bg-slate-900 border border-slate-700 text-xs text-white focus:outline-none"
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
                    <label className="block text-xs font-semibold text-slate-300 mb-1.5">Admission Batch Year</label>
                    <select
                      required
                      value={bulkImportBatchYear}
                      onChange={(e) => setBulkImportBatchYear(Number(e.target.value))}
                      className="w-full px-4 py-2.5 rounded-xl bg-slate-900 border border-slate-700 text-xs text-white focus:outline-none"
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
                    <label className="block text-xs font-semibold text-slate-300">Paste Student CSV List</label>
                    <span className="text-[10px] text-slate-500 font-mono">Format: RollNumber, Full Name</span>
                  </div>
                  <textarea
                    required
                    rows={8}
                    value={bulkCsvData}
                    onChange={(e) => setBulkCsvData(e.target.value)}
                    placeholder={`e.g.\n26CS001, Aarav Sharma\n26CS002, Diya Patel\n26CS003, Vikram Malhotra`}
                    className="w-full px-4 py-2.5 rounded-xl bg-slate-900 border border-slate-700 text-xs text-white focus:outline-none font-mono placeholder:text-slate-600"
                  />
                </div>

                <div className="flex justify-end gap-3 pt-2">
                  <button
                    type="button"
                    onClick={() => setIsBulkImportOpen(false)}
                    className="px-4 py-2 rounded-xl text-xs font-semibold bg-slate-800 text-slate-300 hover:bg-slate-700"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={bulkImportBusy}
                    className="px-5 py-2 rounded-xl text-xs font-semibold bg-purple-600 text-white hover:bg-purple-500 shadow-md"
                  >
                    {bulkImportBusy ? "Importing..." : "📤 Import Roster"}
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
