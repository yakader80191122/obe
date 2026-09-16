"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { api } from "@/lib/api";

type Dept = {
  id: number;
  name: string;
  code: string;
};

type Program = {
  id: number;
  name: string;
  department_id: number;
};

type Regulation = {
  id: number;
  code: string;
  year: number;
  program_id: number;
};

export default function OrgPage() {
  const [depts, setDepts] = useState<Dept[]>([]);
  const [programs, setPrograms] = useState<Program[]>([]);
  const [regulations, setRegulations] = useState<Regulation[]>([]);
  
  const [loading, setLoading] = useState(true);
  const [seeding, setSeeding] = useState(false);
  const [toast, setToast] = useState("");

  const [academicYear, setAcademicYear] = useState("2026-2027");
  const [selectedDeptFilter, setSelectedDeptFilter] = useState<number | null>(null);
  const [selectedProgFilter, setSelectedProgFilter] = useState<number | null>(null);

  // Pagination states
  const [deptPage, setDeptPage] = useState(1);
  const [progPage, setProgPage] = useState(1);
  const [regPage, setRegPage] = useState(1);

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

  // Logo & Branding Modal State
  const [currentUser, setCurrentUser] = useState<any>(null);
  const [isLogoModalOpen, setIsLogoModalOpen] = useState(false);
  const [logoUrl, setLogoUrl] = useState("");
  const [primaryColor, setPrimaryColor] = useState("#6366f1");
  const [uploadingLogo, setUploadingLogo] = useState(false);

  useEffect(() => {
    api.me().then((me) => {
      setCurrentUser(me);
      if (me.college_logo_url) setLogoUrl(me.college_logo_url);
      if (me.college_primary_color) setPrimaryColor(me.college_primary_color);
    }).catch(() => {});
  }, []);

  useEffect(() => {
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

  function handleLogoFileUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 3 * 1024 * 1024) {
      alert("Image size should be under 3MB for fast loading.");
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === "string") {
        setLogoUrl(reader.result);
      }
    };
    reader.readAsDataURL(file);
  }

  async function handleSaveBranding(e: React.FormEvent) {
    e.preventDefault();
    if (!currentUser?.college_id) {
      alert("No institution linked to your current login session.");
      return;
    }
    setUploadingLogo(true);
    try {
      await api.updateCollege(currentUser.college_id, {
        logo_url: logoUrl,
        primary_color: primaryColor,
      });
      setToast("✓ College Logo & Branding updated successfully!");
      setIsLogoModalOpen(false);
      window.dispatchEvent(new Event("user_updated"));
    } catch (err: unknown) {
      alert(err instanceof Error ? err.message : "Failed to update branding");
    } finally {
      setUploadingLogo(false);
    }
  }

  // Load departments when page changes
  useEffect(() => {
    fetchDepts();
  }, [deptPage]);

  // Load programs when page or department filter changes
  useEffect(() => {
    fetchPrograms();
  }, [progPage, selectedDeptFilter]);

  // Load regulations when page or program filter changes
  useEffect(() => {
    fetchRegulations();
  }, [regPage, selectedProgFilter, selectedDeptFilter]);

  async function fetchDepts() {
    setLoading(true);
    try {
      const list = await api.listDepartments(deptPage, 5).catch(() => []);
      setDepts(list);
    } finally {
      setLoading(false);
    }
  }

  async function fetchPrograms() {
    setLoading(true);
    try {
      const list = await api.listPrograms(progPage, 5, selectedDeptFilter || undefined).catch(() => []);
      setPrograms(list);
    } finally {
      setLoading(false);
    }
  }

  async function fetchRegulations() {
    setLoading(true);
    try {
      let list = [];
      if (selectedProgFilter) {
        list = await api.listRegulations(regPage, 5, selectedProgFilter).catch(() => []);
      } else if (selectedDeptFilter) {
        const matchingProgs = await api.listPrograms(1, 100, selectedDeptFilter).catch(() => []);
        const allRegs = [];
        for (const p of matchingProgs) {
          const rList = await api.listRegulations(1, 50, p.id).catch(() => []);
          allRegs.push(...rList);
        }
        list = allRegs.slice((regPage - 1) * 5, regPage * 5);
      } else {
        list = await api.listRegulations(regPage, 5).catch(() => []);
      }
      setRegulations(list);
    } finally {
      setLoading(false);
    }
  }

  async function handleSeedDemoData() {
    setSeeding(true);
    try {
      await api.seedOrg();
      setDeptPage(1);
      progPage === 1 ? fetchPrograms() : setProgPage(1);
      regPage === 1 ? fetchRegulations() : setRegPage(1);
      await fetchDepts();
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
      if (selectedDeptFilter === id) setSelectedDeptFilter(null);
      fetchDepts();
    } catch (e: any) {
      alert("Failed to delete Department. It might have active dependent courses or students.");
    }
  }

  async function handleDeleteProg(id: number) {
    if (!confirm("Are you sure you want to delete this Program?")) return;
    try {
      await api.deleteProgram(id);
      setToast("Program deleted successfully!");
      if (selectedProgFilter === id) setSelectedProgFilter(null);
      fetchPrograms();
    } catch (e: any) {
      alert("Failed to delete Program. It might have active dependent regulations.");
    }
  }

  async function handleDeleteReg(id: number) {
    if (!confirm("Are you sure you want to delete this Regulation?")) return;
    try {
      await api.deleteRegulation(id);
      setToast("Regulation deleted successfully!");
      fetchRegulations();
    } catch (e: any) {
      alert("Failed to delete Regulation. It might have active courses, marks, or students.");
    }
  }

  async function handleCreateDept(e: React.FormEvent) {
    e.preventDefault();
    if (!deptName || !deptCode) return;
    try {
      const newDept = await api.createDepartment({ name: deptName, code: deptCode.toUpperCase() });
      setDeptName("");
      setDeptCode("");
      setIsDeptModalOpen(false);
      setToast(`Department ${newDept.code} created!`);
      fetchDepts();
    } catch (err: unknown) {
      alert(err instanceof Error ? err.message : "Failed to create department");
    }
  }

  async function handleCreateProg(e: React.FormEvent) {
    e.preventDefault();
    if (!selectedDeptId || !progName) return;
    try {
      const newProg = await api.createProgram({ department_id: Number(selectedDeptId), name: progName });
      setProgName("");
      setSelectedDeptId("");
      setIsProgModalOpen(false);
      setToast(`Program ${newProg.name} created!`);
      fetchPrograms();
    } catch (err: unknown) {
      alert(err instanceof Error ? err.message : "Failed to create program");
    }
  }

  async function handleCreateReg(e: React.FormEvent) {
    e.preventDefault();
    if (!selectedProgId || !regCode || !regYear) return;
    try {
      const newReg = await api.createRegulation({
        program_id: Number(selectedProgId),
        code: regCode.toUpperCase(),
        year: Number(regYear)
      });
      setRegCode("");
      setRegYear(2024);
      setSelectedProgId("");
      setIsRegModalOpen(false);
      setToast(`Regulation ${newReg.code} created!`);
      fetchRegulations();
    } catch (err: unknown) {
      alert(err instanceof Error ? err.message : "Failed to create regulation");
    }
  }

  return (
    <div className="min-h-screen bg-[#090d16] text-slate-100 p-6 md:p-10 relative overflow-hidden space-y-8">
      {/* Ambient Glow */}
      <div className="glow-effect top-10 left-1/3 !bg-[radial-gradient(circle,rgba(168,85,247,0.18)_0%,rgba(0,0,0,0)_70%)]"></div>

      <div className="max-w-6xl mx-auto space-y-6 relative z-10">
        {/* Toast */}
        {toast && (
          <div className="fixed top-20 right-5 z-[9999] animate-bounce p-4 rounded-2xl bg-purple-500/20 border border-purple-500/40 text-purple-300 text-xs font-bold shadow-2xl flex items-center gap-3 backdrop-blur-md">
            <span className="w-2 h-2 rounded-full bg-purple-400 animate-ping"></span>
            <span>{toast}</span>
            <button onClick={() => setToast("")} className="text-purple-400 hover:text-white font-bold ml-2">
              ✕
            </button>
          </div>
        )}

        {/* Header */}
        <header className="flex flex-col md:flex-row md:items-center justify-between gap-4 glass-panel p-6 rounded-3xl border border-slate-800 shadow-2xl">
          <div className="flex items-center gap-4">
            <div className="h-12 w-12 rounded-2xl bg-gradient-to-tr from-purple-600 via-indigo-600 to-blue-600 flex items-center justify-center font-bold text-2xl text-white shadow-lg shadow-purple-600/30">
              🏢
            </div>
            <div>
              <div className="flex items-center gap-2.5">
                <h1 className="text-2xl font-extrabold text-white tracking-tight">Organization Structure</h1>
                <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-purple-500/10 border border-purple-500/35 text-purple-300">
                  Academic Year {academicYear}
                </span>
              </div>
              <p className="text-xs text-slate-400 mt-0.5">
                Configure Departments, Degrees, Syllabus Regulations and Academic Cohorts
              </p>
            </div>
          </div>

          <div className="flex items-center gap-3">
            <button
              onClick={() => setIsLogoModalOpen(true)}
              className="px-3.5 py-2 rounded-xl text-xs font-bold bg-gradient-to-r from-indigo-600 to-purple-600 hover:from-indigo-500 hover:to-purple-500 text-white shadow-md shadow-indigo-600/30 transition-all flex items-center gap-1.5"
            >
              <span>🖼️</span> Logo & Branding
            </button>
            <button
              onClick={() => setIsDeptModalOpen(true)}
              className="px-3.5 py-2 rounded-xl text-xs font-bold bg-purple-600 hover:bg-purple-500 text-white shadow-md shadow-purple-600/30 transition-all"
            >
              + Department
            </button>
            <button
              onClick={() => setIsProgModalOpen(true)}
              className="px-3.5 py-2 rounded-xl text-xs font-bold bg-slate-900 border border-slate-800 text-purple-400 hover:border-purple-600 transition-all"
            >
              + Program
            </button>
            <button
              onClick={() => setIsRegModalOpen(true)}
              className="px-3.5 py-2 rounded-xl text-xs font-bold bg-slate-900 border border-slate-800 text-purple-400 hover:border-purple-600 transition-all"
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
          <div className="glass-panel p-6 rounded-3xl border border-slate-800 space-y-4 flex flex-col justify-between min-h-[450px]">
            <div className="space-y-4">
              <div className="flex items-center justify-between border-b border-slate-800 pb-3">
                <div className="flex items-center gap-2">
                  <h2 className="text-sm font-bold text-white uppercase tracking-wider">
                    <span>🏢</span> Departments
                  </h2>
                  {selectedDeptFilter !== null && (
                    <button
                      onClick={() => {
                        setSelectedDeptFilter(null);
                        setSelectedProgFilter(null);
                        setProgPage(1);
                        setRegPage(1);
                      }}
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
                    onClick={() => {
                      setSelectedDeptFilter(selectedDeptFilter === d.id ? null : d.id);
                      setSelectedProgFilter(null);
                      setProgPage(1);
                      setRegPage(1);
                    }}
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

            {/* Pagination Controls */}
            <div className="flex items-center justify-between pt-4 border-t border-slate-800/60 mt-4">
              <button
                disabled={deptPage === 1}
                onClick={() => setDeptPage((p) => Math.max(1, p - 1))}
                className="px-3 py-1.5 rounded-lg text-[10px] font-bold uppercase tracking-wider bg-slate-900 border border-slate-800 text-slate-400 hover:text-white disabled:opacity-30 disabled:hover:text-slate-400"
              >
                ◀ Prev
              </button>
              <span className="text-xs font-semibold text-slate-500">Page {deptPage}</span>
              <button
                disabled={depts.length < 5}
                onClick={() => setDeptPage((p) => p + 1)}
                className="px-3 py-1.5 rounded-lg text-[10px] font-bold uppercase tracking-wider bg-slate-900 border border-slate-800 text-slate-400 hover:text-white disabled:opacity-30"
              >
                Next ▶
              </button>
            </div>
          </div>

          {/* Degree Programs Column */}
          <div className="glass-panel p-6 rounded-3xl border border-slate-800 space-y-4 flex flex-col justify-between min-h-[450px]">
            <div className="space-y-4">
              <div className="flex items-center justify-between border-b border-slate-800 pb-3">
                <div className="flex items-center gap-2">
                  <h2 className="text-sm font-bold text-white uppercase tracking-wider">
                    <span>🎓</span> Programs
                  </h2>
                  {selectedProgFilter !== null && (
                    <button
                      onClick={() => {
                        setSelectedProgFilter(null);
                        setRegPage(1);
                      }}
                      className="text-[10px] bg-purple-500/20 text-purple-300 px-2 py-0.5 rounded-full hover:bg-purple-500/30 transition-all font-bold"
                    >
                      Clear ✕
                    </button>
                  )}
                </div>
                <button onClick={() => setIsProgModalOpen(true)} className="text-xs font-bold text-purple-400 hover:underline">
                  + Add
                </button>
              </div>

              <div className="space-y-3">
                {programs
                  .filter((p) => selectedDeptFilter === null || p.department_id === selectedDeptFilter)
                  .map((p) => {
                    const matchingReg = regulations.find((r) => r.program_id === p.id);
                    return (
                    <div
                      key={p.id}
                      onClick={() => {
                        setSelectedProgFilter(selectedProgFilter === p.id ? null : p.id);
                        setRegPage(1);
                      }}
                      className={`p-4 rounded-2xl cursor-pointer flex items-center justify-between border transition-all ${
                        selectedProgFilter === p.id
                          ? "bg-purple-600/10 border-purple-500 shadow-lg shadow-purple-500/10"
                          : "bg-slate-900/80 border-slate-800 hover:border-slate-700"
                      }`}
                    >
                      <div>
                        <h3 className="text-sm font-bold text-white">{p.name}</h3>
                        <span className="text-[10px] text-slate-500 font-medium">Dept ID #{p.department_id}</span>
                      </div>
                      <div className="flex items-center gap-3 shrink-0">
                        <Link
                          href={matchingReg ? `/courses?regulation_id=${matchingReg.id}` : "/courses"}
                          onClick={(e) => e.stopPropagation()}
                          className="text-xs font-bold text-cyan-400 hover:underline"
                        >
                          Courses
                        </Link>
                        <button
                          onClick={(e) => {
                            e.stopPropagation();
                            handleDeleteProg(p.id);
                          }}
                          className="text-[10px] uppercase tracking-wider font-extrabold text-rose-500 hover:text-rose-400 bg-rose-500/10 border border-rose-500/20 px-2 py-1 rounded-lg transition-all"
                        >
                          Delete
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Pagination Controls */}
            <div className="flex items-center justify-between pt-4 border-t border-slate-800/60 mt-4">
              <button
                disabled={progPage === 1}
                onClick={() => setProgPage((p) => Math.max(1, p - 1))}
                className="px-3 py-1.5 rounded-lg text-[10px] font-bold uppercase tracking-wider bg-slate-900 border border-slate-800 text-slate-400 hover:text-white disabled:opacity-30 disabled:hover:text-slate-400"
              >
                ◀ Prev
              </button>
              <span className="text-xs font-semibold text-slate-500">Page {progPage}</span>
              <button
                disabled={programs.length < 5}
                onClick={() => setProgPage((p) => p + 1)}
                className="px-3 py-1.5 rounded-lg text-[10px] font-bold uppercase tracking-wider bg-slate-900 border border-slate-800 text-slate-400 hover:text-white disabled:opacity-30"
              >
                Next ▶
              </button>
            </div>
          </div>

          {/* Regulations Column */}
          <div className="glass-panel p-6 rounded-3xl border border-slate-800 space-y-4 flex flex-col justify-between min-h-[450px]">
            <div className="space-y-4">
              <div className="flex items-center justify-between border-b border-slate-800 pb-3">
                <h2 className="text-sm font-bold text-white uppercase tracking-wider">
                  <span>📜</span> Regulations
                </h2>
                <button onClick={() => setIsRegModalOpen(true)} className="text-xs font-bold text-purple-400 hover:underline">
                  + Add
                </button>
              </div>

              <div className="space-y-3">
                {regulations.map((r) => (
                  <div 
                    key={r.id} 
                    onClick={() => window.location.href = `/regulations/${r.id}/outcomes`}
                    className="p-4 rounded-2xl bg-slate-900/80 border border-slate-800 flex items-center justify-between cursor-pointer hover:border-slate-700 hover:bg-slate-800/80 transition-all group"
                  >
                    <div>
                      <h3 className="text-sm font-bold text-white group-hover:text-cyan-400 transition-colors">{r.code}</h3>
                      <span className="text-[10px] text-slate-400 font-medium">Year {r.year}</span>
                    </div>
                    <div className="flex items-center gap-3 shrink-0">
                      <Link 
                        href={`/regulations/${r.id}/outcomes`} 
                        onClick={(e) => e.stopPropagation()}
                        className="text-[11px] font-bold text-cyan-400 hover:underline uppercase tracking-wider"
                      >
                        Outcomes
                      </Link>
                      <Link 
                        href={`/regulations/${r.id}/cqi`} 
                        onClick={(e) => e.stopPropagation()}
                        className="text-[11px] font-bold text-purple-300 hover:underline uppercase tracking-wider"
                      >
                        CQI
                      </Link>
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          handleDeleteReg(r.id);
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

            {/* Pagination Controls */}
            <div className="flex items-center justify-between pt-4 border-t border-slate-800/60 mt-4">
              <button
                disabled={regPage === 1}
                onClick={() => setRegPage((p) => Math.max(1, p - 1))}
                className="px-3 py-1.5 rounded-lg text-[10px] font-bold uppercase tracking-wider bg-slate-900 border border-slate-800 text-slate-400 hover:text-white disabled:opacity-30 disabled:hover:text-slate-400"
              >
                ◀ Prev
              </button>
              <span className="text-xs font-semibold text-slate-500">Page {regPage}</span>
              <button
                disabled={regulations.length < 5}
                onClick={() => setRegPage((p) => p + 1)}
                className="px-3 py-1.5 rounded-lg text-[10px] font-bold uppercase tracking-wider bg-slate-900 border border-slate-800 text-slate-400 hover:text-white disabled:opacity-30"
              >
                Next ▶
              </button>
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
                    placeholder="e.g. Mechanical Engineering"
                    value={deptName}
                    onChange={(e) => setDeptName(e.target.value)}
                    className="w-full px-4 py-2.5 rounded-xl bg-slate-900 border border-slate-700 text-xs text-white focus:outline-none focus:border-purple-500"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-300 mb-1.5">Code</label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. ME"
                    value={deptCode}
                    onChange={(e) => setDeptCode(e.target.value)}
                    className="w-full px-4 py-2.5 rounded-xl bg-slate-900 border border-slate-700 text-xs text-white focus:outline-none focus:border-purple-500"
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
                    Create
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}

        {/* Modal: Create Program */}
        {isProgModalOpen && (
          <div className="fixed inset-0 bg-black/70 backdrop-blur-sm z-50 flex items-center justify-center p-4">
            <div className="glass-panel max-w-md w-full p-6 rounded-3xl border border-slate-800 shadow-2xl space-y-6">
              <div className="flex items-center justify-between border-b border-slate-800 pb-3">
                <h3 className="text-base font-bold text-white">Create Program</h3>
                <button onClick={() => setIsProgModalOpen(false)} className="text-slate-400 hover:text-white font-bold">
                  ✕
                </button>
              </div>

              <form onSubmit={handleCreateProg} className="space-y-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-300 mb-1.5">Department Owner</label>
                  <select
                    required
                    value={selectedDeptId}
                    onChange={(e) => setSelectedDeptId(Number(e.target.value))}
                    className="w-full px-4 py-2.5 rounded-xl bg-slate-900 border border-slate-700 text-xs text-white focus:outline-none focus:border-purple-500"
                  >
                    <option value="">-- Choose Department --</option>
                    {depts.map((d) => (
                      <option key={d.id} value={d.id}>
                        {d.name} ({d.code})
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-300 mb-1.5">Program Name</label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. B.Tech. Computer Science"
                    value={progName}
                    onChange={(e) => setProgName(e.target.value)}
                    className="w-full px-4 py-2.5 rounded-xl bg-slate-900 border border-slate-700 text-xs text-white focus:outline-none focus:border-purple-500"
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
                    Create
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
                <h3 className="text-base font-bold text-white">Create Regulation</h3>
                <button onClick={() => setIsRegModalOpen(false)} className="text-slate-400 hover:text-white font-bold">
                  ✕
                </button>
              </div>

              <form onSubmit={handleCreateReg} className="space-y-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-300 mb-1.5">Associated Program</label>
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
                    placeholder="e.g. RCS2024"
                    value={regCode}
                    onChange={(e) => setRegCode(e.target.value)}
                    className="w-full px-4 py-2.5 rounded-xl bg-slate-900 border border-slate-700 text-xs text-white focus:outline-none focus:border-purple-500"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-300 mb-1.5">Year</label>
                  <input
                    type="number"
                    required
                    placeholder="e.g. 2024"
                    value={regYear}
                    onChange={(e) => setRegYear(Number(e.target.value))}
                    className="w-full px-4 py-2.5 rounded-xl bg-slate-900 border border-slate-700 text-xs text-white focus:outline-none focus:border-purple-500"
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
                    Create
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}

        {/* Modal: Logo & Branding Upload */}
        {isLogoModalOpen && (
          <div className="fixed inset-0 bg-black/75 backdrop-blur-md z-50 flex items-center justify-center p-4">
            <div className="glass-panel max-w-lg w-full p-6 rounded-3xl border border-slate-800 shadow-2xl space-y-6">
              <div className="flex items-center justify-between border-b border-slate-800 pb-3">
                <div className="flex items-center gap-2.5">
                  <span className="text-xl">🖼️</span>
                  <h3 className="text-base font-bold text-white">College Logo & Branding</h3>
                </div>
                <button onClick={() => setIsLogoModalOpen(false)} className="text-slate-400 hover:text-white font-bold">
                  ✕
                </button>
              </div>

              <form onSubmit={handleSaveBranding} className="space-y-5">
                {/* Preview Box */}
                <div className="p-4 rounded-2xl bg-slate-900/90 border border-slate-800 flex items-center gap-4">
                  <div className="h-14 w-14 rounded-2xl bg-slate-800 border border-purple-500/30 overflow-hidden flex items-center justify-center shrink-0 shadow-lg">
                    {logoUrl ? (
                      <img src={logoUrl} alt="Logo Preview" className="h-full w-full object-cover" />
                    ) : (
                      <span className="text-2xl">🏫</span>
                    )}
                  </div>
                  <div>
                    <h4 className="text-xs font-bold text-white">{currentUser?.college_name || "College Name"}</h4>
                    <p className="text-[11px] text-slate-400">Sidebar & Report Header Preview</p>
                    {logoUrl && (
                      <button
                        type="button"
                        onClick={() => setLogoUrl("")}
                        className="text-[10px] text-rose-400 hover:underline mt-1 font-semibold"
                      >
                        Remove Logo
                      </button>
                    )}
                  </div>
                </div>

                {/* File Upload */}
                <div>
                  <label className="block text-xs font-semibold text-slate-300 mb-1.5">
                    Upload Logo File (PNG, JPG, SVG, WebP)
                  </label>
                  <input
                    type="file"
                    accept="image/*"
                    onChange={handleLogoFileUpload}
                    className="w-full text-xs text-slate-400 file:mr-4 file:py-2 file:px-4 file:rounded-xl file:border-0 file:text-xs file:font-semibold file:bg-purple-600 file:text-white hover:file:bg-purple-500 file:cursor-pointer bg-slate-900 rounded-xl border border-slate-800 p-1"
                  />
                </div>

                {/* Direct Image URL */}
                <div>
                  <label className="block text-xs font-semibold text-slate-300 mb-1.5">
                    Or Enter Public Image URL
                  </label>
                  <input
                    type="url"
                    placeholder="https://crescent.education/wp-content/uploads/2021/04/logo.png"
                    value={logoUrl.startsWith("data:") ? "" : logoUrl}
                    onChange={(e) => setLogoUrl(e.target.value)}
                    className="w-full px-4 py-2.5 rounded-xl bg-slate-900 border border-slate-700 text-xs text-white focus:outline-none focus:border-purple-500"
                  />
                  {logoUrl.startsWith("data:") && (
                    <p className="text-[10px] text-emerald-400 mt-1">✓ Local image file loaded into browser</p>
                  )}
                </div>

                {/* Quick Presets */}
                <div>
                  <label className="block text-[11px] font-semibold text-slate-400 mb-1.5">
                    Sample Institution Presets
                  </label>
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={() => setLogoUrl("https://upload.wikimedia.org/wikipedia/commons/thumb/c/c1/Crescent_Institute_logo.svg/512px-Crescent_Institute_logo.svg.png")}
                      className="px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-[10px] text-purple-300 border border-purple-500/20"
                    >
                      Crescent Seal
                    </button>
                    <button
                      type="button"
                      onClick={() => setLogoUrl("https://upload.wikimedia.org/wikipedia/commons/e/e8/Tesla_logo.png")}
                      className="px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-[10px] text-purple-300 border border-purple-500/20"
                    >
                      Tech Crest
                    </button>
                  </div>
                </div>

                {/* Primary Color Picker */}
                <div>
                  <label className="block text-xs font-semibold text-slate-300 mb-1.5">
                    Primary Brand Accent Color
                  </label>
                  <div className="flex items-center gap-3">
                    <input
                      type="color"
                      value={primaryColor}
                      onChange={(e) => setPrimaryColor(e.target.value)}
                      className="h-10 w-14 bg-slate-900 border border-slate-700 rounded-xl cursor-pointer"
                    />
                    <input
                      type="text"
                      value={primaryColor}
                      onChange={(e) => setPrimaryColor(e.target.value)}
                      className="w-32 px-3 py-2 rounded-xl bg-slate-900 border border-slate-700 text-xs font-mono text-white focus:outline-none focus:border-purple-500"
                    />
                  </div>
                </div>

                <div className="flex justify-end gap-3 pt-2">
                  <button
                    type="button"
                    onClick={() => setIsLogoModalOpen(false)}
                    className="px-4 py-2 rounded-xl text-xs font-semibold bg-slate-800 text-slate-300 hover:bg-slate-700"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={uploadingLogo}
                    className="px-5 py-2 rounded-xl text-xs font-semibold bg-gradient-to-r from-purple-600 to-indigo-600 text-white hover:opacity-90 shadow-md shadow-purple-600/30 disabled:opacity-50"
                  >
                    {uploadingLogo ? "Saving Branding..." : "Save Branding"}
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
