"use client";
import { use, useCallback, useEffect, useState } from "react";
import { api } from "@/lib/api";

type Row = { id: number; code: string; level: number | null };
type PoAttainment = { pos: Row[]; psos: Row[] };

function Section({ title, rows }: { title: string; rows: Row[] }) {
  return (
    <section className="mb-8">
      <h2 className="text-lg font-medium mb-2">{title}</h2>
      <table className="w-full text-sm border-collapse">
        <tbody>
          {rows.map((r) => (
            <tr key={r.id} className="border-b">
              <td className="py-2 pr-4 font-medium">{r.code}</td>
              <td className="py-2 pr-4">{r.level === null ? "—" : r.level.toFixed(2)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </section>
  );
}

export default function PoAttainmentPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const regId = Number(id);
  const [data, setData] = useState<PoAttainment | null>(null);
  const [error, setError] = useState<string | null>(null);

  const fetchAll = useCallback((): Promise<PoAttainment> => api.getPoAttainment(regId), [regId]);

  useEffect(() => {
    let active = true;
    fetchAll()
      .then((d) => { if (active) setData(d); })
      .catch((e) => { if (active) setError(String(e)); });
    return () => { active = false; };
  }, [fetchAll]);

  if (error) return <main className="p-8 text-red-600">Failed to load: {error}</main>;
  if (!data) return <main className="p-8">Loading…</main>;
  return (
    <main className="p-8 max-w-2xl">
      <h1 className="text-xl font-semibold mb-4">PO / PSO Attainment</h1>
      <Section title="Program Outcomes" rows={data.pos} />
      <Section title="Program-Specific Outcomes" rows={data.psos} />
    </main>
  );
}
