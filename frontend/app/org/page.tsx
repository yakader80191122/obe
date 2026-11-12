"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { api } from "@/lib/api";

type Dept = {
  id: number;
  name: string;
  code: string;
  vision?: string | null;
  mission?: string | null;
};

type Program = {
  id: number;
  name: string;
  department_id: number;
  level: string;
  degree?: string | null;
  vision?: string | null;
  mission?: string | null;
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
  const [levelFilter, setLevelFilter] = useState<"ALL" | "UG" | "PG">("ALL");

  // Pagination states
  const [deptPage, setDeptPage] = useState(1);
  const [progPage, setProgPage] = useState(1);
  const [regPage, setRegPage] = useState(1);

  // Modal States - Department
  const [isDeptModalOpen, setIsDeptModalOpen] = useState(false);
  const [deptName, setDeptName] = useState("");
  const [deptCode, setDeptCode] = useState("");
  const [deptVision, setDeptVision] = useState("");
  const [deptMission, setDeptMission] = useState("");

  // Modal States - Program
  const [isProgModalOpen, setIsProgModalOpen] = useState(false);
  const [selectedDeptId, setSelectedDeptId] = useState<number | "">("");
  const [progName, setProgName] = useState("");
  const [progLevel, setProgLevel] = useState<"UG" | "PG">("UG");
  const [progDegree, setProgDegree] = useState("B.Tech");
  const [progDurationYears, setProgDurationYears] = useState<number>(4);
  const [progVision, setProgVision] = useState("");
  const [progMission, setProgMission] = useState("");

  // Modal States - Regulation
  const [isRegModalOpen, setIsRegModalOpen] = useState(false);
  const [selectedProgId, setSelectedProgId] = useState<number | "">("");
  const [regCode, setRegCode] = useState("");
  const [regYear, setRegYear] = useState(2024);
  const [regFilterLevel, setRegFilterLevel] = useState<"ALL" | "UG" | "PG">("ALL");
  const [regModalLevelFilter, setRegModalLevelFilter] = useState<"ALL" | "UG" | "PG">("ALL");

  // Institutional Vision & Mission Modal State
  const [currentUser, setCurrentUser] = useState<any>(null);
  const [isVisionModalOpen, setIsVisionModalOpen] = useState(false);
  const [collegeVision, setCollegeVision] = useState("");
  const [collegeMission, setCollegeMission] = useState("");
  const [savingVision, setSavingVision] = useState(false);

  // Logo & Branding Modal State
  const [isLogoModalOpen, setIsLogoModalOpen] = useState(false);
  const [logoUrl, setLogoUrl] = useState("");
  const [primaryColor, setPrimaryColor] = useState("#6366f1");
  const [uploadingLogo, setUploadingLogo] = useState(false);

  // Universal Institution Mode & Dynamic Modules State (Phase 8A)
  const [isInstModalOpen, setIsInstModalOpen] = useState(false);
  const [instPresets, setInstPresets] = useState<any[]>([]);
  const [instType, setInstType] = useState("ENGINEERING_TECH");
  const [instTerms, setInstTerms] = useState<Record<string, string>>({});
  const [instModules, setInstModules] = useState<Record<string, boolean>>({});
  const [applyPresetOnSave, setApplyPresetOnSave] = useState(false);
  const [savingInst, setSavingInst] = useState(false);

  useEffect(() => {
    api.me().then((me) => {
      setCurrentUser(me);
      if (me.college_logo_url) setLogoUrl(me.college_logo_url);
      if (me.college_primary_color) setPrimaryColor(me.college_primary_color);
      if (me.college_vision) setCollegeVision(me.college_vision);
      if (me.college_mission) setCollegeMission(me.college_mission);
    }).catch(() => {});
    Promise.all([
      api.getInstitutionConfig().catch(() => null),
      api.getInstitutionPresets().catch(() => []),
    ]).then(([cfg, presets]) => {
      if (cfg) {
        setInstType(cfg.institution_type || "ENGINEERING_TECH");
        setInstTerms(cfg.terminology || {});
        setInstModules(cfg.enabled_modules || {});
      }
      if (Array.isArray(presets)) setInstPresets(presets);
    });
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

  async function handleSaveCollegeVisionMission(e: React.FormEvent) {
    e.preventDefault();
    if (!currentUser?.college_id) {
      alert("No institution linked to your current login session.");
      return;
    }
    setSavingVision(true);
    try {
      await api.updateCollege(currentUser.college_id, {
        vision: collegeVision,
        mission: collegeMission,
      });
      setToast("✓ Institutional Vision & Mission updated successfully!");
      setIsVisionModalOpen(false);
      setCurrentUser((prev: any) => ({
        ...prev,
        college_vision: collegeVision,
        college_mission: collegeMission,
      }));
      window.dispatchEvent(new Event("user_updated"));
    } catch (err: unknown) {
      alert(err instanceof Error ? err.message : "Failed to update Vision & Mission");
    } finally {
      setSavingVision(false);
    }
  }

  async function handleSaveInstitutionConfig(e: React.FormEvent) {
    e.preventDefault();
    setSavingInst(true);
    try {
      const updated = await api.updateInstitutionConfig({
        terminology: instTerms,
      });
      setInstType(updated.institution_type);
      setInstTerms(updated.terminology || {});
      setInstModules(updated.enabled_modules || {});
      setApplyPresetOnSave(false);
      setIsInstModalOpen(false);
      setToast("✓ Custom Terminology Labels saved!");
      window.dispatchEvent(new Event("user_updated"));
    } catch (err: unknown) {
      alert(err instanceof Error ? err.message : "Failed to save terminology settings");
    } finally {
      setSavingInst(false);
    }
  }

  // Load departments when page changes
  useEffect(() => {
    fetchDepts();
  }, [deptPage]);

  // Load programs when page, department filter, or level filter changes
  useEffect(() => {
    fetchPrograms();
  }, [progPage, selectedDeptFilter, levelFilter]);

  // Load regulations when page, program filter, or level changes
  useEffect(() => {
    fetchRegulations();
  }, [regPage, selectedProgFilter, selectedDeptFilter, regFilterLevel]);

  async function fetchDepts() {
    setLoading(true);
    try {
      const list = await api.listDepartments(deptPage, 20).catch(() => []);
      setDepts(list);
    } finally {
      setLoading(false);
    }
  }

  async function fetchPrograms() {
    setLoading(true);
    try {
      const list = await api.listPrograms(
        progPage,
        50,
        selectedDeptFilter || undefined,
        levelFilter === "ALL" ? undefined : levelFilter
      ).catch(() => []);
      setPrograms(list);
    } finally {
      setLoading(false);
    }
  }

  async function fetchRegulations() {
    setLoading(true);
    try {
      let list = [];
      const lvl = regFilterLevel === "ALL" ? undefined : regFilterLevel;
      if (selectedProgFilter) {
        list = await api.listRegulations(regPage, 50, selectedProgFilter, lvl).catch(() => []);
      } else if (selectedDeptFilter) {
        const matchingProgs = await api.listPrograms(1, 100, selectedDeptFilter, lvl).catch(() => []);
        const allRegs = [];
        for (const p of matchingProgs) {
          const rList = await api.listRegulations(1, 50, p.id, lvl).catch(() => []);
          allRegs.push(...rList);
        }
        list = allRegs.slice((regPage - 1) * 20, regPage * 20);
      } else {
        list = await api.listRegulations(regPage, 50, undefined, lvl).catch(() => []);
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
      setToast("✓ Populated sample academic structure!");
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
      const newDept = await api.createDepartment({
        name: deptName,
        code: deptCode.toUpperCase(),
        vision: deptVision || undefined,
        mission: deptMission || undefined,
      });
      setDeptName("");
      setDeptCode("");
      setDeptVision("");
      setDeptMission("");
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
      const newProg = await api.createProgram({
        department_id: Number(selectedDeptId),
        name: progName,
        level: progLevel,
        degree: progDegree,
        duration_years: progDurationYears,
        vision: progVision || undefined,
        mission: progMission || undefined,
      });
      setProgName("");
      setSelectedDeptId("");
      setProgVision("");
      setProgMission("");
      setIsProgModalOpen(false);
      setToast(`Program ${newProg.name} (${newProg.level}) created!`);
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
    <div className="min-h-screen bg-[#f4f6fa] text-slate-800 p-6 md:p-10 relative overflow-hidden space-y-8">
      {/* Ambient Glow */}
      <div className="glow-effect top-10 left-1/3 !bg-[radial-gradient(circle,rgba(168,85,247,0.18)_0%,rgba(0,0,0,0)_70%)]"></div>

      <div className="max-w-6xl mx-auto space-y-6 relative z-10">
        {/* Toast */}
        {toast && (
          <div className="fixed top-20 right-5 z-[9999] animate-bounce p-4 rounded-2xl bg-[#423A8E]/10 border border-[#423A8E]/30 text-[#423A8E] text-xs font-bold shadow-2xl flex items-center gap-3 backdrop-blur-md">
            <span className="w-2 h-2 rounded-full bg-purple-400 animate-ping"></span>
            <span>{toast}</span>
            <button onClick={() => setToast("")} className="text-[#423A8E] hover:text-[#1e2432] font-bold ml-2">
              ✕
            </button>
          </div>
        )}

        {/* Header */}
        <header className="flex flex-col md:flex-row md:items-center justify-between gap-4 glass-panel p-6 rounded-3xl border border-slate-200 shadow-2xl">
          <div className="flex items-center gap-4">
            <div className="h-12 w-12 rounded-2xl bg-gradient-to-tr from-purple-600 via-indigo-600 to-blue-600 flex items-center justify-center font-bold text-2xl text-white shadow-lg shadow-purple-600/30">
              🏢
            </div>
            <div>
              <div className="flex items-center gap-2.5">
                <h1 className="text-2xl font-extrabold text-[#1e2432] tracking-tight">Organization Structure</h1>
                <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-[#423A8E]/10 border border-[#423A8E]/35 text-[#423A8E]">
                  Academic Year {academicYear}
                </span>
              </div>
              <p className="text-xs text-slate-500 mt-0.5">
                Configure Departments, Degrees, Syllabus Regulations and Academic Cohorts
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <button
              onClick={() => setIsInstModalOpen(true)}
              className="px-3.5 py-2 rounded-xl text-xs font-bold bg-[#198754] hover:bg-[#157347] text-white shadow-md shadow-emerald-600/20 transition-all flex items-center gap-1.5"
              title="View Super Admin plan/modules & customize terminology labels"
            >
              <span>🏷️</span> Plan:{" "}
              {instType === "SCHOOL_K12"
                ? "K-12 School"
                : instType === "ARTS_SCIENCE"
                ? "Arts & Sci"
                : instType === "COMPOSITE_COLLEGE"
                ? "Engg + Arts"
                : instType === "UNIVERSITY_PG"
                ? "University"
                : "Engineering"}
            </button>
            <button
              onClick={() => setIsLogoModalOpen(true)}
              className="px-3.5 py-2 rounded-xl text-xs font-bold bg-[#0D6EFD] hover:bg-[#0b5ed7] text-white shadow-md transition-all flex items-center gap-1.5"
            >
              <span>🖼️</span> Logo &amp; Branding
            </button>
            <button
              onClick={() => setIsVisionModalOpen(true)}
              className="px-3.5 py-2 rounded-xl text-xs font-bold bg-[#423A8E]/10 text-[#423A8E] border border-[#423A8E]/30 hover:bg-[#423A8E]/20 transition-all flex items-center gap-1.5"
            >
              <span>🏛️</span> Vision &amp; Mission
            </button>
            <button
              onClick={() => setIsDeptModalOpen(true)}
              className="px-3.5 py-2 rounded-xl text-xs font-bold bg-[#423A8E] hover:bg-[#352e75] text-white shadow-md transition-all"
            >
              + Department
            </button>
            <button
              onClick={() => setIsProgModalOpen(true)}
              className="px-3.5 py-2 rounded-xl text-xs font-bold bg-slate-50 border border-slate-200 text-[#423A8E] hover:border-[#423A8E] transition-all"
            >
              + Program (UG/PG)
            </button>
            <button
              onClick={() => setIsRegModalOpen(true)}
              className="px-3.5 py-2 rounded-xl text-xs font-bold bg-slate-50 border border-slate-200 text-[#423A8E] hover:border-[#423A8E] transition-all"
            >
              + Regulation
            </button>
            <button
              onClick={handleSeedDemoData}
              disabled={seeding}
              className="px-3.5 py-2 rounded-xl text-xs font-bold bg-[#198754]/10 text-[#198754] border border-[#198754]/30 hover:bg-[#198754]/20 transition-all disabled:opacity-50"
            >
              {seeding ? "..." : "🌱 Seed Standard Setup"}
            </button>
          </div>
        </header>

        {/* Institutional Vision & Mission Banner Card */}
        <div className="glass-panel p-6 rounded-3xl border border-[#423A8E]/30 bg-gradient-to-r from-[#423A8E]/10 via-[#0D6EFD]/8 to-[#00CCCD]/10 shadow-xl space-y-4">
          <div className="flex items-center justify-between border-b border-[#423A8E]/30 pb-3">
            <div className="flex items-center gap-2.5">
              <span className="text-2xl">🏛️</span>
              <div>
                <div className="flex items-center gap-2">
                  <h2 className="text-base font-extrabold uppercase tracking-wider text-[#1e2432]">
                    {currentUser?.college_name || "Institution"} Vision & Mission
                  </h2>
                  <span className="px-2 py-0.5 rounded-full text-[9px] font-extrabold uppercase bg-[#423A8E]/10 border border-[#423A8E]/30 text-[#423A8E]">
                    NBA Criterion 1
                  </span>
                </div>
                <p className="text-[11px] text-slate-500">
                  The foundational charter governing all PEOs, POs, and academic curricula
                </p>
              </div>
            </div>
            <button
              onClick={() => setIsVisionModalOpen(true)}
              className="px-3 py-1.5 rounded-xl text-xs font-bold bg-[#423A8E] hover:bg-[#352e75] text-white shadow-md shadow-indigo-600/30 transition-all flex items-center gap-1.5 shrink-0"
            >
              <span>✏️</span> Edit Vision & Mission
            </button>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
            <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200 space-y-1.5">
              <span className="text-[10px] uppercase font-bold tracking-wider text-[#423A8E] flex items-center gap-1.5">
                <span>👁️</span> Institutional Vision
              </span>
              <p className="text-slate-800 leading-relaxed italic">
                "{currentUser?.college_vision || "To be a premier institution of academic excellence, fostering innovation, ethics, and global technological leadership."}"
              </p>
            </div>
            <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200 space-y-1.5">
              <span className="text-[10px] uppercase font-bold tracking-wider text-[#423A8E] flex items-center gap-1.5">
                <span>🎯</span> Institutional Mission
              </span>
              <p className="text-slate-800 leading-relaxed italic">
                "{currentUser?.college_mission || "Provide rigorous outcome-based education, conduct high-impact research, and nurture ethical professionals serving societal needs."}"
              </p>
            </div>
          </div>
        </div>

        {/* Empty State Banner */}
        {!loading && depts.length === 0 && (
          <div className="glass-panel p-8 rounded-3xl border border-[#423A8E]/30 bg-purple-500/5 text-center space-y-4 max-w-2xl mx-auto">
            <div className="w-16 h-16 rounded-2xl bg-[#423A8E]/10 border border-[#423A8E]/30 flex items-center justify-center text-3xl mx-auto">
              🌱
            </div>
            <h3 className="text-xl font-extrabold text-[#1e2432]">Start Building Your Academic Hierarchy</h3>
            <p className="text-xs text-slate-700 max-w-lg mx-auto leading-relaxed">
              Step 1 of OBE: Add your academic departments and distinguish your Undergraduate (UG) and Postgraduate (PG) programs.
            </p>
            <div className="flex justify-center gap-3 pt-2">
              <button
                onClick={() => setIsDeptModalOpen(true)}
                className="px-5 py-2.5 rounded-xl text-xs font-extrabold bg-[#423A8E] hover:bg-[#352e75] text-white shadow-lg transition-all"
              >
                + Create First Department
              </button>
            </div>
          </div>
        )}

        {/* Departments, Programs, Regulations Grid */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {/* Departments Column */}
          <div className="glass-panel p-6 rounded-3xl border border-slate-200 space-y-4 flex flex-col justify-between min-h-[480px]">
            <div className="space-y-4">
              <div className="flex items-center justify-between border-b border-slate-200 pb-3">
                <div className="flex items-center gap-2">
                  <h2 className="text-sm font-bold text-[#1e2432] uppercase tracking-wider">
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
                      className="text-[10px] bg-[#423A8E]/10 text-[#423A8E] px-2 py-0.5 rounded-full hover:bg-[#423A8E]/20 transition-all font-bold"
                    >
                      Clear ✕
                    </button>
                  )}
                </div>
                <button onClick={() => setIsDeptModalOpen(true)} className="text-xs font-bold text-[#423A8E] hover:underline">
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
                    className={`p-4 rounded-2xl cursor-pointer flex flex-col gap-2 border transition-all ${
                      selectedDeptFilter === d.id
                        ? "bg-[#423A8E]/10 border-[#423A8E] shadow-lg shadow-purple-500/10"
                        : "bg-slate-50 border-slate-200 hover:border-slate-300"
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <div>
                        <h3 className="text-sm font-bold text-[#1e2432]">{d.name}</h3>
                        <span className="text-[10px] font-mono font-bold text-[#423A8E]">{d.code}</span>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <button
                          onClick={(e) => {
                            e.stopPropagation();
                            handleDeleteDept(d.id);
                          }}
                          className="text-[10px] uppercase tracking-wider font-extrabold text-rose-500 hover:text-[#DC3545] bg-[#DC3545]/10 border border-[#DC3545]/30 px-2 py-1 rounded-lg transition-all"
                        >
                          Delete
                        </button>
                      </div>
                    </div>
                    {d.mission && (
                      <p className="text-[11px] text-slate-500 italic line-clamp-2 border-t border-slate-200 pt-1.5">
                        "{d.mission}"
                      </p>
                    )}
                  </div>
                ))}
              </div>
            </div>

            {/* Pagination Controls */}
            <div className="flex items-center justify-between pt-4 border-t border-slate-200 mt-4">
              <button
                disabled={deptPage === 1}
                onClick={() => setDeptPage((p) => Math.max(1, p - 1))}
                className="px-3 py-1.5 rounded-lg text-[10px] font-bold uppercase tracking-wider bg-slate-50 border border-slate-200 text-slate-500 hover:text-[#1e2432] disabled:opacity-30 disabled:hover:text-slate-500"
              >
                ◀ Prev
              </button>
              <span className="text-xs font-semibold text-slate-500">Page {deptPage}</span>
              <button
                disabled={depts.length < 20}
                onClick={() => setDeptPage((p) => p + 1)}
                className="px-3 py-1.5 rounded-lg text-[10px] font-bold uppercase tracking-wider bg-slate-50 border border-slate-200 text-slate-500 hover:text-[#1e2432] disabled:opacity-30"
              >
                Next ▶
              </button>
            </div>
          </div>

          {/* Degree Programs Column (UG vs PG) */}
          <div className="glass-panel p-6 rounded-3xl border border-slate-200 space-y-4 flex flex-col justify-between min-h-[480px]">
            <div className="space-y-4">
              <div className="flex items-center justify-between border-b border-slate-200 pb-3 gap-2 flex-wrap">
                <div className="flex items-center gap-2">
                  <h2 className="text-sm font-bold text-[#1e2432] uppercase tracking-wider">
                    <span>🎓</span> Programs
                  </h2>
                  {selectedProgFilter !== null && (
                    <button
                      onClick={() => {
                        setSelectedProgFilter(null);
                        setRegPage(1);
                      }}
                      className="text-[10px] bg-[#423A8E]/10 text-[#423A8E] px-2 py-0.5 rounded-full hover:bg-[#423A8E]/20 transition-all font-bold"
                    >
                      Clear ✕
                    </button>
                  )}
                </div>

                {/* Level Filter Tabs (All / UG / PG) */}
                <div className="flex items-center gap-1 p-0.5 bg-white rounded-xl border border-slate-200">
                  {(["ALL", "UG", "PG"] as const).map((lvl) => (
                    <button
                      key={lvl}
                      onClick={() => {
                        setLevelFilter(lvl);
                        setProgPage(1);
                      }}
                      className={`px-2 py-0.5 rounded-lg text-[9px] font-extrabold uppercase transition-all ${
                        levelFilter === lvl
                          ? lvl === "UG"
                            ? "bg-[#198754] text-white"
                            : lvl === "PG"
                            ? "bg-[#423A8E] text-white"
                            : "bg-slate-200 text-[#1e2432]"
                          : "text-slate-500 hover:text-[#1e2432]"
                      }`}
                    >
                      {lvl}
                    </button>
                  ))}
                </div>

                <button onClick={() => setIsProgModalOpen(true)} className="text-xs font-bold text-[#423A8E] hover:underline">
                  + Add
                </button>
              </div>

              <div className="space-y-3">
                {programs
                  .filter((p) => selectedDeptFilter === null || p.department_id === selectedDeptFilter)
                  .map((p) => {
                    const matchingReg = regulations.find((r) => r.program_id === p.id);
                    const isPg = p.level?.toUpperCase() === "PG";
                    return (
                      <div
                        key={p.id}
                        onClick={() => {
                          setSelectedProgFilter(selectedProgFilter === p.id ? null : p.id);
                          setRegPage(1);
                        }}
                        className={`p-4 rounded-2xl cursor-pointer flex flex-col gap-2 border transition-all ${
                          selectedProgFilter === p.id
                            ? "bg-[#423A8E]/10 border-[#423A8E] shadow-lg shadow-purple-500/10"
                            : "bg-slate-50 border-slate-200 hover:border-slate-300"
                        }`}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div>
                            <div className="flex items-center gap-2 mb-1">
                              <span className={`text-[9px] font-extrabold px-2 py-0.5 rounded-full border ${
                                isPg
                                  ? "bg-[#423A8E]/10 text-[#423A8E] border-[#423A8E]/30"
                                  : "bg-[#198754]/10 text-[#198754] border-[#198754]/30"
                              }`}>
                                {p.level || "UG"} • {p.degree || (isPg ? "M.Tech" : "B.Tech")}
                              </span>
                            </div>
                            <h3 className="text-sm font-bold text-[#1e2432] leading-tight">{p.name}</h3>
                          </div>
                          <div className="flex items-center gap-1.5 shrink-0">
                            <button
                              onClick={(e) => {
                                e.stopPropagation();
                                setSelectedProgId(p.id);
                                setRegCode(`R${new Date().getFullYear()}-${p.level || "UG"}`);
                                setIsRegModalOpen(true);
                              }}
                              className="text-[10px] font-bold text-[#423A8E] hover:text-[#423A8E] bg-[#423A8E]/10 border border-[#423A8E]/30 px-2 py-1 rounded-lg transition-all"
                              title={`Add a new regulation for ${p.name} (${p.level})`}
                            >
                              + Reg
                            </button>
                            <Link
                              href={`/courses?program_id=${p.id}`}
                              onClick={(e) => e.stopPropagation()}
                              className="text-xs font-bold text-[#008e90] hover:underline px-1"
                              title={`View only courses for ${p.name}`}
                            >
                              Courses
                            </Link>
                            <button
                              onClick={(e) => {
                                e.stopPropagation();
                                handleDeleteProg(p.id);
                              }}
                              className="text-[10px] uppercase tracking-wider font-extrabold text-rose-500 hover:text-[#DC3545] bg-[#DC3545]/10 border border-[#DC3545]/30 px-2 py-1 rounded-lg transition-all"
                            >
                              Delete
                            </button>
                          </div>
                        </div>
                        {p.mission && (
                          <p className="text-[11px] text-slate-500 italic line-clamp-2 border-t border-slate-200 pt-1.5">
                            "{p.mission}"
                          </p>
                        )}
                      </div>
                    );
                  })}
              </div>
            </div>

            {/* Pagination Controls */}
            <div className="flex items-center justify-between pt-4 border-t border-slate-200 mt-4">
              <button
                disabled={progPage === 1}
                onClick={() => setProgPage((p) => Math.max(1, p - 1))}
                className="px-3 py-1.5 rounded-lg text-[10px] font-bold uppercase tracking-wider bg-slate-50 border border-slate-200 text-slate-500 hover:text-[#1e2432] disabled:opacity-30 disabled:hover:text-slate-500"
              >
                ◀ Prev
              </button>
              <span className="text-xs font-semibold text-slate-500">Page {progPage}</span>
              <button
                disabled={programs.length < 50}
                onClick={() => setProgPage((p) => p + 1)}
                className="px-3 py-1.5 rounded-lg text-[10px] font-bold uppercase tracking-wider bg-slate-50 border border-slate-200 text-slate-500 hover:text-[#1e2432] disabled:opacity-30"
              >
                Next ▶
              </button>
            </div>
          </div>

          {/* Regulations Column */}
          <div className="glass-panel p-6 rounded-3xl border border-slate-200 space-y-4 flex flex-col justify-between min-h-[480px]">
            <div className="space-y-4">
              <div className="flex flex-col gap-2 border-b border-slate-200 pb-3">
                <div className="flex items-center justify-between">
                  <h2 className="text-sm font-bold text-[#1e2432] uppercase tracking-wider flex items-center gap-2">
                    <span>📜</span> Regulations
                  </h2>
                  <button onClick={() => setIsRegModalOpen(true)} className="text-xs font-bold text-[#423A8E] hover:underline">
                    + Add Regulation
                  </button>
                </div>
                {/* Level Filter Tabs for Regulations */}
                <div className="flex items-center gap-1 bg-white p-1 rounded-xl border border-slate-200 text-[10px] font-bold">
                  {(["ALL", "UG", "PG"] as const).map((lvl) => (
                    <button
                      key={lvl}
                      onClick={() => setRegFilterLevel(lvl)}
                      className={`flex-1 py-1 rounded-lg transition-all ${
                        regFilterLevel === lvl
                          ? "bg-[#423A8E] text-white shadow-sm"
                          : "text-slate-500 hover:text-slate-800"
                      }`}
                    >
                      {lvl === "ALL" ? "All Levels" : lvl === "UG" ? "UG Regulations" : "PG Regulations"}
                    </button>
                  ))}
                </div>
              </div>

              <div className="space-y-3">
                {regulations.map((r) => {
                  const prog = programs.find((p) => p.id === r.program_id);
                  const isPg = prog?.level?.toUpperCase() === "PG";
                  return (
                    <div 
                      key={r.id} 
                      className="p-4 rounded-2xl bg-slate-50 border border-slate-200 space-y-3 hover:border-slate-300 transition-all"
                    >
                      <div className="flex items-center justify-between">
                        <div>
                          <div className="flex items-center gap-2 mb-1">
                            {prog && (
                              <span className={`text-[9px] font-extrabold px-2 py-0.5 rounded-full border ${
                                isPg
                                  ? "bg-[#423A8E]/10 text-[#423A8E] border-[#423A8E]/30"
                                  : "bg-[#198754]/10 text-[#198754] border-[#198754]/30"
                              }`}>
                                {prog.level} • {prog.degree || (isPg ? "M.Tech" : "B.Tech")}
                              </span>
                            )}
                            <span className="text-[10px] text-slate-500 font-medium">Batch {r.year}</span>
                          </div>
                          <h3 className="text-base font-extrabold text-[#1e2432]">{r.code}</h3>
                        </div>
                        <button
                          onClick={() => handleDeleteReg(r.id)}
                          className="text-[10px] uppercase tracking-wider font-extrabold text-rose-500 hover:text-[#DC3545] bg-[#DC3545]/10 border border-[#DC3545]/30 px-2 py-1 rounded-lg transition-all"
                        >
                          Delete
                        </button>
                      </div>

                      <div className="pt-2 border-t border-slate-200 flex items-center justify-between gap-2">
                        <Link 
                          href={`/regulations/${r.id}/outcomes`} 
                          className="px-3 py-1.5 rounded-xl bg-[#423A8E] hover:bg-[#352e75] text-white text-xs font-bold shadow-md shadow-purple-600/30 flex items-center gap-1.5 transition-all"
                        >
                          <span>🎯</span> Configure POs & PEOs ➔
                        </Link>
                        <Link 
                          href={prog ? `/courses?program_id=${prog.id}&regulation_id=${r.id}` : `/courses?regulation_id=${r.id}`}
                          className="px-3 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-bold transition-all"
                        >
                          📚 Courses
                        </Link>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Pagination Controls */}
            <div className="flex items-center justify-between pt-4 border-t border-slate-200 mt-4">
              <button
                disabled={regPage === 1}
                onClick={() => setRegPage((p) => Math.max(1, p - 1))}
                className="px-3 py-1.5 rounded-lg text-[10px] font-bold uppercase tracking-wider bg-slate-50 border border-slate-200 text-slate-500 hover:text-[#1e2432] disabled:opacity-30 disabled:hover:text-slate-500"
              >
                ◀ Prev
              </button>
              <span className="text-xs font-semibold text-slate-500">Page {regPage}</span>
              <button
                disabled={regulations.length < 50}
                onClick={() => setRegPage((p) => p + 1)}
                className="px-3 py-1.5 rounded-lg text-[10px] font-bold uppercase tracking-wider bg-slate-50 border border-slate-200 text-slate-500 hover:text-[#1e2432] disabled:opacity-30"
              >
                Next ▶
              </button>
            </div>
          </div>
        </div>

        {/* Modal: Institutional Vision & Mission */}
        {isVisionModalOpen && (
          <div className="fixed inset-0 bg-slate-50 backdrop-blur-md z-50 flex items-center justify-center p-4">
            <div className="glass-panel max-w-xl w-full p-6 rounded-3xl border border-slate-200 shadow-2xl space-y-6">
              <div className="flex items-center justify-between border-b border-slate-200 pb-3">
                <div className="flex items-center gap-2.5">
                  <span className="text-2xl">🏛️</span>
                  <div>
                    <h3 className="text-base font-bold text-[#1e2432]">Institutional Vision & Mission</h3>
                    <p className="text-[10px] text-slate-500">NBA Criterion 1 • Program Educational Foundation</p>
                  </div>
                </div>
                <button onClick={() => setIsVisionModalOpen(false)} className="text-slate-500 hover:text-[#1e2432] font-bold">
                  ✕
                </button>
              </div>

              <form onSubmit={handleSaveCollegeVisionMission} className="space-y-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                    Institutional Vision Statement
                  </label>
                  <textarea
                    rows={3}
                    required
                    placeholder="e.g. To be a premier institution of academic excellence, fostering innovation, ethics, and global leadership..."
                    value={collegeVision}
                    onChange={(e) => setCollegeVision(e.target.value)}
                    className="w-full px-4 py-2.5 rounded-xl bg-slate-50 border border-slate-300 text-xs text-[#1e2432] focus:outline-none focus:border-[#423A8E]"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                    Institutional Mission Statement
                  </label>
                  <textarea
                    rows={4}
                    required
                    placeholder="e.g. 1. Provide rigorous outcome-based education. 2. Conduct high-impact research. 3. Nurture ethical professionals..."
                    value={collegeMission}
                    onChange={(e) => setCollegeMission(e.target.value)}
                    className="w-full px-4 py-2.5 rounded-xl bg-slate-50 border border-slate-300 text-xs text-[#1e2432] focus:outline-none focus:border-[#423A8E]"
                  />
                </div>

                <div className="flex justify-end gap-3 pt-2">
                  <button
                    type="button"
                    onClick={() => setIsVisionModalOpen(false)}
                    className="px-4 py-2 rounded-xl text-xs font-semibold bg-slate-100 text-slate-700 hover:bg-slate-200"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={savingVision}
                    className="px-5 py-2 rounded-xl text-xs font-semibold bg-[#423A8E] hover:bg-[#352e75] text-white shadow-md shadow-indigo-600/30 disabled:opacity-50"
                  >
                    {savingVision ? "Saving..." : "Save Vision & Mission"}
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}

        {/* Modal: Create Department */}
        {isDeptModalOpen && (
          <div className="fixed inset-0 bg-slate-50 backdrop-blur-sm z-50 flex items-center justify-center p-4">
            <div className="glass-panel max-w-lg w-full p-6 rounded-3xl border border-slate-200 shadow-2xl space-y-6">
              <div className="flex items-center justify-between border-b border-slate-200 pb-3">
                <h3 className="text-base font-bold text-[#1e2432]">Create Academic Department</h3>
                <button onClick={() => setIsDeptModalOpen(false)} className="text-slate-500 hover:text-[#1e2432] font-bold">
                  ✕
                </button>
              </div>

              <form onSubmit={handleCreateDept} className="space-y-4">
                <div className="grid grid-cols-3 gap-3">
                  <div className="col-span-2">
                    <label className="block text-xs font-semibold text-slate-700 mb-1.5">Department Name</label>
                    <input
                      type="text"
                      required
                      placeholder="e.g. Computer Science & Engineering"
                      value={deptName}
                      onChange={(e) => setDeptName(e.target.value)}
                      className="w-full px-4 py-2.5 rounded-xl bg-slate-50 border border-slate-300 text-xs text-[#1e2432] focus:outline-none focus:border-[#423A8E]"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1.5">Code</label>
                    <input
                      type="text"
                      required
                      placeholder="e.g. CSE"
                      value={deptCode}
                      onChange={(e) => setDeptCode(e.target.value)}
                      className="w-full px-4 py-2.5 rounded-xl bg-slate-50 border border-slate-300 text-xs text-[#1e2432] uppercase focus:outline-none focus:border-[#423A8E] font-mono"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                    Department Mission Statement (Optional)
                  </label>
                  <textarea
                    rows={2}
                    placeholder="e.g. Produce globally competent computer engineers with strong foundational knowledge..."
                    value={deptMission}
                    onChange={(e) => setDeptMission(e.target.value)}
                    className="w-full px-4 py-2.5 rounded-xl bg-slate-50 border border-slate-300 text-xs text-[#1e2432] focus:outline-none focus:border-[#423A8E]"
                  />
                </div>

                <div className="flex justify-end gap-3 pt-2">
                  <button
                    type="button"
                    onClick={() => setIsDeptModalOpen(false)}
                    className="px-4 py-2 rounded-xl text-xs font-semibold bg-slate-100 text-slate-700 hover:bg-slate-200"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    className="px-5 py-2 rounded-xl text-xs font-semibold bg-[#423A8E] text-white hover:bg-[#352e75] shadow-md shadow-purple-600/30"
                  >
                    Create Department
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}

        {/* Modal: Create Program (UG vs PG) */}
        {isProgModalOpen && (
          <div className="fixed inset-0 bg-slate-50 backdrop-blur-sm z-50 flex items-center justify-center p-4">
            <div className="glass-panel max-w-lg w-full p-6 rounded-3xl border border-slate-200 shadow-2xl space-y-6">
              <div className="flex items-center justify-between border-b border-slate-200 pb-3">
                <div>
                  <h3 className="text-base font-bold text-[#1e2432]">Create Degree Program</h3>
                  <p className="text-[10px] text-slate-500">Specify whether this program is Undergraduate (UG) or Postgraduate (PG)</p>
                </div>
                <button onClick={() => setIsProgModalOpen(false)} className="text-slate-500 hover:text-[#1e2432] font-bold">
                  ✕
                </button>
              </div>

              <form onSubmit={handleCreateProg} className="space-y-4">
                {/* Level Selector: UG vs PG */}
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1.5">Program Academic Level</label>
                  <div className="grid grid-cols-2 gap-3">
                    <button
                      type="button"
                      onClick={() => {
                        setProgLevel("UG");
                        if (progDegree === "M.Tech" || progDegree === "MCA" || progDegree === "MBA" || progDegree === "M.Sc") {
                          setProgDegree("B.Tech");
                          setProgDurationYears(4);
                        }
                      }}
                      className={`p-3 rounded-2xl border text-left transition-all ${
                        progLevel === "UG"
                          ? "bg-[#198754]/10 border-emerald-500 shadow-lg shadow-emerald-500/10 text-[#1e2432]"
                          : "bg-slate-50 border-slate-200 text-slate-500 hover:border-slate-300"
                      }`}
                    >
                      <div className="flex items-center gap-2 mb-1">
                        <span className="text-base">🟢</span>
                        <span className="font-extrabold text-xs text-[#198754]">Undergraduate (UG)</span>
                      </div>
                      <p className="text-[10px] text-slate-500">3 / 4 / 5-Year Degree (NBA / NAAC POs)</p>
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        setProgLevel("PG");
                        if (progDegree.startsWith("B.")) {
                          setProgDegree("M.Tech");
                          setProgDurationYears(2);
                        }
                      }}
                      className={`p-3 rounded-2xl border text-left transition-all ${
                        progLevel === "PG"
                          ? "bg-[#423A8E]/10 border-[#423A8E] shadow-lg shadow-purple-500/10 text-[#1e2432]"
                          : "bg-slate-50 border-slate-200 text-slate-500 hover:border-slate-300"
                      }`}
                    >
                      <div className="flex items-center gap-2 mb-1">
                        <span className="text-base">🟣</span>
                        <span className="font-extrabold text-xs text-[#423A8E]">Postgraduate (PG)</span>
                      </div>
                      <p className="text-[10px] text-slate-500">1 / 2 / 3-Year Master&apos;s / PG Diploma</p>
                    </button>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1.5">Degree Type</label>
                    <select
                      value={progDegree}
                      onChange={(e) => {
                        const deg = e.target.value;
                        setProgDegree(deg);
                        if (["B.Tech", "B.E.", "B.Pharm"].includes(deg)) setProgDurationYears(4);
                        else if (["B.Sc", "B.A.", "B.Com", "BBA", "BCA"].includes(deg)) setProgDurationYears(3);
                        else if (["B.Arch", "Integrated M.Sc"].includes(deg)) setProgDurationYears(5);
                        else if (["M.Tech", "M.E.", "MBA", "MCA", "M.Sc", "M.Com", "M.A."].includes(deg)) setProgDurationYears(2);
                        else if (deg === "PG Diploma") setProgDurationYears(1);
                      }}
                      className="w-full px-3 py-2.5 rounded-xl bg-slate-50 border border-slate-300 text-xs text-[#1e2432] focus:outline-none focus:border-[#423A8E] font-bold"
                    >
                      {progLevel === "UG" ? (
                        <>
                          <option value="B.Tech">B.Tech (4 Yr)</option>
                          <option value="B.E.">B.E. (4 Yr)</option>
                          <option value="B.Sc">B.Sc (3 Yr)</option>
                          <option value="B.Com">B.Com (3 Yr)</option>
                          <option value="B.A.">B.A. (3 Yr)</option>
                          <option value="BBA">BBA (3 Yr)</option>
                          <option value="BCA">BCA (3 Yr)</option>
                          <option value="B.Pharm">B.Pharm (4 Yr)</option>
                          <option value="B.Arch">B.Arch (5 Yr)</option>
                          <option value="Diploma">Diploma</option>
                        </>
                      ) : (
                        <>
                          <option value="M.Tech">M.Tech (2 Yr)</option>
                          <option value="M.E.">M.E. (2 Yr)</option>
                          <option value="MBA">MBA (2 Yr)</option>
                          <option value="MCA">MCA (2 Yr)</option>
                          <option value="M.Sc">M.Sc (2 Yr)</option>
                          <option value="M.Com">M.Com (2 Yr)</option>
                          <option value="M.A.">M.A. (2 Yr)</option>
                          <option value="Integrated M.Sc">Integrated M.Sc (5 Yr)</option>
                          <option value="PG Diploma">PG Diploma (1 Yr)</option>
                        </>
                      )}
                    </select>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1.5">Course Duration</label>
                    <select
                      value={progDurationYears}
                      onChange={(e) => setProgDurationYears(Number(e.target.value))}
                      className="w-full px-3 py-2.5 rounded-xl bg-slate-50 border border-slate-300 text-xs text-[#423A8E] focus:outline-none focus:border-[#423A8E] font-bold"
                    >
                      <option value={1}>1 Year (2 Sem)</option>
                      <option value={2}>2 Years (4 Sem)</option>
                      <option value={3}>3 Years (6 Sem)</option>
                      <option value={4}>4 Years (8 Sem)</option>
                      <option value={5}>5 Years (10 Sem)</option>
                      <option value={6}>6 Years (12 Sem)</option>
                    </select>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1.5">Department Owner</label>
                    <select
                      required
                      value={selectedDeptId}
                      onChange={(e) => setSelectedDeptId(Number(e.target.value))}
                      className="w-full px-4 py-2.5 rounded-xl bg-slate-50 border border-slate-300 text-xs text-[#1e2432] focus:outline-none focus:border-[#423A8E]"
                    >
                      <option value="">-- Choose Department --</option>
                      {depts.map((d) => (
                        <option key={d.id} value={d.id}>
                          {d.name} ({d.code})
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1.5">Program Branch / Specialization Name</label>
                  <input
                    type="text"
                    required
                    placeholder={progLevel === "UG" ? "e.g. Computer Science & Engineering" : "e.g. Artificial Intelligence & Data Science"}
                    value={progName}
                    onChange={(e) => setProgName(e.target.value)}
                    className="w-full px-4 py-2.5 rounded-xl bg-slate-50 border border-slate-300 text-xs text-[#1e2432] focus:outline-none focus:border-[#423A8E]"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1.5">Program Mission (Optional)</label>
                  <textarea
                    rows={2}
                    placeholder="Specific academic mission for this degree program..."
                    value={progMission}
                    onChange={(e) => setProgMission(e.target.value)}
                    className="w-full px-4 py-2.5 rounded-xl bg-slate-50 border border-slate-300 text-xs text-[#1e2432] focus:outline-none focus:border-[#423A8E]"
                  />
                </div>

                <div className="flex justify-end gap-3 pt-2">
                  <button
                    type="button"
                    onClick={() => setIsProgModalOpen(false)}
                    className="px-4 py-2 rounded-xl text-xs font-semibold bg-slate-100 text-slate-700 hover:bg-slate-200"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    className="px-5 py-2 rounded-xl text-xs font-semibold bg-[#423A8E] text-white hover:bg-[#352e75] shadow-md shadow-purple-600/30"
                  >
                    Create Program
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}

        {/* Modal: Create Regulation */}
        {isRegModalOpen && (
          <div className="fixed inset-0 bg-slate-50 backdrop-blur-sm z-50 flex items-center justify-center p-4">
            <div className="glass-panel max-w-md w-full p-6 rounded-3xl border border-slate-200 shadow-2xl space-y-6">
              <div className="flex items-center justify-between border-b border-slate-200 pb-3">
                <h3 className="text-base font-bold text-[#1e2432]">Create Regulation</h3>
                <button onClick={() => setIsRegModalOpen(false)} className="text-slate-500 hover:text-[#1e2432] font-bold">
                  ✕
                </button>
              </div>

              <form onSubmit={handleCreateReg} className="space-y-4">
                {/* Level Filter for Program Selection */}
                <div>
                  <label className="block text-[11px] font-bold text-slate-500 uppercase tracking-wider mb-1.5">
                    1. Filter by Program Level (UG / PG)
                  </label>
                  <div className="flex rounded-xl bg-slate-50 p-1 border border-slate-300 text-xs">
                    {(["ALL", "UG", "PG"] as const).map((lvl) => (
                      <button
                        key={lvl}
                        type="button"
                        onClick={() => {
                          setRegModalLevelFilter(lvl);
                        }}
                        className={`flex-1 py-1.5 rounded-lg font-bold transition-all text-xs ${
                          regModalLevelFilter === lvl
                            ? lvl === "PG"
                              ? "bg-[#423A8E] text-white shadow-sm"
                              : lvl === "UG"
                              ? "bg-[#0D6EFD] text-white shadow-sm"
                              : "bg-slate-200 text-[#1e2432] shadow-sm"
                            : "text-slate-500 hover:text-[#1e2432]"
                        }`}
                      >
                        {lvl === "ALL" ? "All Levels" : lvl === "UG" ? "🎓 Undergraduate (UG)" : "🔬 Postgraduate (PG)"}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Program Selector */}
                <div>
                  <label className="block text-[11px] font-bold text-slate-500 uppercase tracking-wider mb-1.5">
                    2. Select Associated Academic Program
                  </label>
                  <select
                    required
                    value={selectedProgId}
                    onChange={(e) => {
                      const pid = Number(e.target.value);
                      setSelectedProgId(pid);
                      const prog = programs.find((p) => p.id === pid);
                      if (prog && (!regCode || regCode.startsWith("R"))) {
                        setRegCode(`R${regYear}-${prog.level || "UG"}`);
                      }
                    }}
                    className="w-full px-4 py-2.5 rounded-xl bg-slate-50 border border-slate-300 text-xs font-semibold text-[#1e2432] focus:outline-none focus:border-[#423A8E]"
                  >
                    <option value="">-- Choose Academic Program --</option>
                    {programs
                      .filter((p) => {
                        if (regModalLevelFilter === "ALL") return true;
                        return p.level?.toUpperCase() === regModalLevelFilter;
                      })
                      .map((p) => (
                        <option key={p.id} value={p.id}>
                          [{p.level || "UG"}] {p.degree ? `${p.degree} in ` : ""}{p.name}
                        </option>
                      ))}
                  </select>
                </div>

                {/* Selected Program Level Callout */}
                {(() => {
                  const activeProg = programs.find((p) => p.id === Number(selectedProgId));
                  if (!activeProg) return null;
                  const isPg = activeProg.level?.toUpperCase() === "PG";
                  return (
                    <div
                      className={`p-3.5 rounded-2xl border text-xs space-y-1.5 ${
                        isPg
                          ? "bg-[#423A8E]/10 border-[#423A8E]/30 text-[#423A8E]"
                          : "bg-[#0D6EFD]/10 border-blue-500/40 text-[#0D6EFD]"
                      }`}
                    >
                      <div className="flex items-center justify-between">
                        <span className="font-extrabold flex items-center gap-1.5">
                          <span>{isPg ? "🔬" : "🎓"}</span>
                          <span>{isPg ? "Postgraduate (PG) Curriculum" : "Undergraduate (UG) Curriculum"}</span>
                        </span>
                        <span className="font-mono font-bold px-2 py-0.5 rounded bg-white/80 border border-current text-[10px]">
                          {activeProg.degree || (isPg ? "M.Tech" : "B.Tech")}
                        </span>
                      </div>
                      <p className="text-[11px] opacity-80 leading-relaxed">
                        {isPg
                          ? "This regulation will govern Postgraduate syllabi, research PEOs, and research outcome matrices."
                          : "This regulation will govern Undergraduate 4-year syllabi, career PEOs, and Washington Accord 12 POs."}
                      </p>
                    </div>
                  );
                })()}

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1.5">Regulation Code</label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. RCS2024"
                    value={regCode}
                    onChange={(e) => setRegCode(e.target.value)}
                    className="w-full px-4 py-2.5 rounded-xl bg-slate-50 border border-slate-300 text-xs text-[#1e2432] focus:outline-none focus:border-[#423A8E]"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1.5">Year</label>
                  <input
                    type="number"
                    required
                    placeholder="e.g. 2024"
                    value={regYear}
                    onChange={(e) => setRegYear(Number(e.target.value))}
                    className="w-full px-4 py-2.5 rounded-xl bg-slate-50 border border-slate-300 text-xs text-[#1e2432] focus:outline-none focus:border-[#423A8E]"
                  />
                </div>

                <div className="flex justify-end gap-3 pt-2">
                  <button
                    type="button"
                    onClick={() => setIsRegModalOpen(false)}
                    className="px-4 py-2 rounded-xl text-xs font-semibold bg-slate-100 text-slate-700 hover:bg-slate-200"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    className="px-5 py-2 rounded-xl text-xs font-semibold bg-[#423A8E] text-white hover:bg-[#352e75] shadow-md shadow-purple-600/30"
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
          <div className="fixed inset-0 bg-slate-50 backdrop-blur-md z-50 flex items-center justify-center p-4">
            <div className="glass-panel max-w-lg w-full p-6 rounded-3xl border border-slate-200 shadow-2xl space-y-6">
              <div className="flex items-center justify-between border-b border-slate-200 pb-3">
                <div className="flex items-center gap-2.5">
                  <span className="text-xl">🖼️</span>
                  <h3 className="text-base font-bold text-[#1e2432]">College Logo & Branding</h3>
                </div>
                <button onClick={() => setIsLogoModalOpen(false)} className="text-slate-500 hover:text-[#1e2432] font-bold">
                  ✕
                </button>
              </div>

              <form onSubmit={handleSaveBranding} className="space-y-5">
                {/* Preview Box */}
                <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200 flex items-center gap-4">
                  <div className="h-14 w-14 rounded-2xl bg-slate-100 border border-[#423A8E]/30 overflow-hidden flex items-center justify-center shrink-0 shadow-lg">
                    {logoUrl ? (
                      <img src={logoUrl} alt="Logo Preview" className="h-full w-full object-cover" />
                    ) : (
                      <span className="text-2xl">🏫</span>
                    )}
                  </div>
                  <div>
                    <h4 className="text-xs font-bold text-[#1e2432]">{currentUser?.college_name || "College Name"}</h4>
                    <p className="text-[11px] text-slate-500">Sidebar & Report Header Preview</p>
                    {logoUrl && (
                      <button
                        type="button"
                        onClick={() => setLogoUrl("")}
                        className="text-[10px] text-[#DC3545] hover:underline mt-1 font-semibold"
                      >
                        Remove Logo
                      </button>
                    )}
                  </div>
                </div>

                {/* File Upload */}
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                    Upload Logo File (PNG, JPG, SVG, WebP)
                  </label>
                  <input
                    type="file"
                    accept="image/*"
                    onChange={handleLogoFileUpload}
                    className="w-full text-xs text-slate-500 file:mr-4 file:py-2 file:px-4 file:rounded-xl file:border-0 file:text-xs file:font-semibold file:bg-[#423A8E] file:text-white hover:file:bg-purple-500 file:cursor-pointer bg-slate-50 rounded-xl border border-slate-200 p-1"
                  />
                </div>

                {/* Direct Image URL */}
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                    Or Enter Public Image URL
                  </label>
                  <input
                    type="url"
                    placeholder="https://crescent.education/wp-content/uploads/2021/04/logo.png"
                    value={logoUrl.startsWith("data:") ? "" : logoUrl}
                    onChange={(e) => setLogoUrl(e.target.value)}
                    className="w-full px-4 py-2.5 rounded-xl bg-slate-50 border border-slate-300 text-xs text-[#1e2432] focus:outline-none focus:border-[#423A8E]"
                  />
                  {logoUrl.startsWith("data:") && (
                    <p className="text-[10px] text-[#198754] mt-1">✓ Local image file loaded into browser</p>
                  )}
                </div>

                {/* Quick Presets */}
                <div>
                  <label className="block text-[11px] font-semibold text-slate-500 mb-1.5">
                    Sample Institution Presets
                  </label>
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={() => setLogoUrl("https://upload.wikimedia.org/wikipedia/commons/thumb/c/c1/Crescent_Institute_logo.svg/512px-Crescent_Institute_logo.svg.png")}
                      className="px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 text-[10px] text-[#423A8E] border border-[#423A8E]/30"
                    >
                      Crescent Seal
                    </button>
                    <button
                      type="button"
                      onClick={() => setLogoUrl("https://upload.wikimedia.org/wikipedia/commons/e/e8/Tesla_logo.png")}
                      className="px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 text-[10px] text-[#423A8E] border border-[#423A8E]/30"
                    >
                      Tech Crest
                    </button>
                  </div>
                </div>

                {/* Primary Color Picker */}
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                    Primary Brand Accent Color
                  </label>
                  <div className="flex items-center gap-3">
                    <input
                      type="color"
                      value={primaryColor}
                      onChange={(e) => setPrimaryColor(e.target.value)}
                      className="h-10 w-14 bg-slate-50 border border-slate-300 rounded-xl cursor-pointer"
                    />
                    <input
                      type="text"
                      value={primaryColor}
                      onChange={(e) => setPrimaryColor(e.target.value)}
                      className="w-32 px-3 py-2 rounded-xl bg-slate-50 border border-slate-300 text-xs font-mono text-[#1e2432] focus:outline-none focus:border-[#423A8E]"
                    />
                  </div>
                </div>

                <div className="flex justify-end gap-3 pt-2">
                  <button
                    type="button"
                    onClick={() => setIsLogoModalOpen(false)}
                    className="px-4 py-2 rounded-xl text-xs font-semibold bg-slate-100 text-slate-700 hover:bg-slate-200"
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

        {/* Modal: Subscribed Plan Info (Super Admin Managed) + IQAC Terminology Overrides */}
        {isInstModalOpen && (
          <div className="fixed inset-0 bg-slate-900/45 backdrop-blur-sm z-50 flex items-center justify-center p-4">
            <div className="glass-panel max-w-2xl w-full p-6 rounded-3xl border border-slate-200 shadow-2xl space-y-5 max-h-[90vh] overflow-y-auto">
              <div className="flex items-center justify-between border-b border-slate-200 pb-3">
                <div>
                  <h3 className="text-base font-bold text-[#1e2432] flex items-center gap-2">
                    <span>🏷️</span> Institution Subscription Plan &amp; Terminology Labels
                  </h3>
                  <p className="text-[11px] text-slate-500">
                    Stream Mode and Licensed Modules are managed centrally by Platform Super Admin. Customize your campus terminology labels below.
                  </p>
                </div>
                <button onClick={() => setIsInstModalOpen(false)} className="text-slate-500 hover:text-[#1e2432] font-bold">✕</button>
              </div>

              <form onSubmit={handleSaveInstitutionConfig} className="space-y-5">
                <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500 block">
                        Assigned Institution Mode (Super Admin Controlled)
                      </span>
                      <p className="text-sm font-extrabold text-[#423A8E] mt-0.5">
                        {instPresets.find((p) => p.institution_type === instType)?.label || instType}
                      </p>
                    </div>
                    <span className="px-2.5 py-1 rounded-full text-[10px] font-bold bg-[#198754]/10 text-[#198754] border border-[#198754]/30">
                      🔒 Managed by Super Admin
                    </span>
                  </div>

                  <div className="space-y-1.5">
                    <span className="text-[11px] font-bold text-slate-700 block">Active Licensed Modules</span>
                    <div className="flex flex-wrap gap-1.5">
                      {Object.entries(instModules).map(([modKey, isOn]) => (
                        <span
                          key={modKey}
                          className={`px-2 py-0.5 rounded-lg text-[10px] font-bold uppercase border ${
                            isOn
                              ? "bg-[#198754]/10 text-[#198754] border-[#198754]/30"
                              : "bg-slate-100 text-slate-400 border-slate-200 line-through"
                          }`}
                        >
                          {isOn ? "✓ " : ""}{modKey.replace("_", " ")}
                        </span>
                      ))}
                    </div>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div className="col-span-full text-xs font-bold text-slate-700">Dynamic Terminology Dictionary (IQAC Customizable)</div>
                  {["department", "program", "regulation", "faculty", "iqac", "courses"].map((k) => (
                    <div key={k}>
                      <label className="block text-[10px] uppercase font-bold text-slate-500 mb-1">Label for {k}</label>
                      <input
                        type="text"
                        value={instTerms[k] || ""}
                        onChange={(e) => {
                          setApplyPresetOnSave(false);
                          setInstTerms((prev) => ({ ...prev, [k]: e.target.value }));
                        }}
                        className="w-full px-3 py-1.5 rounded-xl bg-slate-50 border border-slate-300 text-xs text-[#1e2432] focus:outline-none focus:border-[#423A8E]"
                      />
                    </div>
                  ))}
                </div>

                <div className="flex justify-end gap-3 pt-2 border-t border-slate-200">
                  <button
                    type="button"
                    onClick={() => setIsInstModalOpen(false)}
                    className="px-4 py-2 rounded-xl text-xs font-semibold bg-slate-100 text-slate-700 hover:bg-slate-200"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={savingInst}
                    className="px-5 py-2 rounded-xl text-xs font-semibold bg-[#423A8E] hover:bg-[#352e75] text-white shadow-md disabled:opacity-50"
                  >
                    {savingInst ? "Saving..." : "Save Terminology Labels"}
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
