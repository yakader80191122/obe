"use client";
import { use, useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { api } from "@/lib/api";
import { CorrelationMatrix, type CO, type Outcome, type Cell } from "@/components/CorrelationMatrix";

type MatrixData = { cos: CO[]; pos: Outcome[]; psos: Outcome[]; poCells: Cell[]; psoCells: Cell[] };

export default function MatrixPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const courseId = Number(id);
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

  // Faculty Assignment State
  const [assignedFaculty, setAssignedFaculty] = useState<{ id: number; user_id: number; email: string }[]>([]);
  const [allFaculty, setAllFaculty] = useState<{ id: number; email: string; role: string }[]>([]);
  const [me, setMe] = useState<{ id: number; role: string } | null>(null);
  const [selectedFacultyId, setSelectedFacultyId] = useState<number | "">("");
  const [assigningFacultyLoading, setAssigningFacultyLoading] = useState(false);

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

    api.listFaculty(courseId)
      .then((list) => { if (active) setAssignedFaculty(list); })
      .catch(() => {});

    return () => { active = false; };
  }, [courseId, fetchAll, apply]);

  async function onPoChange(coId: number, poId: number, weight: number) {
    if (weight === 0) await api.clearCoPoWeight(courseId, coId, poId);
    else await api.setCoPoWeight(courseId, coId, poId, weight);
    apply(await fetchAll());
  }

  async function onPsoChange(coId: number, psoId: number, weight: number) {
    if (weight === 0) await api.clearCoPsoWeight(courseId, coId, psoId);
    else await api.setCoPsoWeight(courseId, coId, psoId, weight);
    apply(await fetchAll());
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
    <div className="space-y-6 max-w-5xl mx-auto">
      {/* Navigation Link Back */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <Link
          href="/courses"
          className="text-xs font-bold text-purple-400 hover:text-purple-300 flex items-center gap-1.5"
        >
          ← Back to Course Catalog
        </Link>
        {regId && (
          <Link
            href={`/regulations/${regId}/outcomes`}
            className="px-4 py-2 rounded-xl text-xs font-bold bg-slate-900 border border-slate-800 hover:bg-slate-800 text-slate-200 transition-all flex items-center gap-1.5"
          >
            ⚙️ Configure Program Outcomes (POs) ➔
          </Link>
        )}
      </div>

      <div className="glass-panel p-6 rounded-3xl border border-slate-800 space-y-4">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <h1 className="text-2xl font-extrabold tracking-tight text-white">CO Correlation Matrix</h1>
            <p className="text-xs text-slate-400 mt-1">
              Set the correlation weight (1–3) for each course outcome against every program outcome.
            </p>
          </div>
          <div className="text-[11px] leading-relaxed max-w-md p-3.5 rounded-2xl bg-purple-500/10 border border-purple-500/20 text-purple-300">
            <span className="font-bold block mb-1">💡 What are Matrix mapping levels?</span>
            Set the correlation between a Course Outcome (CO) and Program Outcome (PO): 
            <strong className="text-white ml-1">3</strong> (High relation / central topic), 
            <strong className="text-white ml-1">2</strong> (Medium / active practice), or 
            <strong className="text-white ml-1">1</strong> (Low / conceptual intro). 
            Leave blank if they are unrelated.
          </div>
        </div>

        <div className="mt-4 overflow-x-auto rounded-2xl border border-slate-805">
          <CorrelationMatrix rowHead="CO \ PO" cos={cos} cols={pos} cells={poCells} onChange={onPoChange} />
        </div>
      </div>

      {psos.length > 0 && (
        <div className="glass-panel p-6 rounded-3xl border border-slate-800 space-y-4">
          <h2 className="text-lg font-bold text-white">CO–PSO Matrix</h2>
          <div className="mt-4 overflow-x-auto rounded-2xl border border-slate-805">
            <CorrelationMatrix rowHead="CO \ PSO" cos={cos} cols={psos} cells={psoCells} onChange={onPsoChange} />
          </div>
        </div>
      )}

      {/* Course Outcomes List (Descriptions & Delete) */}
      <div className="glass-panel p-6 rounded-3xl border border-slate-800 space-y-4">
        <h2 className="text-lg font-bold text-white uppercase tracking-wider flex items-center gap-2">
          <span>📋</span> Registered Course Outcomes ({cos.length})
        </h2>

        {cos.length === 0 ? (
          <p className="text-xs text-slate-500 italic">No outcomes added for this course yet. Use the form below to add one.</p>
        ) : (
          <div className="divide-y divide-slate-850">
            {cos.map((co) => (
              <div key={co.id} className="py-3.5 flex items-start justify-between gap-4 group">
                <div className="space-y-1">
                  <div className="flex items-center gap-2.5">
                    <span className="text-xs font-mono font-extrabold text-purple-400 px-2 py-0.5 rounded bg-purple-500/10 border border-purple-500/20">
                      {co.code}
                    </span>
                    {co.bloom && (
                      <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 px-2 py-0.5 rounded bg-slate-800 border border-slate-700/50">
                        Bloom: {co.bloom.toUpperCase()}
                      </span>
                    )}
                  </div>
                  <p className="text-xs font-semibold text-slate-200 mt-1.5 leading-relaxed">
                    {co.statement}
                  </p>
                </div>

                <button
                  onClick={() => handleDeleteCo(co.id)}
                  className="px-2.5 py-1.5 rounded-lg border border-rose-500/30 text-rose-400 hover:bg-rose-500 hover:text-white transition-all text-xs font-bold flex items-center gap-1 opacity-60 group-hover:opacity-100"
                >
                  🗑️ Delete
                </button>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Course Faculty Assignment Card */}
      <div className="glass-panel p-6 rounded-3xl border border-slate-800 space-y-4">
        <h2 className="text-lg font-bold text-white uppercase tracking-wider flex items-center gap-2">
          <span>👩‍🏫</span> Course Faculty Assignment ({assignedFaculty.length})
        </h2>
        <p className="text-xs text-slate-400">
          Faculty members assigned to this course can enter marks and configure assessments.
        </p>

        {assignedFaculty.length === 0 ? (
          <p className="text-xs text-slate-500 italic">No faculty assigned to this course yet.</p>
        ) : (
          <div className="divide-y divide-slate-850">
            {assignedFaculty.map((fac) => (
              <div key={fac.id} className="py-3 flex items-center justify-between gap-4 group">
                <div className="flex items-center gap-2">
                  <span className="text-xs font-mono font-bold text-purple-400 bg-purple-500/10 px-2.5 py-1 rounded-lg border border-purple-500/20">
                    ID: {fac.user_id}
                  </span>
                  <span className="text-xs font-semibold text-slate-200">{fac.email}</span>
                </div>
                {(me?.role?.toLowerCase() === "iqac" || me?.role?.toLowerCase() === "hod") && (
                  <button
                    onClick={() => handleUnassignFaculty(fac.user_id)}
                    className="px-2.5 py-1.5 rounded-lg border border-rose-500/30 text-rose-400 hover:bg-rose-500 hover:text-white transition-all text-xs font-bold flex items-center gap-1 opacity-60 group-hover:opacity-100"
                  >
                    🗑️ Remove
                  </button>
                )}
              </div>
            ))}
          </div>
        )}

        {/* Assign Faculty Form for IQAC and HOD */}
        {(me?.role?.toLowerCase() === "iqac" || me?.role?.toLowerCase() === "hod") && (
          <div className="pt-4 border-t border-slate-800/80 space-y-3 max-w-md">
            <h3 className="text-xs font-bold uppercase tracking-wider text-purple-400">Assign Faculty Member</h3>
            <form onSubmit={handleAssignFaculty} className="flex gap-3">
              <select
                value={selectedFacultyId}
                onChange={(e) => setSelectedFacultyId(e.target.value === "" ? "" : Number(e.target.value))}
                className="flex-1 px-4 py-2 rounded-xl bg-slate-950 border border-slate-800 focus:border-purple-500 text-xs text-white focus:outline-none"
              >
                <option value="">-- Select Faculty --</option>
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
                className="px-5 py-2 rounded-xl text-xs font-bold bg-purple-600 hover:bg-purple-500 text-white shadow-md disabled:opacity-50 transition-all"
              >
                {assigningFacultyLoading ? "Assigning..." : "Assign"}
              </button>
            </form>
          </div>
        )}
      </div>

      {/* Add Course Outcome Form */}
      <div className="glass-panel p-6 rounded-3xl border border-slate-800 space-y-4 max-w-xl">
        <h3 className="text-sm font-bold uppercase tracking-wider text-purple-400">Add Course Outcome (CO)</h3>
        <p className="text-xs text-slate-400">
          Add specific learning outcomes for this course. Once added, they will appear dynamically in the matrix above.
        </p>

        <form onSubmit={handleAddCo} className="space-y-4">
          <div className="grid grid-cols-4 gap-4">
            <div className="col-span-1">
              <label className="block text-[10px] font-bold text-slate-400 uppercase mb-1">CO Code</label>
              <input
                type="text"
                required
                placeholder="e.g. CO1"
                value={newCoCode}
                onChange={(e) => setNewCoCode(e.target.value)}
                className="w-full px-4 py-2.5 rounded-xl bg-slate-950 border border-slate-800 focus:border-purple-500 text-xs text-white uppercase font-bold focus:outline-none"
              />
            </div>
            
            <div className="col-span-1">
              <label className="block text-[10px] font-bold text-slate-400 uppercase mb-1">Bloom Level</label>
              <select
                value={newCoBloom}
                onChange={(e) => setNewCoBloom(e.target.value)}
                className="w-full px-4 py-2.5 rounded-xl bg-slate-950 border border-slate-800 focus:border-purple-500 text-xs text-white focus:outline-none"
              >
                <option value="k1">K1 - Remember</option>
                <option value="k2">K2 - Understand</option>
                <option value="k3">K3 - Apply</option>
                <option value="k4">K4 - Analyze</option>
                <option value="k5">K5 - Evaluate</option>
                <option value="k6">K6 - Create</option>
              </select>
            </div>

            <div className="col-span-2">
              <label className="block text-[10px] font-bold text-slate-400 uppercase mb-1">CO Statement / Description</label>
              <input
                type="text"
                required
                placeholder="e.g. Apply control flow construct to write Python code"
                value={newCoStatement}
                onChange={(e) => setNewCoStatement(e.target.value)}
                className="w-full px-4 py-2.5 rounded-xl bg-slate-950 border border-slate-800 focus:border-purple-500 text-xs text-white focus:outline-none"
              />
            </div>
          </div>

          <button
            type="submit"
            disabled={adding}
            className="px-5 py-2.5 rounded-xl text-xs font-bold bg-purple-600 hover:bg-purple-500 text-white shadow-md transition-all disabled:opacity-50"
          >
            {adding ? "Adding..." : "+ Add Course Outcome"}
          </button>
        </form>
      </div>
    </div>
  );
}
