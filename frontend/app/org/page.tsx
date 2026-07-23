"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { api } from "@/lib/api";

type Dept = { id: number; name: string; code: string };
type Program = { id: number; name: string; department_id: number };
type Regulation = { id: number; code: string; year: number; program_id: number };

export default function OrgPage() {
  const [depts, setDepts] = useState<Dept[]>([]);
  const [programs, setPrograms] = useState<Program[]>([]);
  const [regulations, setRegulations] = useState<Regulation[]>([]);
  const [loading, setLoading] = useState(true);
  const [seeding, setSeeding] = useState(false);
  const [toast, setToast] = useState("");

  const [academicYear, setAcademicYear] = useState("2026-2027");
  const [selectedDeptFilter, setSelectedDeptFilter] = useState<number | null>(null);

  // Modal States
  const [isDeptModalOpen, setIsDeptModalOpen] = useState(false);
  const [deptName, setDeptName] = useState("");
  const [deptCode, setDeptCode] = useState("");

  const [isProgModalOpen, setIsProgModalOpen] = useState(false);
  const [selectedDeptId, setSelectedDeptId] = useState<number | "">("");
  const [progName, setProgName] = useState("");

  const [isRegModalOpen, setIsRegModalOpen] = useState(false);
  const [selectedProgId, setSelectedProgId] = useState<number | "">("");
  const [regCode, setRegCode] = useState("");
  const [regYear, setRegYear] = useState(2024);

  useEffect(() => {
    loadData();
    if (typeof window !== "undefined") {
      const yr = localStorage.getItem("obe_academic_year") || "2026-2027";
      setAcademicYear(yr);
      const listener = () => {
        setAcademicYear(localStorage.getItem("obe_academic_year") || "2026-2027");
      };
      window.addEventListener("academic_year_changed", listener);
      return () => window.removeEventListener("academic_year_changed", listener);
    }
  }, []);

  useEffect(() => {
    if (toast) {
      const timer = setTimeout(() => setToast(""), 4000);
      return () => clearTimeout(timer);
    }
  }, [toast]);

  async function loadData() {
    setLoading(true);
    try {
      const [dList, pList, rList] = await Promise.all([
        api.listDepartments().catch(() => []),
        api.listPrograms().catch(() => []),
        api.listRegulations().catch(() => []),
      ]);
      setDepts(dList);
      setPrograms(pList);
      setRegulations(rList);
    } finally {
      setLoading(false);
    }
  }

  async function handleSeedDemoData() {
    setSeeding(true);
    try {
      await api.seedOrg();
      await loadData();
      setToast("✓ Successfully populated standard Computer Science department, RCS2024 regulation, courses, & sample marks!");
    } catch {
      setToast("Failed to seed academic data");
    } finally {
      setSeeding(false);
    }
  }

  async function handleDeleteDept(id: number) {
    if (!confirm("Are you sure you want to delete this Department? This will delete all linked programs and regulations!")) return;
    try {
      await api.deleteDepartment(id);
      setToast("Department deleted successfully!");
      await loadData();
    } catch (e: any) {
      alert("Failed to delete Department. It might have active dependent courses or students.");
    }
  }

  async function handleDeleteProg(id: number) {
    if (!confirm("Are you sure you want to delete this Program?")) return;
    try {
      await api.deleteProgram(id);
      setToast("Program deleted successfully!");
      await loadData();
    } catch (e: any) {
      alert("Failed to delete Program. It might have active dependent regulations.");
    }
  }

  async function handleDeleteReg(id: number) {
    if (!confirm("Are you sure you want to delete this Regulation?")) return;
    try {
      await api.deleteRegulation(id);
      setToast("Regulation deleted successfully!");
      await loadData();
    } catch (e: any) {
      alert("Failed to delete Regulation. It might have active courses, marks, or students.");
    }
  }

  async function handleCreateDept(e: React.FormEvent) {
    e.preventDefault();
    if (!deptName || !deptCode) return;
    try {
      const newDept = await api.createDepartment({ name: deptName, code: deptCode.toUpperCase() });
      setDepts((prev) => [...prev, newDept]);
      setDeptName("");
      setDeptCode("");
      setIsDeptModalOpen(false);
      setToast(`Department ${newDept.code} created!`);
    } catch (err: unknown) {
      alert(err instanceof Error ? err.message : "Failed to create department");
    }
  }

  async function handleCreateProg(e: React.FormEvent) {
    e.preventDefault();
    if (!selectedDeptId || !progName) return;
    try {
      const newProg = await api.createProgram({ department_id: Number(selectedDeptId), name: progName });
      setPrograms((prev) => [...prev, newProg]);
      setProgName("");
      setIsProgModalOpen(false);
      setToast(`Degree Program ${newProg.name} created!`);
    } catch (err: unknown) {
      alert(err instanceof Error ? err.message : "Failed to create program");
    }
  }

  async function handleCreateReg(e: React.FormEvent) {
    e.preventDefault();
    if (!selectedProgId || !regCode) return;
    try {
      const newReg = await api.createRegulation({ program_id: Number(selectedProgId), code: regCode.toUpperCase(), year: Number(regYear) });
      setRegulations((prev) => [...prev, newReg]);
      setRegCode("");
      setIsRegModalOpen(false);
      setToast(`Regulation ${newReg.code} created!`);
    } catch (err: unknown) {
      alert(err instanceof Error ? err.message : "Failed to create regulation");
    }
  }

  return (
    <div className="min-h-screen bg-[#090d16] text-slate-100 p-6 md:p-10 relative overflow-hidden space-y-8">
      {/* Ambient Lighting */}
      <div className="glow-effect top-10 left-1/4 !bg-[radial-gradient(circle,rgba(59,130,246,0.18)_0%,rgba(0,0,0,0)_70%)]"></div>
      <div className="glow-effect bottom-20 right-10 !bg-[radial-gradient(circle,rgba(168,85,247,0.18)_0%,rgba(0,0,0,0)_70%)]"></div>

      <div className="max-w-7xl mx-auto space-y-8 relative z-10">
         {/* Toast Notification */}
         {toast && (
           <div className="fixed top-20 right-5 z-[9999] animate-bounce p-4 rounded-2xl bg-emerald-500/20 border border-emerald-500/40 text-emerald-300 text-xs font-bold shadow-2xl flex items-center gap-3 backdrop-blur-md">
            <span className="w-2 h-2 rounded-full bg-emerald-400 animate-ping"></span>
            <span>{toast}</span>
            <button onClick={() => setToast("")} className="text-emerald-400 hover:text-white font-bold ml-2">
              ✕
            </button>
          </div>
        )}

        {/* Top Header */}
        <header className="flex flex-col md:flex-row md:items-center justify-between gap-4 glass-panel p-6 rounded-3xl border border-slate-800 shadow-2xl">
          <div className="flex items-center gap-4">
            <div className="h-12 w-12 rounded-2xl bg-gradient-to-tr from-blue-600 via-indigo-600 to-purple-600 flex items-center justify-center font-bold text-2xl text-white shadow-lg shadow-indigo-600/30">
              🏢
            </div>
            <div>
              <div className="flex items-center gap-2.5">
                <h1 className="text-2xl font-extrabold text-white tracking-tight">Organization Structure</h1>
                <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider bg-purple-500/15 border border-purple-500/30 text-purple-300">
                  📅 Academic Year {academicYear}
                </span>
              </div>
              <p className="text-xs text-slate-400 mt-0.5">
                Manage Departments, Degree Programs, and Curriculum Regulations
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <button
              onClick={() => setIsDeptModalOpen(true)}
              className="px-3.5 py-2 rounded-xl text-xs font-bold bg-slate-900 border border-slate-800 hover:bg-slate-800 text-slate-200 transition-all"
            >
              + Dept
            </button>
            <button
              onClick={() => setIsProgModalOpen(true)}
              className="px-3.5 py-2 rounded-xl text-xs font-bold bg-slate-900 border border-slate-800 hover:bg-slate-800 text-slate-200 transition-all"
            >
              + Program
            </button>
            <button
              onClick={() => setIsRegModalOpen(true)}
              className="px-3.5 py-2 rounded-xl text-xs font-bold bg-purple-600 hover:bg-purple-500 text-white shadow-md shadow-purple-600/30 transition-all"
            >
              + Regulation
            </button>
            <button
              onClick={handleSeedDemoData}
              disabled={seeding}
              className="px-3.5 py-2 rounded-xl text-xs font-bold bg-emerald-600/20 text-emerald-300 border border-emerald-500/30 hover:bg-emerald-600/30 transition-all disabled:opacity-50"
            >
              {seeding ? "..." : "🌱 Seed Standard Setup"}
            </button>
          </div>
        </header>

        {/* Empty State Banner */}
        {!loading && depts.length === 0 && (
          <div className="glass-panel p-8 rounded-3xl border border-purple-500/30 bg-purple-500/5 text-center space-y-4 max-w-2xl mx-auto">
            <div className="w-16 h-16 rounded-2xl bg-purple-500/10 border border-purple-500/30 flex items-center justify-center text-3xl mx-auto">
              🌱
            </div>
            <h3 className="text-xl font-extrabold text-white">Welcome to Your College Workspace!</h3>
            <p className="text-xs text-slate-300 max-w-lg mx-auto leading-relaxed">
              Your college tenant currently has 0 registered departments. You can create custom departments using the buttons above or bootstrap standard computer science data in 1 click!
            </p>
            <button
              onClick={handleSeedDemoData}
              disabled={seeding}
              className="px-6 py-3 rounded-2xl text-xs font-extrabold bg-gradient-to-r from-emerald-600 via-teal-600 to-indigo-600 text-white shadow-xl shadow-emerald-600/30 hover:scale-105 transition-all disabled:opacity-50"
            >
              {seeding ? "Populating Workspace..." : "🚀 Populate Standard College Data in 1-Click"}
            </button>
          </div>
        )}

        {/* Departments, Programs, Regulations Grid */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {/* Departments Column */}
          <div className="glass-panel p-6 rounded-3xl border border-slate-800 space-y-4">
            <div className="flex items-center justify-between border-b border-slate-800 pb-3">
              <div className="flex items-center gap-2">
                <h2 className="text-sm font-bold text-white uppercase tracking-wider flex items-center gap-2">
                  <span>🏢</span> Departments ({depts.length})
                </h2>
                {selectedDeptFilter !== null && (
                  <button
                    onClick={() => setSelectedDeptFilter(null)}
                    className="text-[10px] bg-purple-500/20 text-purple-300 px-2 py-0.5 rounded-full hover:bg-purple-500/30 transition-all font-bold"
                  >
                    Clear ✕
                  </button>
                )}
              </div>
              <button onClick={() => setIsDeptModalOpen(true)} className="text-xs font-bold text-purple-400 hover:underline">
                + Add
              </button>
            </div>

            <div className="space-y-3">
              {depts.map((d) => (
                <div
                  key={d.id}
                  onClick={() => setSelectedDeptFilter(selectedDeptFilter === d.id ? null : d.id)}
                  className={`p-4 rounded-2xl cursor-pointer flex items-center justify-between border transition-all ${
                    selectedDeptFilter === d.id
                      ? "bg-purple-600/10 border-purple-500 shadow-lg shadow-purple-500/10"
                      : "bg-slate-900/80 border-slate-800 hover:border-slate-700"
                  }`}
                >
                  <div>
                    <h3 className="text-sm font-bold text-white">{d.name}</h3>
                    <span className="text-[10px] font-mono font-bold text-purple-400">{d.code}</span>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        handleDeleteDept(d.id);
                      }}
                      className="text-[10px] uppercase tracking-wider font-extrabold text-rose-500 hover:text-rose-400 bg-rose-500/10 border border-rose-500/20 px-2 py-1 rounded-lg transition-all"
                    >
                      Delete
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Degree Programs Column */}
          <div className="glass-panel p-6 rounded-3xl border border-slate-800 space-y-4">
            <div className="flex items-center justify-between border-b border-slate-800 pb-3">
              <h2 className="text-sm font-bold text-white uppercase tracking-wider flex items-center gap-2">
                <span>🎓</span> Degree Programs ({programs.filter(p => selectedDeptFilter === null || p.department_id === selectedDeptFilter).length})
              </h2>
              <button onClick={() => setIsProgModalOpen(true)} className="text-xs font-bold text-purple-400 hover:underline">
                + Add
              </button>
            </div>

            <div className="space-y-3">
              {programs
                .filter((p) => selectedDeptFilter === null || p.department_id === selectedDeptFilter)
                .map((p) => (
                  <div key={p.id} className="p-4 rounded-2xl bg-slate-900/80 border border-slate-800 flex items-center justify-between">
                    <div>
                      <h3 className="text-sm font-bold text-white">{p.name}</h3>
                      <span className="text-[10px] text-slate-500 font-medium">Dept ID #{p.department_id}</span>
                    </div>
                    <div className="flex items-center gap-3 shrink-0">
                      <Link href="/courses" className="text-xs font-bold text-cyan-400 hover:underline">
                        Courses
                      </Link>
                      <button
                        onClick={() => handleDeleteProg(p.id)}
                        className="text-[10px] uppercase tracking-wider font-extrabold text-rose-500 hover:text-rose-400 bg-rose-500/10 border border-rose-500/20 px-2 py-1 rounded-lg transition-all"
                      >
                        Delete
                      </button>
                    </div>
                  </div>
                ))}
            </div>
          </div>

          {/* Regulations Column */}
          <div className="glass-panel p-6 rounded-3xl border border-slate-800 space-y-4">
            <div className="flex items-center justify-between border-b border-slate-800 pb-3">
              <h2 className="text-sm font-bold text-white uppercase tracking-wider flex items-center gap-2">
                <span>📜</span> Regulations ({regulations.filter(r => selectedDeptFilter === null || programs.filter(p => p.department_id === selectedDeptFilter).some(p => p.id === r.program_id)).length})
              </h2>
              <button onClick={() => setIsRegModalOpen(true)} className="text-xs font-bold text-purple-400 hover:underline">
                + Add
              </button>
            </div>

            <div className="space-y-3">
              {regulations
                .filter((r) => {
                  if (selectedDeptFilter === null) return true;
                  const matchingProgs = programs.filter((p) => p.department_id === selectedDeptFilter);
                  return matchingProgs.some((p) => p.id === r.program_id);
                })
                .map((r) => (
                <div key={r.id} className="p-4 rounded-2xl bg-slate-900/80 border border-slate-800 flex items-center justify-between">
                  <div>
                    <h3 className="text-sm font-bold text-white">{r.code}</h3>
                    <span className="text-[10px] text-slate-400 font-medium">Year {r.year}</span>
                  </div>
                  <div className="flex items-center gap-3 shrink-0">
                    <Link href={`/regulations/${r.id}/cqi`} className="text-xs font-bold text-purple-300 hover:underline">
                      CQI
                    </Link>
                    <button
                      onClick={() => handleDeleteReg(r.id)}
                      className="text-[10px] uppercase tracking-wider font-extrabold text-rose-500 hover:text-rose-400 bg-rose-500/10 border border-rose-500/20 px-2 py-1 rounded-lg transition-all"
                    >
                      Delete
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* Modal: Create Department */}
        {isDeptModalOpen && (
          <div className="fixed inset-0 bg-black/70 backdrop-blur-sm z-50 flex items-center justify-center p-4">
            <div className="glass-panel max-w-md w-full p-6 rounded-3xl border border-slate-800 shadow-2xl space-y-6">
              <div className="flex items-center justify-between border-b border-slate-800 pb-3">
                <h3 className="text-base font-bold text-white">Create Department</h3>
                <button onClick={() => setIsDeptModalOpen(false)} className="text-slate-400 hover:text-white font-bold">
                  ✕
                </button>
              </div>

              <form onSubmit={handleCreateDept} className="space-y-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-300 mb-1.5">Department Name</label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. Computer Science & Engineering"
                    value={deptName}
                    onChange={(e) => setDeptName(e.target.value)}
                    className="w-full px-4 py-2.5 rounded-xl bg-slate-900 border border-slate-700 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-purple-500"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-300 mb-1.5">Department Code</label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. CS"
                    value={deptCode}
                    onChange={(e) => setDeptCode(e.target.value)}
                    className="w-full px-4 py-2.5 rounded-xl bg-slate-900 border border-slate-700 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-purple-500 uppercase font-mono"
                  />
                </div>

                <div className="flex justify-end gap-3 pt-2">
                  <button
                    type="button"
                    onClick={() => setIsDeptModalOpen(false)}
                    className="px-4 py-2 rounded-xl text-xs font-semibold bg-slate-800 text-slate-300 hover:bg-slate-700"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    className="px-5 py-2 rounded-xl text-xs font-semibold bg-purple-600 text-white hover:bg-purple-500 shadow-md shadow-purple-600/30"
                  >
                    Save Department
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}

        {/* Modal: Create Degree Program */}
        {isProgModalOpen && (
          <div className="fixed inset-0 bg-black/70 backdrop-blur-sm z-50 flex items-center justify-center p-4">
            <div className="glass-panel max-w-md w-full p-6 rounded-3xl border border-slate-800 shadow-2xl space-y-6">
              <div className="flex items-center justify-between border-b border-slate-800 pb-3">
                <h3 className="text-base font-bold text-white">Create Degree Program</h3>
                <button onClick={() => setIsProgModalOpen(false)} className="text-slate-400 hover:text-white font-bold">
                  ✕
                </button>
              </div>

              <form onSubmit={handleCreateProg} className="space-y-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-300 mb-1.5">Select Department</label>
                  <select
                    required
                    value={selectedDeptId}
                    onChange={(e) => setSelectedDeptId(Number(e.target.value))}
                    className="w-full px-4 py-2.5 rounded-xl bg-slate-900 border border-slate-700 text-xs text-white focus:outline-none focus:border-purple-500"
                  >
                    <option value="">-- Choose Department --</option>
                    {depts.map((d) => (
                      <option key={d.id} value={d.id}>
                        {d.code} — {d.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-300 mb-1.5">Program Name</label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. B.Sc. Computer Science"
                    value={progName}
                    onChange={(e) => setProgName(e.target.value)}
                    className="w-full px-4 py-2.5 rounded-xl bg-slate-900 border border-slate-700 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-purple-500"
                  />
                </div>

                <div className="flex justify-end gap-3 pt-2">
                  <button
                    type="button"
                    onClick={() => setIsProgModalOpen(false)}
                    className="px-4 py-2 rounded-xl text-xs font-semibold bg-slate-800 text-slate-300 hover:bg-slate-700"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    className="px-5 py-2 rounded-xl text-xs font-semibold bg-purple-600 text-white hover:bg-purple-500 shadow-md shadow-purple-600/30"
                  >
                    Save Program
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}

        {/* Modal: Create Regulation */}
        {isRegModalOpen && (
          <div className="fixed inset-0 bg-black/70 backdrop-blur-sm z-50 flex items-center justify-center p-4">
            <div className="glass-panel max-w-md w-full p-6 rounded-3xl border border-slate-800 shadow-2xl space-y-6">
              <div className="flex items-center justify-between border-b border-slate-800 pb-3">
                <h3 className="text-base font-bold text-white">Create Curriculum Regulation</h3>
                <button onClick={() => setIsRegModalOpen(false)} className="text-slate-400 hover:text-white font-bold">
                  ✕
                </button>
              </div>

              <form onSubmit={handleCreateReg} className="space-y-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-300 mb-1.5">Select Program</label>
                  <select
                    required
                    value={selectedProgId}
                    onChange={(e) => setSelectedProgId(Number(e.target.value))}
                    className="w-full px-4 py-2.5 rounded-xl bg-slate-900 border border-slate-700 text-xs text-white focus:outline-none focus:border-purple-500"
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
                  <label className="block text-xs font-semibold text-slate-300 mb-1.5">Regulation Code</label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. RCS2025"
                    value={regCode}
                    onChange={(e) => setRegCode(e.target.value)}
                    className="w-full px-4 py-2.5 rounded-xl bg-slate-900 border border-slate-700 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-purple-500 uppercase font-mono"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-300 mb-1.5">Regulation Year</label>
                  <input
                    type="number"
                    required
                    value={regYear}
                    onChange={(e) => setRegYear(Number(e.target.value))}
                    className="w-full px-4 py-2.5 rounded-xl bg-slate-900 border border-slate-700 text-xs text-white focus:outline-none focus:border-purple-500 font-mono"
                  />
                </div>

                <div className="flex justify-end gap-3 pt-2">
                  <button
                    type="button"
                    onClick={() => setIsRegModalOpen(false)}
                    className="px-4 py-2 rounded-xl text-xs font-semibold bg-slate-800 text-slate-300 hover:bg-slate-700"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    className="px-5 py-2 rounded-xl text-xs font-semibold bg-purple-600 text-white hover:bg-purple-500 shadow-md shadow-purple-600/30"
                  >
                    Save Regulation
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
