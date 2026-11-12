"use client";
import { use, useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { api } from "@/lib/api";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";

type PEO = { id: number; regulation_id: number; code: string; statement: string };
type PO = { id: number; regulation_id: number; code: string; statement: string };
type PSO = { id: number; regulation_id: number; code: string; statement: string };
type MissionStatement = { code: string; statement: string };
type RegulationMissions = {
  regulation_id: number;
  program_id: number;
  program_name: string;
  level: string;
  department_id: number;
  department_name: string;
  college_mission: string | null;
  department_mission: string | null;
  program_mission: string | null;
  parsed_statements: MissionStatement[];
};
type PEOMissionMap = {
  id: number;
  regulation_id: number;
  peo_id: number;
  mission_code: string;
  weight: number;
  rationale: string | null;
};
type POPEOMap = { id: number; po_id: number; peo_id: number };
type Course = { id: number; code: string; title: string };

export default function OutcomesPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const regId = Number(id);

  const [activeTab, setActiveTab] = useState<"peos" | "pos" | "po_peo" | "gap">("peos");
  const [loading, setLoading] = useState(true);

  // Data states
  const [missions, setMissions] = useState<RegulationMissions | null>(null);
  const [peos, setPeos] = useState<PEO[]>([]);
  const [pos, setPos] = useState<PO[]>([]);
  const [psos, setPsos] = useState<PSO[]>([]);
  const [peoMissionMaps, setPeoMissionMaps] = useState<PEOMissionMap[]>([]);
  const [poPeoMaps, setPoPeoMaps] = useState<POPEOMap[]>([]);
  const [courses, setCourses] = useState<Course[]>([]);

  // PEO form states
  const [peoCode, setPeoCode] = useState("");
  const [peoStatement, setPeoStatement] = useState("");
  const [addingPeo, setAddingPeo] = useState(false);
  const [editingPeo, setEditingPeo] = useState<PEO | null>(null);

  // PO & PSO form states
  const [poCode, setPoCode] = useState("");
  const [poStatement, setPoStatement] = useState("");
  const [addingPo, setAddingPo] = useState(false);
  const [psoCode, setPsoCode] = useState("");
  const [psoStatement, setPsoStatement] = useState("");
  const [addingPso, setAddingPso] = useState(false);

  // Matrix cell edit modal
  const [activeCell, setActiveCell] = useState<{
    peo: PEO;
    mission: MissionStatement;
    currentWeight: number;
    currentRationale: string;
  } | null>(null);
  const [savingWeight, setSavingWeight] = useState(false);

  // Gap analysis
  const [gapAnalysis, setGapAnalysis] = useState("");
  const [analyzing, setAnalyzing] = useState(false);

  // Template & AI generator state
  const [loadingTemplate, setLoadingTemplate] = useState(false);
  const [templateStream, setTemplateStream] = useState<"ENGINEERING" | "ARTS_SCIENCE" | "COMMERCE">("ENGINEERING");
  const [aiModal, setAiModal] = useState<{
    kind: "PEO" | "PO" | "PSO";
    provider: string;
    items: { code: string; statement: string; rationale?: string | null }[];
  } | null>(null);
  const [aiGenerating, setAiGenerating] = useState(false);
  const [aiApplying, setAiApplying] = useState(false);
  const [aiGuidance, setAiGuidance] = useState("");

  async function handleGenerateAiOutcomes(kind: "PEO" | "PO" | "PSO", customGuidance?: string) {
    setAiGenerating(true);
    try {
      const payload = { stream: templateStream, guidance: customGuidance || undefined };
      const res =
        kind === "PEO"
          ? await api.generatePeosAi(regId, payload)
          : kind === "PO"
          ? await api.generatePosAi(regId, payload)
          : await api.generatePsosAi(regId, payload);
      setAiModal({
        kind,
        provider: res?.provider || "AI",
        items: Array.isArray(res?.items) ? res.items : [],
      });
    } catch (err: unknown) {
      alert(err instanceof Error ? err.message : `Failed to generate ${kind}s with AI`);
    } finally {
      setAiGenerating(false);
    }
  }

  async function handleApplyAiDrafts() {
    if (!aiModal || aiModal.items.length === 0) return;
    setAiApplying(true);
    try {
      const existingList = aiModal.kind === "PEO" ? peos : aiModal.kind === "PO" ? pos : psos;
      const existingByCode = new Map(existingList.map((item) => [item.code.toUpperCase(), item]));
      for (const item of aiModal.items) {
        const code = item.code.trim().toUpperCase();
        const stmt = item.statement.trim();
        if (!code || !stmt) continue;
        const match = existingByCode.get(code);
        if (aiModal.kind === "PEO") {
          if (match) await api.updatePeo(regId, match.id, { code, statement: stmt });
          else await api.createPeo(regId, code, stmt);
        } else if (aiModal.kind === "PO") {
          if (match) await api.updatePo(regId, match.id, { code, statement: stmt });
          else await api.createPo(regId, code, stmt);
        } else {
          if (match) await api.updatePso(regId, match.id, { code, statement: stmt });
          else await api.createPso(regId, code, stmt);
        }
      }
      setAiModal(null);
      await loadAll();
    } catch (err: unknown) {
      alert(err instanceof Error ? err.message : "Failed to save AI-generated outcomes");
    } finally {
      setAiApplying(false);
    }
  }

  const loadAll = useCallback(async () => {
    setLoading(true);
    try {
      const [m, peoList, poList, psoList, pmMap, ppMap, cList] = await Promise.all([
        api.getRegulationMissions(regId).catch(() => null),
        api.listPeos(regId).catch(() => []),
        api.listPos(regId).catch(() => []),
        api.listPsos(regId).catch(() => []),
        api.getPeoMissionMap(regId).catch(() => []),
        api.listPoPeoMap(regId).catch(() => []),
        api.listCourses(regId).catch(() => []),
      ]);

      if (m) setMissions(m);
      setPeos(peoList || []);
      setPos(poList || []);
      setPsos(psoList || []);
      setPeoMissionMaps(pmMap || []);
      setPoPeoMaps(ppMap || []);
      setCourses(cList || []);
    } catch (err) {
      console.error("Failed to load outcomes data", err);
    } finally {
      setLoading(false);
    }
  }, [regId]);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  // PEO Handlers
  async function handleAddPeo(e: React.FormEvent) {
    e.preventDefault();
    if (!peoCode || !peoStatement) return;
    setAddingPeo(true);
    try {
      await api.createPeo(regId, peoCode.trim().toUpperCase(), peoStatement.trim());
      setPeoCode("");
      setPeoStatement("");
      await loadAll();
    } catch (err: unknown) {
      alert(err instanceof Error ? err.message : "Failed to add PEO");
    } finally {
      setAddingPeo(false);
    }
  }

  async function handleUpdatePeo(e: React.FormEvent) {
    e.preventDefault();
    if (!editingPeo) return;
    try {
      await api.updatePeo(regId, editingPeo.id, {
        code: editingPeo.code.trim().toUpperCase(),
        statement: editingPeo.statement.trim(),
      });
      setEditingPeo(null);
      await loadAll();
    } catch (err: unknown) {
      alert(err instanceof Error ? err.message : "Failed to update PEO");
    }
  }

  async function handleDeletePeo(peoId: number) {
    if (!confirm("Are you sure you want to delete this PEO? Associated mission and PO mappings will also be removed.")) return;
    try {
      await api.deletePeo(regId, peoId);
      await loadAll();
    } catch (err: unknown) {
      alert(err instanceof Error ? err.message : "Failed to delete PEO");
    }
  }

  async function handleLoadPeoTemplate(overrideStream?: "ENGINEERING" | "ARTS_SCIENCE" | "COMMERCE") {
    const chosenStream = overrideStream || templateStream;
    const levelStr = missions?.level || "UG";
    if (!confirm(`Load standard ${streamLabel(chosenStream)} ${levelStr} PEO template? Existing PEOs will be preserved.`)) return;
    setLoadingTemplate(true);
    try {
      await api.loadPeoTemplate(regId, levelStr, chosenStream);
      await loadAll();
    } catch (err: unknown) {
      alert(err instanceof Error ? err.message : "Failed to load template");
    } finally {
      setLoadingTemplate(false);
    }
  }

  // Mission <-> PEO Weight Handlers
  function getWeight(peoId: number, missionCode: string) {
    const match = peoMissionMaps.find(
      (m) => m.peo_id === peoId && m.mission_code.toUpperCase() === missionCode.toUpperCase()
    );
    return match?.weight ?? 0;
  }

  function getRationale(peoId: number, missionCode: string) {
    const match = peoMissionMaps.find(
      (m) => m.peo_id === peoId && m.mission_code.toUpperCase() === missionCode.toUpperCase()
    );
    return match?.rationale ?? "";
  }

  async function handleCycleWeight(peo: PEO, mission: MissionStatement) {
    const current = getWeight(peo.id, mission.code);
    // Cycle: 0 -> 3 -> 2 -> 1 -> 0
    let next = 0;
    if (current === 0) next = 3;
    else if (current === 3) next = 2;
    else if (current === 2) next = 1;
    else next = 0;

    try {
      if (next === 0) {
        await api.deletePeoMissionWeight(regId, peo.id, mission.code);
      } else {
        await api.savePeoMissionWeight(regId, peo.id, mission.code, next, getRationale(peo.id, mission.code));
      }
      const updatedMaps = await api.getPeoMissionMap(regId);
      setPeoMissionMaps(updatedMaps);
    } catch (err: unknown) {
      alert(err instanceof Error ? err.message : "Failed to update weight");
    }
  }

  async function handleSaveCellModal(e: React.FormEvent) {
    e.preventDefault();
    if (!activeCell) return;
    setSavingWeight(true);
    try {
      if (activeCell.currentWeight <= 0) {
        await api.deletePeoMissionWeight(regId, activeCell.peo.id, activeCell.mission.code);
      } else {
        await api.savePeoMissionWeight(
          regId,
          activeCell.peo.id,
          activeCell.mission.code,
          activeCell.currentWeight,
          activeCell.currentRationale
        );
      }
      const updatedMaps = await api.getPeoMissionMap(regId);
      setPeoMissionMaps(updatedMaps);
      setActiveCell(null);
    } catch (err: unknown) {
      alert(err instanceof Error ? err.message : "Failed to save mapping");
    } finally {
      setSavingWeight(false);
    }
  }

  // PO & PSO Handlers
  async function handleAddPo(e: React.FormEvent) {
    e.preventDefault();
    if (!poCode || !poStatement) return;
    setAddingPo(true);
    try {
      await api.createPo(regId, poCode.trim().toUpperCase(), poStatement.trim());
      setPoCode("");
      setPoStatement("");
      await loadAll();
    } catch (err: unknown) {
      alert(err instanceof Error ? err.message : "Failed to add PO");
    } finally {
      setAddingPo(false);
    }
  }

  async function handleDeletePo(poId: number) {
    if (!confirm("Are you sure you want to delete this Program Outcome? All associated CO correlation weights will also be removed.")) return;
    try {
      await api.deletePo(regId, poId);
      await loadAll();
    } catch (err: unknown) {
      alert(err instanceof Error ? err.message : "Failed to delete PO");
    }
  }

  async function handleAddPso(e: React.FormEvent) {
    e.preventDefault();
    if (!psoCode || !psoStatement) return;
    setAddingPso(true);
    try {
      await api.createPso(regId, psoCode.trim().toUpperCase(), psoStatement.trim());
      setPsoCode("");
      setPsoStatement("");
      await loadAll();
    } catch (err: unknown) {
      alert(err instanceof Error ? err.message : "Failed to add PSO");
    } finally {
      setAddingPso(false);
    }
  }

  async function handleDeletePso(psoId: number) {
    if (!confirm("Are you sure you want to delete this PSO?")) return;
    try {
      await api.deletePso(regId, psoId);
      await loadAll();
    } catch (err: unknown) {
      alert(err instanceof Error ? err.message : "Failed to delete PSO");
    }
  }

  function streamLabel(s: "ENGINEERING" | "ARTS_SCIENCE" | "COMMERCE") {
    if (s === "ARTS_SCIENCE") return "Arts & Science (UGC / NAAC)";
    if (s === "COMMERCE") return "Commerce & Management";
    return "Engineering (NBA)";
  }

  async function handleLoadPoTemplate(overrideStream?: "ENGINEERING" | "ARTS_SCIENCE" | "COMMERCE") {
    const chosenStream = overrideStream || templateStream;
    const levelStr = missions?.level || "UG";
    const count = levelStr === "PG" ? 6 : chosenStream === "ENGINEERING" ? 12 : 8;
    if (!confirm(`Load standard ${count} ${streamLabel(chosenStream)} ${levelStr} Programme Outcomes? Existing POs will be preserved.`)) return;
    setLoadingTemplate(true);
    try {
      await api.loadPoTemplate(regId, levelStr, chosenStream);
      await loadAll();
    } catch (err: unknown) {
      alert(err instanceof Error ? err.message : "Failed to load PO template");
    } finally {
      setLoadingTemplate(false);
    }
  }

  async function handleLoadPsoTemplate(overrideStream?: "ENGINEERING" | "ARTS_SCIENCE" | "COMMERCE") {
    const chosenStream = overrideStream || templateStream;
    const levelStr = missions?.level || "UG";
    if (!confirm(`Load standard ${streamLabel(chosenStream)} ${levelStr} Programme Specific Outcomes (PSOs)? Existing PSOs will be preserved.`)) return;
    setLoadingTemplate(true);
    try {
      await api.loadPsoTemplate(regId, levelStr, chosenStream);
      await loadAll();
    } catch (err: unknown) {
      alert(err instanceof Error ? err.message : "Failed to load PSO template");
    } finally {
      setLoadingTemplate(false);
    }
  }

  async function handleAutoMapPoPeo(useAi = false) {
    if (pos.length === 0 || peos.length === 0) {
      alert("Please ensure both POs and PEOs are loaded before auto-aligning.");
      return;
    }
    setLoadingTemplate(true);
    try {
      const updated = useAi ? await api.aiAlignPoPeo(regId) : await api.autoMapPoPeo(regId);
      setPoPeoMaps(updated);
    } catch (err: unknown) {
      alert(err instanceof Error ? err.message : "Failed to auto-align PO-PEO matrix");
    } finally {
      setLoadingTemplate(false);
    }
  }

  // PO <-> PEO Mapping Toggle
  async function handleTogglePoPeoMap(poId: number, peoId: number) {
    const isMapped = poPeoMaps.some((m) => m.po_id === poId && m.peo_id === peoId);
    try {
      if (isMapped) {
        await api.deletePoPeoMap(regId, poId, peoId);
      } else {
        await api.mapPoPeo(regId, poId, peoId);
      }
      const updated = await api.listPoPeoMap(regId);
      setPoPeoMaps(updated);
    } catch (err: unknown) {
      alert(err instanceof Error ? err.message : "Failed to toggle PO-PEO map");
    }
  }

  // Gap Analysis
  async function handleAnalyzeGap(e: React.FormEvent) {
    e.preventDefault();
    setAnalyzing(true);
    setGapAnalysis("");
    try {
      const res = await api.gapAnalysis(regId);
      setGapAnalysis(res.analysis);
    } catch (err: unknown) {
      alert(err instanceof Error ? err.message : "Failed to analyze gap");
    } finally {
      setAnalyzing(false);
    }
  }

  const isPG = missions?.level?.toUpperCase() === "PG";
  const missionStatements = missions?.parsed_statements || [];

  return (
    <div className="space-y-8 max-w-7xl mx-auto text-slate-800 bg-[#f4f6fa] min-h-screen p-6 md:p-10">
      {/* Top Header & Breadcrumbs */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-slate-200 pb-6">
        <div>
          <div className="flex items-center gap-2 text-xs font-semibold text-slate-500 mb-2">
            <Link href="/org" className="hover:text-[#423A8E] transition-colors">
              🏛️ Org Hierarchy
            </Link>
            <span>/</span>
            <span>Regulations</span>
            <span>/</span>
            <span className="text-[#423A8E]">Outcomes Engine</span>
          </div>
          <div className="flex items-center gap-3">
            <h1 className="text-3xl font-extrabold tracking-tight text-[#1e2432] flex items-center gap-2.5">
              <span>🎯</span> Outcomes & Educational Objectives
            </h1>
            <span
              className={`px-3 py-1 rounded-full text-xs font-black uppercase tracking-wider ${
                isPG
                  ? "bg-[#423A8E]/10 text-[#423A8E] border border-[#423A8E]/30"
                  : "bg-[#0D6EFD]/10 text-[#0D6EFD] border border-[#0D6EFD]/30"
              }`}
            >
              {isPG ? "Postgraduate (PG)" : "Undergraduate (UG)"}
            </span>
          </div>
          <p className="text-xs text-slate-500 mt-1">
            Program: <strong className="text-slate-800">{missions?.program_name || "Program"}</strong> • Department:{" "}
            <strong className="text-slate-800">{missions?.department_name || "Department"}</strong>
          </p>
        </div>

        <div className="flex items-center gap-3">
          <Link
            href="/courses"
            className="px-4 py-2 rounded-xl text-xs font-bold bg-slate-50 border border-slate-200 hover:bg-slate-100 text-slate-800 transition-all flex items-center gap-1.5"
          >
            ← Course Catalog
          </Link>
          <a
            href={api.reportUrl(regId)}
            className="px-4 py-2 rounded-xl text-xs font-bold bg-gradient-to-r from-purple-600 to-indigo-600 hover:from-purple-500 hover:to-indigo-500 text-white shadow-lg shadow-purple-900/30 transition-all flex items-center gap-1.5"
          >
            📥 Export SAR Report
          </a>
        </div>
      </div>

      {/* OBE Stepper Indicator */}
      <div className="glass-panel p-4 rounded-2xl border border-slate-200 flex items-center justify-between text-xs overflow-x-auto">
        <div className="flex items-center gap-2 font-bold text-slate-500 shrink-0">
          <span className="w-5 h-5 rounded-full bg-[#198754]/10 text-[#198754] border border-[#198754]/30 flex items-center justify-center text-[10px]">✓</span>
          <span>1. Vision & Mission</span>
        </div>
        <span className="text-slate-700 mx-2">→</span>
        <button
          onClick={() => setActiveTab("peos")}
          className={`flex items-center gap-2 transition-all shrink-0 px-3 py-1 rounded-xl border ${
            activeTab === "peos"
              ? "font-black text-[#423A8E] bg-[#423A8E]/10 border-[#423A8E]/30 shadow-sm"
              : peos.length > 0
              ? "font-bold text-[#198754] bg-emerald-500/5 border-[#198754]/30"
              : "font-semibold text-slate-500 border-transparent hover:border-slate-200"
          }`}
        >
          <span className={`w-5 h-5 rounded-full flex items-center justify-center text-[10px] ${
            activeTab === "peos" ? "bg-purple-500 text-white" : peos.length > 0 ? "bg-[#198754]/10 text-[#198754]" : "bg-slate-100 text-slate-500"
          }`}>
            {peos.length > 0 && activeTab !== "peos" ? "✓" : "2"}
          </span>
          <span>2. PEOs ({peos.length})</span>
        </button>
        <span className="text-slate-700 mx-2">→</span>
        <button
          onClick={() => setActiveTab("pos")}
          className={`flex items-center gap-2 transition-all shrink-0 px-3 py-1 rounded-xl border ${
            activeTab === "pos" || activeTab === "po_peo"
              ? "font-black text-[#423A8E] bg-[#423A8E]/10 border-[#423A8E]/30 shadow-sm"
              : pos.length > 0
              ? "font-bold text-[#198754] bg-emerald-500/5 border-[#198754]/30"
              : "font-semibold text-slate-500 border-transparent hover:border-slate-200"
          }`}
        >
          <span className={`w-5 h-5 rounded-full flex items-center justify-center text-[10px] ${
            activeTab === "pos" || activeTab === "po_peo" ? "bg-purple-500 text-white" : pos.length > 0 ? "bg-[#198754]/10 text-[#198754]" : "bg-slate-100 text-slate-500"
          }`}>
            {pos.length > 0 && activeTab !== "pos" && activeTab !== "po_peo" ? "✓" : "3"}
          </span>
          <span>3. POs & PSOs ({pos.length + psos.length})</span>
        </button>
        <span className="text-slate-700 mx-2">→</span>
        <Link href="/courses" className="flex items-center gap-2 font-semibold text-slate-500 hover:text-slate-700 shrink-0">
          <span className="w-5 h-5 rounded-full bg-slate-100 text-slate-500 flex items-center justify-center text-[10px]">4</span>
          <span>4. COs & Matrix</span>
        </Link>
        <span className="text-slate-700 mx-2">→</span>
        <Link href="/attainment" className="flex items-center gap-2 font-semibold text-slate-500 hover:text-slate-700 shrink-0">
          <span className="w-5 h-5 rounded-full bg-slate-100 text-slate-500 flex items-center justify-center text-[10px]">5</span>
          <span>5. Attainment & CQI</span>
        </Link>
      </div>

      {/* Tabs Navigation */}
      <div className="flex items-center gap-2 border-b border-slate-200">
        <button
          onClick={() => setActiveTab("peos")}
          className={`px-5 py-3 text-xs font-bold rounded-t-xl transition-all border-b-2 flex items-center gap-2 ${
            activeTab === "peos"
              ? "border-[#423A8E] text-[#423A8E] bg-[#423A8E]/10"
              : "border-transparent text-slate-500 hover:text-slate-800"
          }`}
        >
          <span>🎯</span> Programme Educational Objectives (PEOs) & Matrix
          <span className="px-2 py-0.5 rounded-full text-[10px] bg-slate-100 text-slate-700 font-mono">
            {peos.length}
          </span>
        </button>

        <button
          onClick={() => setActiveTab("pos")}
          className={`px-5 py-3 text-xs font-bold rounded-t-xl transition-all border-b-2 flex items-center gap-2 ${
            activeTab === "pos"
              ? "border-[#423A8E] text-[#423A8E] bg-[#423A8E]/10"
              : "border-transparent text-slate-500 hover:text-slate-800"
          }`}
        >
          <span>📋</span> Programme Outcomes (POs & PSOs)
          <span className="px-2 py-0.5 rounded-full text-[10px] bg-slate-100 text-slate-700 font-mono">
            {pos.length + psos.length}
          </span>
        </button>

        <button
          onClick={() => setActiveTab("po_peo")}
          className={`px-5 py-3 text-xs font-bold rounded-t-xl transition-all border-b-2 flex items-center gap-2 ${
            activeTab === "po_peo"
              ? "border-[#423A8E] text-[#423A8E] bg-[#423A8E]/10"
              : "border-transparent text-slate-500 hover:text-slate-800"
          }`}
        >
          <span>🔗</span> PO-PEO Correlation Matrix
        </button>

        <button
          onClick={() => setActiveTab("gap")}
          className={`px-5 py-3 text-xs font-bold rounded-t-xl transition-all border-b-2 flex items-center gap-2 ${
            activeTab === "gap"
              ? "border-[#423A8E] text-[#423A8E] bg-[#423A8E]/10"
              : "border-transparent text-slate-500 hover:text-slate-800"
          }`}
        >
          <span>🔍</span> Curriculum Gap Analyzer
        </button>
      </div>

      {/* ================= TAB 1: PEOs & Mission Matrix (Phase 2) ================= */}
      {activeTab === "peos" && (
        <div className="space-y-8">
          {/* Card 1: Department Mission Anchors */}
          <div className="glass-panel p-6 rounded-3xl border border-slate-200 space-y-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <span className="text-xl">🏛️</span>
                <div>
                  <h3 className="text-base font-bold text-[#1e2432]">Department Mission Anchors (NBA Criterion 1.1)</h3>
                  <p className="text-xs text-slate-500">
                    Statements against which Programme Educational Objectives are mapped and evaluated for consistency.
                  </p>
                </div>
              </div>
              <Link
                href="/org"
                className="text-xs font-bold text-[#423A8E] hover:text-[#423A8E] underline underline-offset-4"
              >
                Edit in Org Structure ➔
              </Link>
            </div>

            {missionStatements.length === 0 ? (
              <div className="p-4 rounded-xl bg-amber-500/10 border border-amber-500/30 text-xs text-amber-700 flex items-center gap-2">
                <span>⚠️</span>
                <span>
                  No mission statements defined for this department. Please define department mission in Org Structure.
                </span>
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3 pt-2">
                {missionStatements.map((m) => (
                  <div
                    key={m.code}
                    className="p-3.5 rounded-xl bg-white border border-slate-200 flex items-start gap-3"
                  >
                    <span className="px-2 py-0.5 rounded bg-[#0D6EFD]/10 text-[#0D6EFD] border border-blue-500/30 font-mono font-bold text-xs shrink-0">
                      {m.code}
                    </span>
                    <p className="text-xs text-slate-700 leading-relaxed">{m.statement}</p>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Card 2: PEOs List & Creator */}
          <div className="glass-panel p-6 rounded-3xl border border-slate-200 space-y-6">
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
              <div>
                <h3 className="text-xl font-extrabold text-[#1e2432] flex items-center gap-2">
                  <span>🎓</span> Programme Educational Objectives (PEOs)
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  Expected career achievements, continuous learning milestones, and leadership impact 3–5 years
                  post-graduation.
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <select
                  aria-label="Template Stream"
                  value={templateStream}
                  onChange={(e) => setTemplateStream(e.target.value as "ENGINEERING" | "ARTS_SCIENCE" | "COMMERCE")}
                  className="px-3 py-2 rounded-xl bg-slate-50 border border-slate-300 text-xs font-bold text-[#1e2432]"
                >
                  <option value="ENGINEERING">Engineering (NBA)</option>
                  <option value="ARTS_SCIENCE">Arts &amp; Science (UGC/NAAC)</option>
                  <option value="COMMERCE">Commerce &amp; Mgmt</option>
                </select>
                <button
                  onClick={() => handleLoadPeoTemplate()}
                  disabled={loadingTemplate || aiGenerating}
                  className="px-4 py-2 rounded-xl text-xs font-bold bg-[#423A8E] hover:bg-[#352e75] text-white shadow-md transition-all flex items-center gap-2 disabled:opacity-50"
                >
                  <span>✨</span>
                  {loadingTemplate
                    ? "Loading Template..."
                    : `Load ${
                        templateStream === "ENGINEERING"
                          ? `NBA ${isPG ? "PG" : "UG"}`
                          : templateStream === "ARTS_SCIENCE"
                          ? "Arts & Science"
                          : "Commerce"
                      } PEOs`}
                </button>
                <button
                  onClick={() => handleGenerateAiOutcomes("PEO")}
                  disabled={loadingTemplate || aiGenerating}
                  className="px-4 py-2 rounded-xl text-xs font-bold bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-500 hover:to-teal-500 text-white shadow-md transition-all flex items-center gap-1.5 disabled:opacity-50"
                  title="Draft custom PEOs tailored to this Program, Department Vision & Mission using AI"
                >
                  <span>🤖</span>
                  {aiGenerating ? "Generating..." : "Generate PEOs with AI"}
                </button>
              </div>
            </div>

            {/* PEO Items */}
            {peos.length === 0 ? (
              <div className="text-center py-10 rounded-2xl border border-dashed border-slate-200 bg-white">
                <p className="text-sm font-semibold text-slate-500">No PEOs defined yet.</p>
                <p className="text-xs text-slate-500 mt-1">
                  Click above to load standard NBA templates, or add custom PEOs below.
                </p>
              </div>
            ) : (
              <div className="divide-y divide-slate-200">
                {peos.map((peo) => (
                  <div key={peo.id} className="py-4 flex items-start justify-between gap-4 group">
                    <div className="space-y-1.5 max-w-4xl">
                      <div className="flex items-center gap-2">
                        <span className="px-2.5 py-0.5 rounded-lg font-mono font-black text-xs bg-[#423A8E]/10 text-[#423A8E] border border-[#423A8E]/30">
                          {peo.code}
                        </span>
                        <span className="text-[11px] text-slate-500 font-medium">3–5 Years Post-Graduation</span>
                      </div>
                      <p className="text-xs text-slate-800 leading-relaxed font-medium">{peo.statement}</p>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        onClick={() => setEditingPeo(peo)}
                        className="px-2.5 py-1.5 rounded-lg border border-slate-300 hover:border-slate-300 bg-slate-50 text-slate-700 hover:text-[#1e2432] text-xs font-semibold transition-all"
                      >
                        ✏️ Edit
                      </button>
                      <button
                        onClick={() => handleDeletePeo(peo.id)}
                        className="px-2.5 py-1.5 rounded-lg border border-[#DC3545]/30 text-[#DC3545] hover:bg-[#bb2d3b] hover:text-[#1e2432] text-xs font-semibold transition-all opacity-70 group-hover:opacity-100"
                      >
                        🗑️ Delete
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}

            {/* Add Custom PEO Form */}
            <div className="pt-4 border-t border-slate-200">
              <h4 className="text-xs font-bold uppercase tracking-wider text-[#423A8E] mb-3">Add Custom PEO</h4>
              <form onSubmit={handleAddPeo} className="grid grid-cols-1 md:grid-cols-4 gap-4">
                <div className="md:col-span-1">
                  <label className="block text-[10px] font-bold text-slate-500 uppercase mb-1">Code</label>
                  <input
                    type="text"
                    required
                    placeholder={`e.g. PEO${peos.length + 1}`}
                    value={peoCode}
                    onChange={(e) => setPeoCode(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl bg-white border border-slate-200 focus:border-[#423A8E] text-xs font-mono font-bold text-[#1e2432] uppercase focus:outline-none"
                  />
                </div>
                <div className="md:col-span-3">
                  <label className="block text-[10px] font-bold text-slate-500 uppercase mb-1">
                    PEO Statement / Career Expectation
                  </label>
                  <div className="flex gap-2">
                    <input
                      type="text"
                      required
                      placeholder="e.g. Graduates will achieve professional success in software systems and engineering..."
                      value={peoStatement}
                      onChange={(e) => setPeoStatement(e.target.value)}
                      className="flex-1 px-4 py-2 rounded-xl bg-white border border-slate-200 focus:border-[#423A8E] text-xs text-[#1e2432] focus:outline-none"
                    />
                    <button
                      type="submit"
                      disabled={addingPeo}
                      className="px-4 py-2 rounded-xl text-xs font-bold bg-[#423A8E] hover:bg-[#352e75] text-white shadow transition-all shrink-0 disabled:opacity-50"
                    >
                      {addingPeo ? "Adding..." : "+ Add PEO"}
                    </button>
                  </div>
                </div>
              </form>
            </div>
          </div>

          {/* Card 3: Consistency Matrix of PEOs with Mission (NBA Criterion 1.5) */}
          <div className="glass-panel p-6 rounded-3xl border border-slate-200 space-y-4">
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-2">
              <div>
                <h3 className="text-xl font-extrabold text-[#1e2432] flex items-center gap-2">
                  <span>📊</span> Mission ↔ PEO Consistency Matrix (NBA Criterion 1.5)
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  Click any cell to cycle weights: <strong className="text-slate-700">—</strong> (None) →{" "}
                  <strong className="text-[#423A8E]">3</strong> (Substantial) →{" "}
                  <strong className="text-[#0D6EFD]">2</strong> (Moderate) →{" "}
                  <strong className="text-amber-700">1</strong> (Slight). Click &quot;Rationale&quot; to provide justifying evidence.
                </p>
              </div>

              {/* Legend */}
              <div className="flex items-center gap-3 text-[11px] font-semibold text-slate-500">
                <span className="flex items-center gap-1">
                  <span className="w-3 h-3 rounded bg-purple-500/30 border border-[#423A8E]"></span> 3 = Substantial
                </span>
                <span className="flex items-center gap-1">
                  <span className="w-3 h-3 rounded bg-blue-500/30 border border-blue-500"></span> 2 = Moderate
                </span>
                <span className="flex items-center gap-1">
                  <span className="w-3 h-3 rounded bg-amber-500/30 border border-amber-500"></span> 1 = Slight
                </span>
              </div>
            </div>

            {peos.length === 0 || missionStatements.length === 0 ? (
              <p className="text-xs text-slate-500 italic py-6 text-center">
                Requires at least one PEO and one Department Mission statement to render the Consistency Matrix.
              </p>
            ) : (
              <div className="overflow-x-auto rounded-2xl border border-slate-200">
                <table className="w-full text-left text-xs border-collapse">
                  <thead>
                    <tr className="bg-slate-50 border-b border-slate-200 text-slate-700 font-bold">
                      <th className="py-3 px-4 w-28">PEO Code</th>
                      <th className="py-3 px-4 min-w-[280px]">Educational Objective</th>
                      {missionStatements.map((m) => (
                        <th key={m.code} className="py-3 px-4 text-center w-24">
                          <span title={m.statement} className="cursor-help underline decoration-dotted font-mono">
                            {m.code}
                          </span>
                        </th>
                      ))}
                      <th className="py-3 px-4 text-center w-24 text-slate-500">Avg Level</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200 bg-white">
                    {peos.map((peo) => {
                      let totalWeight = 0;
                      let mappedCount = 0;

                      return (
                        <tr key={peo.id} className="hover:bg-slate-50 transition-colors">
                          <td className="py-3.5 px-4 font-mono font-black text-[#423A8E]">{peo.code}</td>
                          <td className="py-3.5 px-4 text-slate-700 text-xs leading-relaxed max-w-md">
                            {peo.statement}
                          </td>
                          {missionStatements.map((m) => {
                            const weight = getWeight(peo.id, m.code);
                            const rationale = getRationale(peo.id, m.code);
                            if (weight > 0) {
                              totalWeight += weight;
                              mappedCount++;
                            }

                            return (
                              <td key={m.code} className="py-3.5 px-4 text-center">
                                <div className="flex flex-col items-center gap-1">
                                  <button
                                    onClick={() => handleCycleWeight(peo, m)}
                                    title="Click to cycle correlation weight"
                                    className={`w-9 h-8 rounded-lg font-mono font-black text-xs transition-all flex items-center justify-center ${
                                      weight === 3
                                        ? "bg-purple-600/30 text-[#423A8E] border border-[#423A8E] shadow-sm"
                                        : weight === 2
                                        ? "bg-blue-600/30 text-[#0D6EFD] border border-blue-500"
                                        : weight === 1
                                        ? "bg-amber-600/30 text-amber-700 border border-amber-500"
                                        : "bg-slate-50 text-slate-600 border border-slate-200 hover:border-slate-300"
                                    }`}
                                  >
                                    {weight > 0 ? weight : "—"}
                                  </button>

                                  <button
                                    onClick={() =>
                                      setActiveCell({
                                        peo,
                                        mission: m,
                                        currentWeight: weight,
                                        currentRationale: rationale,
                                      })
                                    }
                                    className="text-[9px] text-slate-500 hover:text-[#423A8E] transition-colors"
                                  >
                                    {rationale ? "📝 Rationale" : "+ note"}
                                  </button>
                                </div>
                              </td>
                            );
                          })}

                          <td className="py-3.5 px-4 text-center font-mono font-bold text-slate-700">
                            {mappedCount > 0 ? (totalWeight / mappedCount).toFixed(2) : "0.00"}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}

      {/* ================= TAB 2: POs & PSOs ================= */}
      {activeTab === "pos" && (
        <div className="space-y-8">
          {/* Quick Concept Explainer Banner */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div className="p-4 rounded-2xl bg-[#423A8E]/10 border border-[#423A8E]/30">
              <div className="flex items-center gap-2 text-xs font-black text-[#423A8E] mb-1">
                <span>🎯</span> What is PEO?
              </div>
              <p className="text-[11px] text-slate-700 leading-relaxed">
                <strong>Programme Educational Objectives</strong>: Career milestones expected <strong>3–5 years after graduation</strong> (e.g. leadership, higher studies, professional ethics).
              </p>
            </div>
            <div className="p-4 rounded-2xl bg-[#0D6EFD]/10 border border-[#0D6EFD]/30">
              <div className="flex items-center gap-2 text-xs font-black text-[#0D6EFD] mb-1">
                <span>📋</span> What is PO?
              </div>
              <p className="text-[11px] text-slate-700 leading-relaxed">
                <strong>Programme Outcomes</strong>: Skills and knowledge graduates acquire <strong>at the point of graduation</strong> ({isPG ? "6 NBA Research Attributes for PG" : "12 Washington Accord Attributes for UG"}).
              </p>
            </div>
            <div className="p-4 rounded-2xl bg-[#198754]/10 border border-[#198754]/30">
              <div className="flex items-center gap-2 text-xs font-black text-[#198754] mb-1">
                <span>⚡</span> What is PSO?
              </div>
              <p className="text-[11px] text-slate-700 leading-relaxed">
                <strong>Programme Specific Outcomes</strong>: 2 to 4 domain-specific capabilities unique to this branch (e.g. Cloud Architecture, AI & Data Engineering).
              </p>
            </div>
          </div>

          {/* Programme Outcomes (POs) Card */}
          <div className="glass-panel p-6 rounded-3xl border border-slate-200 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h3 className="text-xl font-extrabold text-[#1e2432] flex items-center gap-2">
                  <span>📋</span> Programme Outcomes (POs)
                </h3>
                <p className="text-xs text-slate-500">
                  Graduate attributes defining competencies students achieve upon completing the {missions?.level} program.
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2 shrink-0">
                <select
                  aria-label="PO Template Stream"
                  value={templateStream}
                  onChange={(e) => setTemplateStream(e.target.value as "ENGINEERING" | "ARTS_SCIENCE" | "COMMERCE")}
                  className="px-3 py-2 rounded-xl bg-slate-50 border border-slate-300 text-xs font-bold text-[#1e2432]"
                >
                  <option value="ENGINEERING">Engineering (NBA 12/6 POs)</option>
                  <option value="ARTS_SCIENCE">Arts &amp; Science (NAAC 8/6 POs)</option>
                  <option value="COMMERCE">Commerce &amp; Mgmt (8/6 POs)</option>
                </select>
                <button
                  onClick={() => handleLoadPoTemplate()}
                  disabled={loadingTemplate || aiGenerating}
                  className="px-4 py-2 rounded-xl text-xs font-black bg-gradient-to-r from-purple-600 to-indigo-600 hover:from-purple-500 hover:to-indigo-500 text-white shadow-lg shadow-purple-900/40 transition-all flex items-center gap-2 shrink-0 disabled:opacity-50"
                >
                  <span>⚡</span>
                  {loadingTemplate
                    ? "Loading..."
                    : templateStream === "ENGINEERING"
                    ? `Load NBA ${isPG ? "6 Research" : "12 Graduate"} POs`
                    : templateStream === "ARTS_SCIENCE"
                    ? `Load Arts & Science ${isPG ? "6 PG" : "8 UG"} POs`
                    : `Load Commerce ${isPG ? "6 PG" : "8 UG"} POs`}
                </button>
                <button
                  onClick={() => handleGenerateAiOutcomes("PO")}
                  disabled={loadingTemplate || aiGenerating}
                  className="px-4 py-2 rounded-xl text-xs font-bold bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-500 hover:to-teal-500 text-white shadow-md transition-all flex items-center gap-1.5 shrink-0 disabled:opacity-50"
                  title="Draft custom POs tailored to this Program & Department Vision/Mission using AI"
                >
                  <span>🤖</span>
                  {aiGenerating ? "Generating..." : "Generate POs with AI"}
                </button>
              </div>
            </div>

            {pos.length === 0 ? (
              <p className="text-xs text-slate-500 italic py-4">No Program Outcomes added yet. Load template above or create one manually.</p>
            ) : (
              <div className="divide-y divide-slate-200">
                {pos.map((p) => (
                  <div key={p.id} className="py-3.5 flex items-start justify-between gap-4 group">
                    <div className="space-y-1">
                      <span className="text-xs font-mono font-extrabold text-[#423A8E] px-2 py-0.5 rounded bg-[#423A8E]/10 border border-[#423A8E]/30">
                        {p.code}
                      </span>
                      <p className="text-xs font-semibold text-slate-800 mt-1 leading-relaxed">{p.statement}</p>
                    </div>

                    <button
                      onClick={() => handleDeletePo(p.id)}
                      className="px-2.5 py-1.5 rounded-lg border border-[#DC3545]/30 text-[#DC3545] hover:bg-[#bb2d3b] hover:text-[#1e2432] transition-all text-xs font-bold opacity-60 group-hover:opacity-100"
                    >
                      🗑️ Delete
                    </button>
                  </div>
                ))}
              </div>
            )}

            {/* Add PO Form */}
            <form onSubmit={handleAddPo} className="pt-4 border-t border-slate-200 flex gap-4 items-end">
              <div className="w-28">
                <label className="block text-[10px] font-bold text-slate-500 uppercase mb-1">PO Code</label>
                <input
                  type="text"
                  required
                  placeholder={`PO${pos.length + 1}`}
                  value={poCode}
                  onChange={(e) => setPoCode(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl bg-white border border-slate-200 focus:border-[#423A8E] text-xs font-bold font-mono text-[#1e2432] uppercase focus:outline-none"
                />
              </div>
              <div className="flex-1">
                <label className="block text-[10px] font-bold text-slate-500 uppercase mb-1">PO Statement</label>
                <input
                  type="text"
                  required
                  placeholder="e.g. Apply engineering knowledge to solve complex computing problems..."
                  value={poStatement}
                  onChange={(e) => setPoStatement(e.target.value)}
                  className="w-full px-4 py-2 rounded-xl bg-white border border-slate-200 focus:border-[#423A8E] text-xs text-[#1e2432] focus:outline-none"
                />
              </div>
              <button
                type="submit"
                disabled={addingPo}
                className="px-4 py-2 rounded-xl text-xs font-bold bg-[#423A8E] hover:bg-[#352e75] text-white shadow transition-all shrink-0 disabled:opacity-50"
              >
                {addingPo ? "Adding..." : "+ Add PO"}
              </button>
            </form>
          </div>

          {/* Programme Specific Outcomes (PSOs) Card */}
          <div className="glass-panel p-6 rounded-3xl border border-slate-200 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h3 className="text-xl font-extrabold text-[#1e2432] flex items-center gap-2">
                  <span>⚡</span> Programme Specific Outcomes (PSOs)
                </h3>
                <p className="text-xs text-slate-500">
                  2 to 4 domain-specific outcomes tailored exclusively to {missions?.program_name}.
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2 shrink-0">
                <button
                  onClick={() => handleLoadPsoTemplate()}
                  disabled={loadingTemplate || aiGenerating}
                  className="px-4 py-2 rounded-xl text-xs font-black bg-blue-600/30 hover:bg-blue-600/40 text-[#0D6EFD] border border-blue-500/40 transition-all flex items-center gap-2 shrink-0 disabled:opacity-50"
                >
                  <span>⚡</span>
                  {loadingTemplate
                    ? "Loading..."
                    : `Load ${
                        templateStream === "ENGINEERING"
                          ? "NBA Branch"
                          : templateStream === "ARTS_SCIENCE"
                          ? "Arts & Science"
                          : "Commerce"
                      } PSOs`}
                </button>
                <button
                  onClick={() => handleGenerateAiOutcomes("PSO")}
                  disabled={loadingTemplate || aiGenerating}
                  className="px-4 py-2 rounded-xl text-xs font-bold bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-500 hover:to-teal-500 text-white shadow-md transition-all flex items-center gap-1.5 shrink-0 disabled:opacity-50"
                  title="Draft custom PSOs tailored to this Program & Department Vision/Mission using AI"
                >
                  <span>🤖</span>
                  {aiGenerating ? "Generating..." : "Generate PSOs with AI"}
                </button>
              </div>
            </div>

            {psos.length === 0 ? (
              <p className="text-xs text-slate-500 italic py-4">No PSOs defined yet. Load branch template or create one below.</p>
            ) : (
              <div className="divide-y divide-slate-200">
                {psos.map((pso) => (
                  <div key={pso.id} className="py-3.5 flex items-start justify-between gap-4 group">
                    <div className="space-y-1">
                      <span className="text-xs font-mono font-extrabold text-[#0D6EFD] px-2 py-0.5 rounded bg-[#0D6EFD]/10 border border-blue-500/20">
                        {pso.code}
                      </span>
                      <p className="text-xs font-semibold text-slate-800 mt-1 leading-relaxed">{pso.statement}</p>
                    </div>

                    <button
                      onClick={() => handleDeletePso(pso.id)}
                      className="px-2.5 py-1.5 rounded-lg border border-[#DC3545]/30 text-[#DC3545] hover:bg-[#bb2d3b] hover:text-[#1e2432] transition-all text-xs font-bold opacity-60 group-hover:opacity-100"
                    >
                      🗑️ Delete
                    </button>
                  </div>
                ))}
              </div>
            )}

            {/* Add PSO Form */}
            <form onSubmit={handleAddPso} className="pt-4 border-t border-slate-200 flex gap-4 items-end">
              <div className="w-28">
                <label className="block text-[10px] font-bold text-slate-500 uppercase mb-1">PSO Code</label>
                <input
                  type="text"
                  required
                  placeholder={`PSO${psos.length + 1}`}
                  value={psoCode}
                  onChange={(e) => setPsoCode(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl bg-white border border-slate-200 focus:border-blue-500 text-xs font-bold font-mono text-[#1e2432] uppercase focus:outline-none"
                />
              </div>
              <div className="flex-1">
                <label className="block text-[10px] font-bold text-slate-500 uppercase mb-1">PSO Statement</label>
                <input
                  type="text"
                  required
                  placeholder="e.g. Design intelligent AI and data-driven systems meeting cloud architectural standards..."
                  value={psoStatement}
                  onChange={(e) => setPsoStatement(e.target.value)}
                  className="w-full px-4 py-2 rounded-xl bg-white border border-slate-200 focus:border-blue-500 text-xs text-[#1e2432] focus:outline-none"
                />
              </div>
              <button
                type="submit"
                disabled={addingPso}
                className="px-4 py-2 rounded-xl text-xs font-bold bg-[#0D6EFD] hover:bg-[#0b5ed7] text-white shadow transition-all shrink-0 disabled:opacity-50"
              >
                {addingPso ? "Adding..." : "+ Add PSO"}
              </button>
            </form>
          </div>
        </div>
      )}

      {/* ================= TAB 3: PO-PEO Correlation Matrix ================= */}
      {activeTab === "po_peo" && (
        <div className="glass-panel p-6 rounded-3xl border border-slate-200 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h3 className="text-xl font-extrabold text-[#1e2432] flex items-center gap-2">
                <span>🔗</span> PO ↔ PEO Correlation Matrix
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                Establishes alignment between student graduation outcomes (POs) and long-term career objectives (PEOs).
                Click any cell to toggle correlation.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <button
                onClick={() => handleAutoMapPoPeo(false)}
                disabled={loadingTemplate || pos.length === 0 || peos.length === 0}
                className="px-4 py-2 rounded-xl text-xs font-black bg-gradient-to-r from-purple-600 to-pink-600 hover:from-purple-500 hover:to-pink-500 text-white shadow-lg shadow-purple-900/40 transition-all flex items-center gap-2 shrink-0 disabled:opacity-50"
                title="Applies fixed NBA Engineering UG/PG lookup matrix"
              >
                <span>⚡</span>
                {loadingTemplate ? "Aligning..." : "Auto-Align NBA PO-PEO Matrix"}
              </button>
              <button
                onClick={() => handleAutoMapPoPeo(true)}
                disabled={loadingTemplate || pos.length === 0 || peos.length === 0}
                className="px-4 py-2 rounded-xl text-xs font-bold bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-500 hover:to-teal-500 text-white shadow-md transition-all flex items-center gap-1.5 shrink-0 disabled:opacity-50"
                title="Uses AI to semantically align any POs and PEOs (Engineering, Arts, Commerce, or custom)"
              >
                <span>🤖</span>
                {loadingTemplate ? "Aligning..." : "Auto-Align PO-PEO with AI"}
              </button>
            </div>
          </div>

          {pos.length === 0 || peos.length === 0 ? (
            <p className="text-xs text-slate-500 italic py-6 text-center">
              Requires at least one PO and one PEO to render correlation matrix.
            </p>
          ) : (
            <div className="overflow-x-auto rounded-2xl border border-slate-200">
              <table className="w-full text-left text-xs border-collapse">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200 text-slate-700 font-bold">
                    <th className="py-3 px-4 w-28">PO Code</th>
                    <th className="py-3 px-4 min-w-[280px]">Programme Outcome</th>
                    {peos.map((peo) => (
                      <th key={peo.id} className="py-3 px-4 text-center w-24">
                        <span title={peo.statement} className="cursor-help underline decoration-dotted font-mono">
                          {peo.code}
                        </span>
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 bg-white">
                  {pos.map((po) => (
                    <tr key={po.id} className="hover:bg-slate-50 transition-colors">
                      <td className="py-3.5 px-4 font-mono font-black text-[#423A8E]">{po.code}</td>
                      <td className="py-3.5 px-4 text-slate-700 text-xs leading-relaxed max-w-md">{po.statement}</td>
                      {peos.map((peo) => {
                        const isMapped = poPeoMaps.some((m) => m.po_id === po.id && m.peo_id === peo.id);
                        return (
                          <td key={peo.id} className="py-3.5 px-4 text-center">
                            <button
                              onClick={() => handleTogglePoPeoMap(po.id, peo.id)}
                              className={`w-9 h-8 rounded-lg font-mono font-black text-xs transition-all flex items-center justify-center mx-auto ${
                                isMapped
                                  ? "bg-[#423A8E] text-white shadow-sm shadow-purple-900/50"
                                  : "bg-slate-50 text-slate-600 border border-slate-200 hover:border-slate-300"
                              }`}
                            >
                              {isMapped ? "✓" : "—"}
                            </button>
                          </td>
                        );
                      })}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* ================= TAB 4: Curriculum Gap Analyzer ================= */}
      {activeTab === "gap" && (
        <div className="glass-panel p-6 rounded-3xl border border-slate-200 space-y-4">
          <h2 className="text-xl font-extrabold tracking-tight text-[#1e2432]">Curriculum & Industry Gap Analyzer</h2>
          <p className="text-xs text-slate-500">
            AI-driven audit identifying gaps between current POs, Course Outcomes (COs), and real-world industrial benchmarks.
          </p>

          <form onSubmit={handleAnalyzeGap} className="flex gap-4">
            <button
              type="submit"
              disabled={analyzing}
              className="px-6 py-2.5 rounded-xl text-sm font-bold bg-[#0D6EFD] hover:bg-[#0b5ed7] text-white shadow-md transition-all disabled:opacity-50"
            >
              {analyzing ? "Analyzing Curriculum..." : "Run AI Curriculum Gap Audit"}
            </button>
          </form>

          {gapAnalysis && (
            <div className="mt-6 p-5 rounded-xl bg-white border border-slate-200 text-sm text-slate-800 prose prose-slate prose-headings:text-[#1e2432] prose-strong:text-slate-900 prose-th:text-slate-900 prose-th:bg-slate-100 prose-td:text-slate-700 max-w-none">
              <ReactMarkdown remarkPlugins={[remarkGfm]}>{gapAnalysis}</ReactMarkdown>
            </div>
          )}
        </div>
      )}

      {/* Edit PEO Modal */}
      {editingPeo && (
        <div className="fixed inset-0 z-50 bg-slate-50 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white border border-slate-300 rounded-3xl max-w-lg w-full p-6 shadow-2xl space-y-4">
            <h3 className="text-base font-bold text-[#1e2432] flex items-center gap-2">
              <span>✏️</span> Edit Programme Educational Objective ({editingPeo.code})
            </h3>
            <form onSubmit={handleUpdatePeo} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">PEO Code</label>
                <input
                  type="text"
                  required
                  value={editingPeo.code}
                  onChange={(e) => setEditingPeo({ ...editingPeo, code: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl bg-slate-50 border border-slate-300 text-xs font-mono font-bold text-[#1e2432] uppercase focus:outline-none focus:border-[#423A8E]"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Statement</label>
                <textarea
                  rows={4}
                  required
                  value={editingPeo.statement}
                  onChange={(e) => setEditingPeo({ ...editingPeo, statement: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl bg-slate-50 border border-slate-300 text-xs text-slate-800 focus:outline-none focus:border-[#423A8E] leading-relaxed"
                />
              </div>

              <div className="flex justify-end gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setEditingPeo(null)}
                  className="px-4 py-2 rounded-xl text-xs font-semibold bg-slate-100 text-slate-700 hover:bg-slate-200 transition-colors"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 rounded-xl text-xs font-bold bg-[#423A8E] hover:bg-[#352e75] text-white shadow transition-all"
                >
                  Save Changes
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Mapping Cell Detail & Rationale Modal */}
      {activeCell && (
        <div className="fixed inset-0 z-50 bg-slate-50 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white border border-slate-300 rounded-3xl max-w-md w-full p-6 shadow-2xl space-y-4">
            <h3 className="text-base font-bold text-[#1e2432] flex items-center gap-2">
              <span>🎯</span> Mission ↔ PEO Correlation Weight
            </h3>
            <p className="text-xs text-slate-700">
              Mapping <strong className="text-[#423A8E]">{activeCell.peo.code}</strong> to Mission statement{" "}
              <strong className="text-[#0D6EFD]">{activeCell.mission.code}</strong>.
            </p>

            <form onSubmit={handleSaveCellModal} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Correlation Level</label>
                <select
                  value={activeCell.currentWeight}
                  onChange={(e) =>
                    setActiveCell({
                      ...activeCell,
                      currentWeight: Number(e.target.value),
                    })
                  }
                  className="w-full px-3 py-2 rounded-xl bg-slate-50 border border-slate-300 text-xs font-bold text-[#1e2432] focus:outline-none focus:border-[#423A8E]"
                >
                  <option value={0}>0 — No Correlation (—)</option>
                  <option value={1}>1 — Slight / Low Correlation</option>
                  <option value={2}>2 — Moderate / Medium Correlation</option>
                  <option value={3}>3 — Substantial / High Correlation</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  NBA Justification / Rationale (Optional)
                </label>
                <textarea
                  rows={3}
                  placeholder="Explain why this PEO maps to this Mission statement for accreditation auditors..."
                  value={activeCell.currentRationale}
                  onChange={(e) =>
                    setActiveCell({
                      ...activeCell,
                      currentRationale: e.target.value,
                    })
                  }
                  className="w-full px-3 py-2 rounded-xl bg-slate-50 border border-slate-300 text-xs text-slate-800 focus:outline-none focus:border-[#423A8E]"
                />
              </div>

              <div className="flex justify-end gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setActiveCell(null)}
                  className="px-4 py-2 rounded-xl text-xs font-semibold bg-slate-100 text-slate-700 hover:bg-slate-200 transition-colors"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={savingWeight}
                  className="px-4 py-2 rounded-xl text-xs font-bold bg-[#423A8E] hover:bg-[#352e75] text-white shadow transition-all disabled:opacity-50"
                >
                  {savingWeight ? "Saving..." : "Save Mapping"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal: Review & Apply AI-Generated PEOs / PSOs */}
      {aiModal && (
        <div className="fixed inset-0 bg-slate-900/40 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="glass-panel max-w-2xl w-full p-6 rounded-3xl border border-slate-200 shadow-2xl space-y-5 max-h-[90vh] overflow-y-auto bg-white">
            <div className="flex items-center justify-between border-b border-slate-200 pb-3 gap-3">
              <div>
                <h3 className="text-base font-extrabold text-[#1e2432] flex items-center gap-2">
                  <span>🤖</span> AI-Drafted {aiModal.kind}s for {missions?.program_name || "Program"}
                  <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-500/15 text-emerald-700 border border-emerald-500/30 uppercase">
                    {aiModal.provider}
                  </span>
                </h3>
                <p className="text-[11px] text-slate-500 mt-0.5">
                  Grounded in your Institutional &amp; Department Vision / Mission. Edit wording below before saving.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setAiModal(null)}
                className="text-slate-500 hover:text-[#1e2432] font-bold"
              >
                ✕
              </button>
            </div>

            <div className="flex flex-col sm:flex-row gap-2">
              <input
                type="text"
                placeholder={`Optional AI focus (e.g. emphasize industry internships, R&D, sustainability)...`}
                value={aiGuidance}
                onChange={(e) => setAiGuidance(e.target.value)}
                className="flex-1 px-3 py-2 rounded-xl bg-slate-50 border border-slate-300 text-xs text-slate-800"
              />
              <button
                type="button"
                disabled={aiGenerating}
                onClick={() => handleGenerateAiOutcomes(aiModal.kind, aiGuidance)}
                className="px-4 py-2 rounded-xl text-xs font-bold bg-slate-100 hover:bg-slate-200 border border-slate-300 text-slate-700 shrink-0 disabled:opacity-50"
              >
                {aiGenerating ? "Regenerating..." : "↻ Regenerate"}
              </button>
            </div>

            <div className="space-y-3">
              {aiModal.items.map((item, idx) => (
                <div key={`${item.code}-${idx}`} className="p-3.5 rounded-2xl bg-slate-50 border border-slate-200 space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="px-2 py-0.5 rounded-md font-mono font-extrabold text-xs bg-[#423A8E]/10 text-[#423A8E] border border-[#423A8E]/30">
                      {item.code}
                    </span>
                    {item.rationale && (
                      <span className="text-[10px] font-medium text-slate-500 truncate max-w-md" title={item.rationale}>
                        {item.rationale}
                      </span>
                    )}
                  </div>
                  <textarea
                    rows={2}
                    value={item.statement}
                    onChange={(e) =>
                      setAiModal((prev) =>
                        prev
                          ? {
                              ...prev,
                              items: prev.items.map((it, i) =>
                                i === idx ? { ...it, statement: e.target.value } : it
                              ),
                            }
                          : null
                      )
                    }
                    className="w-full px-3 py-2 rounded-xl bg-white border border-slate-300 text-xs text-slate-800 focus:outline-none focus:border-[#423A8E]"
                  />
                </div>
              ))}
            </div>

            <div className="flex justify-end gap-3 pt-2 border-t border-slate-200">
              <button
                type="button"
                onClick={() => setAiModal(null)}
                className="px-4 py-2 rounded-xl text-xs font-semibold bg-slate-100 text-slate-700 hover:bg-slate-200"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={aiApplying || aiModal.items.length === 0}
                onClick={handleApplyAiDrafts}
                className="px-5 py-2 rounded-xl text-xs font-bold bg-[#423A8E] hover:bg-[#352e75] text-white shadow-md disabled:opacity-50"
              >
                {aiApplying ? "Saving..." : `✓ Save ${aiModal.kind}s to Regulation`}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
