"use client";
import { use, useCallback, useEffect, useState } from "react";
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

  const fetchAll = useCallback(async (): Promise<MatrixData> => {
    const course = await api.getCourse(courseId);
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
    fetchAll().then((d) => { if (active) apply(d); }).catch(() => {});
    return () => { active = false; };
  }, [fetchAll, apply]);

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

  return (
    <main className="mx-auto mt-12 max-w-4xl">
      <h1 className="text-xl font-semibold">CO Correlation Matrix</h1>
      <p className="mt-2 text-sm text-gray-600">
        Set the correlation weight (1–3) for each course outcome against every program outcome.
      </p>
      <div className="mt-4 overflow-x-auto">
        <CorrelationMatrix rowHead="CO \ PO" cos={cos} cols={pos} cells={poCells} onChange={onPoChange} />
      </div>
      {psos.length > 0 && (
        <section>
          <h2 className="mt-8 text-lg font-semibold">CO–PSO Matrix</h2>
          <div className="mt-4 overflow-x-auto">
            <CorrelationMatrix rowHead="CO \ PSO" cos={cos} cols={psos} cells={psoCells} onChange={onPsoChange} />
          </div>
        </section>
      )}
    </main>
  );
}
