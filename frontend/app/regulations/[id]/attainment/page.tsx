"use client";
import { use, useCallback, useEffect, useState } from "react";
import { PoAttainmentView, type PoAttainment } from "@/components/PoAttainmentView";
import { api } from "@/lib/api";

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
      <PoAttainmentView data={data} />
    </main>
  );
}
