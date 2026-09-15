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
  const [allFaculty, setAllFaculty] = useState<{ id: number; email: string; role: string }[]>([]);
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
        if (role === "iqac" || role === "hod") {
          api.listUsers()
            .then((users) => {
              if (active) {
                setAllFaculty(users.filter((u: { role: string }) => u.role.toLowerCase() === "faculty"));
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
          className="text-sm font-semibold text-slate-400 hover:text-white transition-colors flex items-center gap-2 group whitespace-nowrap"
        >
          <span className="text-lg leading-none group-hover:-translate-x-1 transition-transform">←</span> Back to Course Catalog
        </Link>
        
        <div className="flex flex-col sm:flex-row items-center gap-4 w-full lg:w-auto">
          {/* Faculty Assignment Header Control */}
          <div className="flex items-center gap-2 w-full sm:w-auto bg-slate-900 border border-slate-800 rounded-lg p-1.5 pr-3">
            <span className="text-[11px] font-semibold text-slate-400 pl-2 whitespace-nowrap uppercase tracking-widest">Faculty:</span>
            
            {assignedFaculty.length > 0 ? (
              <div className="flex -space-x-2">
                {assignedFaculty.map((fac, idx) => (
                  <div key={fac.id} title={fac.email} className={`w-6 h-6 rounded-full bg-indigo-900/50 text-indigo-300 flex items-center justify-center text-[10px] font-bold border border-indigo-700/50 uppercase ring-2 ring-slate-950 z-${10 - idx}`}>
                    {fac.email.charAt(0)}
                  </div>
                ))}
              </div>
            ) : (
              <span className="text-xs text-slate-500 italic ml-2">None</span>
            )}
            
            {(me?.role?.toLowerCase() === "iqac" || me?.role?.toLowerCase() === "hod") && (
              <form onSubmit={handleAssignFaculty} className="flex gap-1.5 ml-2">
                <select
                  value={selectedFacultyId}
                  onChange={(e) => setSelectedFacultyId(e.target.value === "" ? "" : Number(e.target.value))}
                  className="px-2 py-1 rounded bg-slate-950 border border-slate-800 focus:border-purple-500/50 text-xs text-white focus:outline-none min-w-[120px]"
                >
                  <option value="">-- Add Faculty --</option>
                  {allFaculty
                    .filter((fac) => !assignedFaculty.some((assigned) => assigned.user_id === fac.id))
                    .map((fac) => (
                      <option key={fac.id} value={fac.id}>
                        {fac.email}
                      </option>
                    ))}
                </select>
                <button
                  type="submit"
                  disabled={assigningFacultyLoading || selectedFacultyId === ""}
                  className="px-2.5 py-1 rounded text-xs font-bold bg-slate-800 hover:bg-slate-700 text-white disabled:opacity-50 transition-all"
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
        <div className="flex-1 bg-slate-900/30 border border-slate-800/60 rounded-xl p-4 flex flex-col justify-center">
          <div className="flex flex-wrap items-center gap-x-6 gap-y-2 text-[11px] text-slate-400">
            <div className="flex items-center gap-2">
              <span className="font-bold text-slate-300">CO:</span> Course Outcome
            </div>
            <div className="flex items-center gap-2">
              <span className="font-bold text-slate-300">PO:</span> Program Outcome
            </div>
            {psos.length > 0 && (
              <div className="flex items-center gap-2">
                <span className="font-bold text-slate-300">PSO:</span> Program Specific Outcome
              </div>
            )}
            <div className="flex items-center gap-2">
              <span className="font-bold text-slate-300">Weights:</span> 1 (Low), 2 (Medium), 3 (High)
            </div>
          </div>
        </div>

        {/* Sleek AI Banner */}
        <div className="bg-gradient-to-r from-purple-900/20 to-slate-900/20 border border-purple-500/20 rounded-xl p-4 flex items-center justify-between gap-6 md:w-2/5">
          <div className="flex flex-col">
            <span className="text-sm font-bold text-purple-100">AI Assistant</span>
            <span className="text-[11px] text-purple-300/70">Generate COs or map them</span>
          </div>
          <div className="flex gap-2">
            <button
              onClick={() => setShowMappingSuggester(true)}
              className="px-4 py-2 rounded-lg text-xs font-semibold bg-slate-800 hover:bg-slate-700 text-slate-300 border border-slate-700 transition-all shadow-sm whitespace-nowrap"
            >
              Suggest Mappings
            </button>
            <button
              onClick={() => setShowAIAssistant(true)}
              className="px-4 py-2 rounded-lg text-xs font-semibold bg-purple-600/80 hover:bg-purple-600 text-white border border-purple-500/50 transition-all shadow-sm whitespace-nowrap"
            >
              Generate COs
            </button>
          </div>
        </div>
      </div>

      {/* Main Single Column Layout for COs */}
      <div className="flex flex-col gap-4">
        <div className="flex items-center justify-between px-1">
          <h2 className="text-lg font-bold text-slate-200 flex items-center gap-3 tracking-wide">
            Course Outcomes & Mappings
            <span className="bg-slate-800 border border-slate-700 text-slate-300 text-[11px] font-mono px-2 py-0.5 rounded-full">{cos.length}</span>
          </h2>
        </div>

        {/* CO Cards */}
        {cos.length === 0 ? (
          <div className="bg-slate-900/20 p-12 text-center flex flex-col items-center justify-center rounded-2xl border border-slate-800/50">
            <h3 className="text-slate-300 font-semibold text-sm">No Outcomes Yet</h3>
            <p className="text-slate-500 text-xs mt-1 max-w-sm">Add outcomes manually below or use the AI Assistant to generate them automatically.</p>
          </div>
        ) : (
          <div className="flex flex-col gap-3">
            {cos.map((co) => (
              <div key={co.id} className="bg-slate-900/40 p-5 rounded-xl border border-slate-800/80 hover:border-slate-700/80 transition-colors relative group">
                <div className="absolute top-0 right-0 p-3">
                  <button
                    onClick={() => handleDeleteCo(co.id)}
                    className="p-1.5 rounded-md text-slate-500 hover:bg-rose-500/10 hover:text-rose-400 transition-colors opacity-0 group-hover:opacity-100"
                    title="Delete Outcome"
                  >
                    <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" /></svg>
                  </button>
                </div>

                <div className="flex items-center gap-3 mb-2.5">
                  <span className="text-[13px] font-mono font-bold text-purple-300 px-2 py-0.5 rounded bg-purple-500/10 border border-purple-500/20">
                    {co.code}
                  </span>
                  {co.bloom && (
                    <span className="text-[10px] font-semibold uppercase tracking-widest text-slate-400 px-2 py-0.5 rounded bg-slate-800/50 border border-slate-700/50">
                      Bloom: {co.bloom.toUpperCase()}
                    </span>
                  )}
                </div>
                
                <p className="text-sm text-slate-300 leading-relaxed pr-10">
                  {co.statement}
                </p>

                {/* Inline Mappings Section */}
                <div className="mt-5 pt-4 border-t border-slate-800/50 space-y-3">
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
                                  ? "bg-purple-500/10 border-purple-500/30 text-purple-300 hover:bg-purple-500/20" 
                                  : "bg-slate-900/30 border-slate-800 text-slate-500 hover:text-slate-300 hover:border-slate-700 hover:bg-slate-800"}
                              `}
                              title={po.statement}
                            >
                              {po.code} 
                              {weight > 0 && (
                                <span className="bg-purple-500/20 text-purple-200 border border-purple-500/30 rounded w-3.5 h-3.5 flex items-center justify-center text-[9px] font-bold">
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
                                  ? "bg-blue-500/10 border-blue-500/30 text-blue-300 hover:bg-blue-500/20" 
                                  : "bg-slate-900/30 border-slate-800 text-slate-500 hover:text-slate-300 hover:border-slate-700 hover:bg-slate-800"}
                              `}
                              title={pso.code}
                            >
                              {pso.code} 
                              {weight > 0 && (
                                <span className="bg-blue-500/20 text-blue-200 border border-blue-500/30 rounded w-3.5 h-3.5 flex items-center justify-center text-[9px] font-bold">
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
        <div className="bg-slate-900/30 p-5 rounded-xl border border-slate-800/60 mt-2">
          <h3 className="text-xs font-semibold text-slate-400 mb-3 uppercase tracking-widest">Add Outcome Manually</h3>
          <form onSubmit={handleAddCo} className="flex flex-col sm:flex-row gap-3">
            <input
              type="text"
              required
              placeholder="CO Code (e.g. CO1)"
              value={newCoCode}
              onChange={(e) => setNewCoCode(e.target.value)}
              className="w-full sm:w-32 px-3 py-2 rounded-lg bg-slate-950 border border-slate-800 focus:border-purple-500/50 text-xs text-white uppercase font-semibold transition-all focus:outline-none"
            />
            <select
              value={newCoBloom}
              onChange={(e) => setNewCoBloom(e.target.value)}
              className="w-full sm:w-36 px-3 py-2 rounded-lg bg-slate-950 border border-slate-800 focus:border-purple-500/50 text-xs text-slate-300 transition-all focus:outline-none"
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
              className="flex-1 px-3 py-2 rounded-lg bg-slate-950 border border-slate-800 focus:border-purple-500/50 text-xs text-white transition-all focus:outline-none"
            />
            <button
              type="submit"
              disabled={adding}
              className="px-5 py-2 rounded-lg text-xs font-semibold bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 transition-all disabled:opacity-50 whitespace-nowrap"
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
