"use client";
import { use, useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { api } from "@/lib/api";
import { type CO, type Outcome, type Cell } from "@/components/CorrelationMatrix";
import { AIAssistantModal } from "@/components/AIAssistantModal";
import { MappingSuggesterModal } from "@/components/MappingSuggesterModal";
import { WorkflowStepper } from "@/components/WorkflowStepper";
import { WorkflowActionBar } from "@/components/WorkflowActionBar";
import { WorkflowAuditTrail, type AuditLog } from "@/components/WorkflowAuditTrail";

type MatrixData = { cos: CO[]; pos: Outcome[]; psos: Outcome[]; poCells: Cell[]; psoCells: Cell[] };

export default function MatrixPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const courseId = Number(id);
  
  // Data State
  const [cos, setCos] = useState<CO[]>([]);
  const [pos, setPos] = useState<Outcome[]>([]);
  const [psos, setPsos] = useState<Outcome[]>([]);
  const [poCells, setPoCells] = useState<Cell[]>([]);
  const [psoCells, setPsoCells] = useState<Cell[]>([]);
  const [regId, setRegId] = useState<number | null>(null);

  // New CO Form State
  const [newCoCode, setNewCoCode] = useState("");
  const [newCoStatement, setNewCoStatement] = useState("");
  const [newCoBloom, setNewCoBloom] = useState("k3");
  const [adding, setAdding] = useState(false);

  // AI Assistant State
  const [showAIAssistant, setShowAIAssistant] = useState(false);
  const [showMappingSuggester, setShowMappingSuggester] = useState(false);

  // Faculty Assignment & Workflow State
  const [assignedFaculty, setAssignedFaculty] = useState<{ id: number; user_id: number; email: string }[]>([]);
  const [allFaculty, setAllFaculty] = useState<{ id: number; email: string; role: string; full_name?: string | null; custom_role_name?: string | null }[]>([]);
  const [me, setMe] = useState<{ id: number; role: string } | null>(null);
  const [selectedFacultyId, setSelectedFacultyId] = useState<number | "">("");
  const [assigningFacultyLoading, setAssigningFacultyLoading] = useState(false);
  const [workflow, setWorkflow] = useState<{ current_state: string; audit_logs: AuditLog[] } | null>(null);

  const loadWorkflow = useCallback(async () => {
    try {
      const wf = await api.getWorkflow("course", courseId);
      setWorkflow(wf);
    } catch (e) {}
  }, [courseId]);

  const fetchAll = useCallback(async (): Promise<MatrixData> => {
    const course = await api.getCourse(courseId);
    setRegId(course.regulation_id);
    const [co, poMap, psoMap, po, pso] = await Promise.all([
      api.listCos(courseId),
      api.getCoPoMap(courseId),
      api.getCoPsoMap(courseId),
      api.listPos(course.regulation_id),
      api.listPsos(course.regulation_id),
    ]);
    return {
      cos: co,
      pos: po,
      psos: pso,
      poCells: poMap.map((m: { co_id: number; po_id: number; weight: number }) =>
        ({ co_id: m.co_id, col_id: m.po_id, weight: m.weight })),
      psoCells: psoMap.map((m: { co_id: number; pso_id: number; weight: number }) =>
        ({ co_id: m.co_id, col_id: m.pso_id, weight: m.weight })),
    };
  }, [courseId]);

  const apply = useCallback((d: MatrixData) => {
    setCos(d.cos);
    setPos(d.pos);
    setPsos(d.psos);
    setPoCells(d.poCells);
    setPsoCells(d.psoCells);
  }, []);

  useEffect(() => {
    let active = true;

    api.me()
      .then((user) => {
        if (!active) return;
        setMe(user);
        const role = user.role.toLowerCase();
        if (role === "iqac" || role === "hod" || role === "super_admin") {
          api.listUsers()
            .then((users: any) => {
              if (active && Array.isArray(users)) {
                setAllFaculty(
                  users.filter(
                    (u: any) =>
                      u.role?.toLowerCase() === "faculty" ||
                      u.portal_scope === "FACULTY" ||
                      u.role?.toLowerCase() === "hod" ||
                      u.role?.toLowerCase() === "module_coordinator" ||
                      (u.custom_role_name && u.portal_scope !== "STUDENT" && u.portal_scope !== "PARENT")
                  )
                );
              }
            })
            .catch(() => {});
        }
      })
      .catch(() => {});

    fetchAll().then((d) => { if (active) apply(d); }).catch(() => {});
    loadWorkflow();

    api.listFaculty(courseId)
      .then((list) => { if (active) setAssignedFaculty(list); })
      .catch(() => {});

    return () => { active = false; };
  }, [courseId, fetchAll, apply]);

  // Click-to-Cycle mapping logic
  const cycleWeight = (current: number) => {
    if (current === 0) return 1;
    if (current === 1) return 2;
    if (current === 2) return 3;
    return 0;
  };

  async function handlePoClick(coId: number, poId: number) {
    const currentWeight = poCells.find(c => c.co_id === coId && c.col_id === poId)?.weight || 0;
    const nextWeight = cycleWeight(currentWeight);
    
    // Optimistic UI update
    setPoCells(prev => {
      const filtered = prev.filter(c => !(c.co_id === coId && c.col_id === poId));
      if (nextWeight > 0) return [...filtered, { co_id: coId, col_id: poId, weight: nextWeight }];
      return filtered;
    });

    try {
      if (nextWeight === 0) await api.clearCoPoWeight(courseId, coId, poId);
      else await api.setCoPoWeight(courseId, coId, poId, nextWeight);
    } catch (err) {
      alert("Failed to update mapping");
      apply(await fetchAll()); // rollback on error
    }
  }

  async function handlePsoClick(coId: number, psoId: number) {
    const currentWeight = psoCells.find(c => c.co_id === coId && c.col_id === psoId)?.weight || 0;
    const nextWeight = cycleWeight(currentWeight);
    
    // Optimistic UI update
    setPsoCells(prev => {
      const filtered = prev.filter(c => !(c.co_id === coId && c.col_id === psoId));
      if (nextWeight > 0) return [...filtered, { co_id: coId, col_id: psoId, weight: nextWeight }];
      return filtered;
    });

    try {
      if (nextWeight === 0) await api.clearCoPsoWeight(courseId, coId, psoId);
      else await api.setCoPsoWeight(courseId, coId, psoId, nextWeight);
    } catch (err) {
      alert("Failed to update mapping");
      apply(await fetchAll()); // rollback on error
    }
  }

  async function handleAddCo(e: React.FormEvent) {
    e.preventDefault();
    if (!newCoCode || !newCoStatement) return;
    setAdding(true);
    try {
      await api.createCo(courseId, newCoCode.trim().toUpperCase(), newCoStatement.trim(), newCoBloom);
      setNewCoCode("");
      setNewCoStatement("");
      apply(await fetchAll());
    } catch (err: unknown) {
      alert(err instanceof Error ? err.message : "Failed to add Course Outcome");
    } finally {
      setAdding(false);
    }
  }

  async function handleDeleteCo(coId: number) {
    if (!confirm("Are you sure you want to delete this Course Outcome? All its PO mapping values will also be deleted.")) return;
    try {
      await api.deleteCo(courseId, coId);
      apply(await fetchAll());
    } catch (err: unknown) {
      alert(err instanceof Error ? err.message : "Failed to delete Course Outcome");
    }
  }

  async function handleApplyAIAssistant(drafts: { code: string; statement: string; bloom: string; po_mappings?: { po_code: string; weight: number }[] }[]) {
    try {
      for (const draft of drafts) {
        // Create the CO
        const createdCo = await api.createCo(courseId, draft.code.toUpperCase(), draft.statement, draft.bloom.toLowerCase());
        
        // If there are AI generated PO mappings, apply them
        if (draft.po_mappings && draft.po_mappings.length > 0) {
          for (const mapping of draft.po_mappings) {
            const matchedPo = pos.find((p) => p.code.toUpperCase() === mapping.po_code.toUpperCase());
            if (matchedPo) {
              await api.setCoPoWeight(courseId, createdCo.id, matchedPo.id, mapping.weight);
            }
          }
        }
      }
      apply(await fetchAll());
      setShowAIAssistant(false);
    } catch (err: unknown) {
      alert(err instanceof Error ? err.message : "Failed to apply Course Outcomes");
    }
  }

  async function handleLoadTemplate() {
    if (!confirm("Load standard 5 Bloom's Taxonomy Course Outcomes (K2 to K6)? Existing COs will be preserved.")) return;
    try {
      await api.loadCoTemplate(courseId);
      apply(await fetchAll());
    } catch (err: unknown) {
      alert(err instanceof Error ? err.message : "Failed to load Bloom CO template");
    }
  }

  async function handleAutoMap() {
    if (cos.length === 0) {
      alert("Please load or add Course Outcomes first before auto-aligning.");
      return;
    }
    if (pos.length === 0 && psos.length === 0) {
      alert("This regulation does not have Program Outcomes (POs) configured yet. Please configure POs in Regulation Outcomes first.");
      return;
    }
    try {
      await api.autoMapCourse(courseId);
      apply(await fetchAll());
    } catch (err: unknown) {
      alert(err instanceof Error ? err.message : "Failed to auto-align matrix");
    }
  }

  function handleOpenSuggester() {
    if (cos.length === 0) {
      alert("Please load or generate Course Outcomes (COs) first before suggesting mappings.");
      return;
    }
    if (pos.length === 0 && psos.length === 0) {
      alert("This regulation does not have Program Outcomes (POs) configured yet. Please configure POs in Regulation Outcomes first.");
      return;
    }
    setShowMappingSuggester(true);
  }

  async function handleApplyMappingSuggestions(suggestions: { co_po_mappings: any[]; co_pso_mappings: any[] }) {
    try {
      const poPromises = (suggestions.co_po_mappings || []).map((m) =>
        api.setCoPoWeight(courseId, m.co_id, m.target_id, m.weight)
      );
      const psoPromises = (suggestions.co_pso_mappings || []).map((m) =>
        api.setCoPsoWeight(courseId, m.co_id, m.target_id, m.weight)
      );
      await Promise.all([...poPromises, ...psoPromises]);
      apply(await fetchAll());
      setShowMappingSuggester(false);
    } catch (err: unknown) {
      alert(err instanceof Error ? err.message : "Failed to apply mappings");
    }
  }

  async function handleAssignFaculty(e: React.FormEvent) {
    e.preventDefault();
    if (!selectedFacultyId) return;
    setAssigningFacultyLoading(true);
    try {
      await api.assignFaculty(courseId, Number(selectedFacultyId));
      setSelectedFacultyId("");
      const list = await api.listFaculty(courseId);
      setAssignedFaculty(list);
    } catch (err: unknown) {
      alert(err instanceof Error ? err.message : "Failed to assign faculty");
    } finally {
      setAssigningFacultyLoading(false);
    }
  }

  async function handleUnassignFaculty(userId: number) {
    if (!confirm("Are you sure you want to remove this faculty member from this course?")) return;
    try {
      await api.unassignFaculty(courseId, userId);
      const list = await api.listFaculty(courseId);
      setAssignedFaculty(list);
    } catch (err: unknown) {
      alert(err instanceof Error ? err.message : "Failed to remove faculty assignment");
    }
  }

  return (
    <div className="max-w-5xl mx-auto flex flex-col min-h-screen pb-12 space-y-8 pt-4">
      
      {/* Header and Top Actions */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-6 z-20">
        <Link
          href="/courses"
          className="text-sm font-semibold text-slate-500 hover:text-[#1e2432] transition-colors flex items-center gap-2 group whitespace-nowrap"
        >
          <span className="text-lg leading-none group-hover:-translate-x-1 transition-transform">←</span> Back to Course Catalog
        </Link>
        
        <div className="flex flex-col sm:flex-row items-center gap-4 w-full lg:w-auto">
          {/* Faculty Assignment Header Control */}
          <div className="flex items-center gap-2 w-full sm:w-auto bg-slate-50 border border-slate-200 rounded-lg p-1.5 pr-3">
            <span className="text-[11px] font-semibold text-slate-500 pl-2 whitespace-nowrap uppercase tracking-widest">Faculty:</span>
            
            {assignedFaculty.length > 0 ? (
              <div className="flex -space-x-2">
                {assignedFaculty.map((fac, idx) => (
                  <div key={fac.id} title={fac.email} className={`w-6 h-6 rounded-full bg-[#423A8E]/10 text-[#423A8E] flex items-center justify-center text-[10px] font-bold border border-[#423A8E]/30 uppercase ring-2 ring-slate-950 z-${10 - idx}`}>
                    {fac.email.charAt(0)}
                  </div>
                ))}
              </div>
            ) : (
              <span className="text-xs text-slate-500 italic ml-2">None</span>
            )}
            
            {(me?.role?.toLowerCase() === "iqac" || me?.role?.toLowerCase() === "hod" || me?.role?.toLowerCase() === "super_admin") && (
              <form onSubmit={handleAssignFaculty} className="flex gap-1.5 ml-2">
                <select
                  value={selectedFacultyId}
                  onChange={(e) => setSelectedFacultyId(e.target.value === "" ? "" : Number(e.target.value))}
                  className="px-2 py-1 rounded bg-white border border-slate-200 focus:border-[#423A8E]/50 text-xs text-[#1e2432] focus:outline-none min-w-[120px]"
                >
                  <option value="">-- Add Faculty --</option>
                  {allFaculty
                    .filter((fac) => !assignedFaculty.some((assigned) => assigned.user_id === fac.id))
                    .map((fac) => {
                      const roleBadge = fac.custom_role_name ? ` (${fac.custom_role_name})` : ` [${fac.role.toUpperCase()}]`;
                      const nameLabel = fac.full_name ? `${fac.full_name} (${fac.email})` : fac.email;
                      return (
                        <option key={fac.id} value={fac.id}>
                          {nameLabel}{roleBadge}
                        </option>
                      );
                    })}
                </select>
                <button
                  type="submit"
                  disabled={assigningFacultyLoading || selectedFacultyId === ""}
                  className="px-2.5 py-1 rounded text-xs font-bold bg-slate-100 hover:bg-slate-200 text-[#1e2432] disabled:opacity-50 transition-all"
                >
                  +
                </button>
              </form>
            )}
          </div>
        </div>
      </div>

      {workflow && (
        <>
          <WorkflowStepper currentState={workflow.current_state} />
          <WorkflowActionBar
            entityType="course"
            entityId={courseId}
            currentState={workflow.current_state}
            userRole={me?.role || null}
            onTransitionSuccess={loadWorkflow}
          />
        </>
      )}

      {/* Legend & AI Banner Row */}
      <div className="flex flex-col md:flex-row gap-4 items-stretch justify-between">
        {/* Legend */}
        <div className="flex-1 bg-slate-50 border border-slate-200 rounded-xl p-4 flex flex-col justify-center">
          <div className="flex flex-wrap items-center gap-x-6 gap-y-2 text-[11px] text-slate-500">
            <div className="flex items-center gap-2">
              <span className="font-bold text-slate-700">CO:</span> Course Outcome
            </div>
            <div className="flex items-center gap-2">
              <span className="font-bold text-slate-700">PO:</span> Program Outcome
            </div>
            {psos.length > 0 && (
              <div className="flex items-center gap-2">
                <span className="font-bold text-slate-700">PSO:</span> Program Specific Outcome
              </div>
            )}
            <div className="flex items-center gap-2">
              <span className="font-bold text-slate-700">Weights:</span> 1 (Low), 2 (Medium), 3 (High)
            </div>
          </div>
        </div>

        {/* Sleek AI Banner */}
        <div className="bg-gradient-to-r from-slate-50 to-[#00CCCD]/10 border border-[#423A8E]/30 rounded-xl p-4 flex items-center justify-between gap-6 md:w-2/5">
          <div className="flex flex-col">
            <span className="text-sm font-bold text-[#423A8E]">AI Assistant</span>
            <span className="text-[11px] text-[#423A8E]/70">Generate COs or map them</span>
          </div>
          <div className="flex flex-wrap gap-2">
            <button
              onClick={handleAutoMap}
              className="px-3 py-2 rounded-lg text-xs font-semibold bg-gradient-to-r from-purple-600 to-pink-600 hover:from-purple-500 hover:to-pink-500 text-white shadow-md shadow-purple-900/30 transition-all whitespace-nowrap flex items-center gap-1"
            >
              <span>⚡</span> Auto-Align Matrix
            </button>
            <button
              onClick={handleLoadTemplate}
              className="px-3 py-2 rounded-lg text-xs font-semibold bg-gradient-to-r from-indigo-600 to-purple-600 hover:from-indigo-500 hover:to-purple-500 text-white shadow-md shadow-indigo-900/30 transition-all whitespace-nowrap flex items-center gap-1"
            >
              <span>⚡</span> Load Bloom COs
            </button>
            <button
              onClick={handleOpenSuggester}
              className="px-3 py-2 rounded-lg text-xs font-semibold bg-slate-100 hover:bg-slate-200 text-slate-700 border border-slate-300 transition-all shadow-sm whitespace-nowrap"
            >
              Suggest Mappings
            </button>
            <button
              onClick={() => setShowAIAssistant(true)}
              className="px-3 py-2 rounded-lg text-xs font-semibold bg-purple-600/80 hover:bg-[#423A8E] text-white border border-[#423A8E]/50 transition-all shadow-sm whitespace-nowrap"
            >
              Generate COs
            </button>
          </div>
        </div>
      </div>

      {/* Empty State Banner if Regulation has No POs */}
      {pos.length === 0 && psos.length === 0 && (
        <div className="glass-panel p-6 rounded-2xl border border-amber-200 bg-amber-50/60 space-y-3">
          <div className="flex items-center gap-3">
            <span className="text-2xl">⚠️</span>
            <div>
              <h3 className="text-sm font-bold text-amber-900">No Program Outcomes (POs) Defined for this Regulation</h3>
              <p className="text-xs text-amber-700">
                The articulation matrix requires Program Outcomes (POs) or PSOs to map correlations.
              </p>
            </div>
          </div>
          {regId && (
            <Link
              href={`/regulations/${regId}/outcomes`}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-bold bg-[#423A8E] hover:bg-[#352e75] text-white transition shadow-sm"
            >
              <span>🎯</span> Open Regulation Outcomes to Load/Generate POs →
            </Link>
          )}
        </div>
      )}

      {/* 2D Articulation Matrix Grid Table (NBA Criterion 3 Standard) */}
      {cos.length > 0 && (pos.length > 0 || psos.length > 0) && (
        <div className="glass-panel p-6 rounded-2xl border border-slate-200 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h3 className="text-base font-bold text-[#1e2432] flex items-center gap-2">
                <span>📊</span> Course Articulation Matrix (CO-PO & CO-PSO)
              </h3>
              <p className="text-xs text-slate-500">
                NBA Criterion 3 format showing correlation between Course Outcomes and Program Outcomes. Click any cell to cycle weights (0 → 1 → 2 → 3 → 0).
              </p>
            </div>

            <button
              onClick={handleAutoMap}
              className="px-3 py-1.5 rounded-xl text-xs font-bold bg-gradient-to-r from-purple-600 to-pink-600 hover:from-purple-500 hover:to-pink-500 text-white shadow-md shadow-purple-900/30 transition-all flex items-center gap-1.5 shrink-0"
            >
              <span>⚡</span> Auto-Align Matrix
            </button>
          </div>

          <div className="overflow-x-auto rounded-xl border border-slate-200">
            <table className="w-full text-left text-xs border-collapse">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-slate-700 font-bold">
                  <th className="py-3 px-3.5 w-24">CO Code</th>
                  <th className="py-3 px-3.5 w-24 text-center">Bloom</th>
                  {pos.map((po) => (
                    <th key={po.id} className="py-3 px-2 text-center min-w-[48px]">
                      <span title={po.statement} className="cursor-help font-mono font-bold text-[#423A8E]">
                        {po.code}
                      </span>
                    </th>
                  ))}
                  {psos.map((pso) => (
                    <th key={pso.id} className="py-3 px-2 text-center min-w-[52px]">
                      <span title={pso.statement} className="cursor-help font-mono font-bold text-[#0D6EFD]">
                        {pso.code}
                      </span>
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 bg-white">
                {cos.map((co) => (
                  <tr key={co.id} className="hover:bg-slate-50 transition-colors">
                    <td className="py-3 px-3.5 font-mono font-black text-[#423A8E]">
                      {co.code}
                    </td>
                    <td className="py-3 px-3.5 text-center font-mono font-bold text-slate-500 uppercase text-[11px]">
                      {co.bloom?.toUpperCase() || "—"}
                    </td>
                    {pos.map((po) => {
                      const weight = poCells.find((c) => c.co_id === co.id && c.col_id === po.id)?.weight || 0;
                      return (
                        <td key={po.id} className="py-2 px-1 text-center">
                          <button
                            onClick={() => handlePoClick(co.id, po.id)}
                            className={`w-8 h-8 rounded-lg font-mono font-black text-xs transition-all flex items-center justify-center mx-auto ${
                              weight === 3
                                ? "bg-purple-600/30 text-[#423A8E] border border-[#423A8E] shadow-sm"
                                : weight === 2
                                ? "bg-blue-600/30 text-[#0D6EFD] border border-blue-500"
                                : weight === 1
                                ? "bg-amber-600/30 text-amber-700 border border-amber-500"
                                : "bg-slate-50 text-slate-600 border border-slate-200 hover:border-slate-300"
                            }`}
                            title={`Click to cycle weight (Current: ${weight})`}
                          >
                            {weight > 0 ? weight : "—"}
                          </button>
                        </td>
                      );
                    })}
                    {psos.map((pso) => {
                      const weight = psoCells.find((c) => c.co_id === co.id && c.col_id === pso.id)?.weight || 0;
                      return (
                        <td key={pso.id} className="py-2 px-1 text-center">
                          <button
                            onClick={() => handlePsoClick(co.id, pso.id)}
                            className={`w-8 h-8 rounded-lg font-mono font-black text-xs transition-all flex items-center justify-center mx-auto ${
                              weight === 3
                                ? "bg-blue-600/30 text-[#0D6EFD] border border-blue-500 shadow-sm"
                                : weight === 2
                                ? "bg-indigo-600/30 text-[#423A8E] border border-[#423A8E]"
                                : weight === 1
                                ? "bg-amber-600/30 text-amber-700 border border-amber-500"
                                : "bg-slate-50 text-slate-600 border border-slate-200 hover:border-slate-300"
                            }`}
                            title={`Click to cycle weight (Current: ${weight})`}
                          >
                            {weight > 0 ? weight : "—"}
                          </button>
                        </td>
                      );
                    })}
                  </tr>
                ))}
                {/* Course Average Row */}
                <tr className="bg-slate-50 font-bold border-t-2 border-slate-300 text-slate-800">
                  <td colSpan={2} className="py-3 px-3.5 uppercase tracking-wider text-[11px] text-[#423A8E] font-extrabold">
                    Course Average
                  </td>
                  {pos.map((po) => {
                    const mappedWeights = poCells.filter((c) => c.col_id === po.id && c.weight > 0).map((c) => c.weight);
                    const avg = mappedWeights.length > 0
                      ? (mappedWeights.reduce((a, b) => a + b, 0) / mappedWeights.length).toFixed(2)
                      : "—";
                    return (
                      <td key={po.id} className="py-3 px-1 text-center font-mono text-[11px] text-[#423A8E] font-extrabold">
                        {avg}
                      </td>
                    );
                  })}
                  {psos.map((pso) => {
                    const mappedWeights = psoCells.filter((c) => c.col_id === pso.id && c.weight > 0).map((c) => c.weight);
                    const avg = mappedWeights.length > 0
                      ? (mappedWeights.reduce((a, b) => a + b, 0) / mappedWeights.length).toFixed(2)
                      : "—";
                    return (
                      <td key={pso.id} className="py-3 px-1 text-center font-mono text-[11px] text-[#0D6EFD] font-extrabold">
                        {avg}
                      </td>
                    );
                  })}
                </tr>
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Main Single Column Layout for COs */}
      <div className="flex flex-col gap-4">
        <div className="flex items-center justify-between px-1">
          <h2 className="text-lg font-bold text-slate-800 flex items-center gap-3 tracking-wide">
            Course Outcomes & Mappings
            <span className="bg-slate-100 border border-slate-300 text-slate-700 text-[11px] font-mono px-2 py-0.5 rounded-full">{cos.length}</span>
          </h2>
        </div>

        {/* CO Cards */}
        {cos.length === 0 ? (
          <div className="bg-slate-50 p-12 text-center flex flex-col items-center justify-center rounded-2xl border border-slate-200">
            <h3 className="text-slate-700 font-semibold text-sm">No Outcomes Yet</h3>
            <p className="text-slate-500 text-xs mt-1 max-w-sm">Add outcomes manually below or use the AI Assistant to generate them automatically.</p>
          </div>
        ) : (
          <div className="flex flex-col gap-3">
            {cos.map((co) => (
              <div key={co.id} className="bg-slate-50 p-5 rounded-xl border border-slate-200 hover:border-slate-300 transition-colors relative group">
                <div className="absolute top-0 right-0 p-3">
                  <button
                    onClick={() => handleDeleteCo(co.id)}
                    className="p-1.5 rounded-md text-slate-500 hover:bg-[#DC3545]/10 hover:text-[#DC3545] transition-colors opacity-0 group-hover:opacity-100"
                    title="Delete Outcome"
                  >
                    <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" /></svg>
                  </button>
                </div>

                <div className="flex items-center gap-3 mb-2.5">
                  <span className="text-[13px] font-mono font-bold text-[#423A8E] px-2 py-0.5 rounded bg-[#423A8E]/10 border border-[#423A8E]/30">
                    {co.code}
                  </span>
                  {co.bloom && (
                    <span className="text-[10px] font-semibold uppercase tracking-widest text-slate-500 px-2 py-0.5 rounded bg-slate-100 border border-slate-300">
                      Bloom: {co.bloom.toUpperCase()}
                    </span>
                  )}
                </div>
                
                <p className="text-sm text-slate-700 leading-relaxed pr-10">
                  {co.statement}
                </p>

                {/* Inline Mappings Section */}
                <div className="mt-5 pt-4 border-t border-slate-200 space-y-3">
                  {/* PO Mappings */}
                  {pos.length > 0 && (
                    <div className="flex items-start gap-4">
                      <span className="text-[10px] font-semibold text-slate-500 uppercase tracking-widest min-w-[72px] pt-1.5">PO Mappings</span>
                      <div className="flex flex-wrap gap-1.5">
                        {pos.map(po => {
                          const weight = poCells.find(c => c.co_id === co.id && c.col_id === po.id)?.weight || 0;
                          return (
                            <button
                              key={po.id}
                              onClick={() => handlePoClick(co.id, po.id)}
                              className={`
 flex items-center gap-1.5 px-2.5 py-1 rounded text-[11px] font-semibold transition-all border
 ${weight > 0 
                                  ? "bg-[#423A8E]/10 border-[#423A8E]/30 text-[#423A8E] hover:bg-[#423A8E]/10" 
                                  : "bg-slate-50 border-slate-200 text-slate-500 hover:text-slate-700 hover:border-slate-300 hover:bg-slate-100"}
                              `}
                              title={po.statement}
                            >
                              {po.code} 
                              {weight > 0 && (
                                <span className="bg-[#423A8E]/10 text-[#423A8E] border border-[#423A8E]/30 rounded w-3.5 h-3.5 flex items-center justify-center text-[9px] font-bold">
                                  {weight}
                                </span>
                              )}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  )}

                  {/* PSO Mappings */}
                  {psos.length > 0 && (
                    <div className="flex items-start gap-4">
                      <span className="text-[10px] font-semibold text-slate-500 uppercase tracking-widest min-w-[72px] pt-1.5">PSO Mappings</span>
                      <div className="flex flex-wrap gap-1.5">
                        {psos.map(pso => {
                          const weight = psoCells.find(c => c.co_id === co.id && c.col_id === pso.id)?.weight || 0;
                          return (
                            <button
                              key={pso.id}
                              onClick={() => handlePsoClick(co.id, pso.id)}
                              className={`
 flex items-center gap-1.5 px-2.5 py-1 rounded text-[11px] font-semibold transition-all border
 ${weight > 0 
                                  ? "bg-[#0D6EFD]/10 border-blue-500/30 text-[#0D6EFD] hover:bg-[#0D6EFD]/10" 
                                  : "bg-slate-50 border-slate-200 text-slate-500 hover:text-slate-700 hover:border-slate-300 hover:bg-slate-100"}
                              `}
                              title={pso.code}
                            >
                              {pso.code} 
                              {weight > 0 && (
                                <span className="bg-[#0D6EFD]/10 text-[#0D6EFD] border border-blue-500/30 rounded w-3.5 h-3.5 flex items-center justify-center text-[9px] font-bold">
                                  {weight}
                                </span>
                              )}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}

        {/* Add Manual Form inside a card */}
        <div className="bg-slate-50 p-5 rounded-xl border border-slate-200 mt-2">
          <h3 className="text-xs font-semibold text-slate-500 mb-3 uppercase tracking-widest">Add Outcome Manually</h3>
          <form onSubmit={handleAddCo} className="flex flex-col sm:flex-row gap-3">
            <input
              type="text"
              required
              placeholder="CO Code (e.g. CO1)"
              value={newCoCode}
              onChange={(e) => setNewCoCode(e.target.value)}
              className="w-full sm:w-32 px-3 py-2 rounded-lg bg-white border border-slate-200 focus:border-[#423A8E]/50 text-xs text-[#1e2432] uppercase font-semibold transition-all focus:outline-none"
            />
            <select
              value={newCoBloom}
              onChange={(e) => setNewCoBloom(e.target.value)}
              className="w-full sm:w-36 px-3 py-2 rounded-lg bg-white border border-slate-200 focus:border-[#423A8E]/50 text-xs text-slate-700 transition-all focus:outline-none"
            >
              <option value="k1">K1 - Remember</option>
              <option value="k2">K2 - Understand</option>
              <option value="k3">K3 - Apply</option>
              <option value="k4">K4 - Analyze</option>
              <option value="k5">K5 - Evaluate</option>
              <option value="k6">K6 - Create</option>
            </select>
            <input
              type="text"
              required
              placeholder="Enter outcome statement..."
              value={newCoStatement}
              onChange={(e) => setNewCoStatement(e.target.value)}
              className="flex-1 px-3 py-2 rounded-lg bg-white border border-slate-200 focus:border-[#423A8E]/50 text-xs text-[#1e2432] transition-all focus:outline-none"
            />
            <button
              type="submit"
              disabled={adding}
              className="px-5 py-2 rounded-lg text-xs font-semibold bg-slate-100 hover:bg-slate-200 text-slate-800 border border-slate-300 transition-all disabled:opacity-50 whitespace-nowrap"
            >
              {adding ? "Adding..." : "Add"}
            </button>
          </form>
        </div>

      </div>

      {workflow && <WorkflowAuditTrail logs={workflow.audit_logs} />}

      {showAIAssistant && (
        <AIAssistantModal
          courseId={courseId}
          existingCos={cos.map(c => ({ code: c.code, statement: c.statement || "" }))}
          onClose={() => setShowAIAssistant(false)}
          onApply={handleApplyAIAssistant}
        />
      )}

      {showMappingSuggester && (
        <MappingSuggesterModal
          courseId={courseId}
          onClose={() => setShowMappingSuggester(false)}
          onApply={handleApplyMappingSuggestions}
          coLabels={Object.fromEntries(cos.map(c => [c.id, c.code]))}
          poLabels={Object.fromEntries(pos.map(p => [p.id, p.code]))}
          psoLabels={Object.fromEntries(psos.map(p => [p.id, p.code]))}
        />
      )}
    </div>
  );
}
