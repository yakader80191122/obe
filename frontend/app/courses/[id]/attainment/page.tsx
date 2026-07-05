"use client";
import { use, useCallback, useEffect, useState } from "react";
import { AttainmentTable, type COAttainment } from "@/components/AttainmentTable";
import { api } from "@/lib/api";

export default function CourseAttainmentPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const courseId = Number(id);
  const [rows, setRows] = useState<COAttainment[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  const fetchAll = useCallback((): Promise<COAttainment[]> => api.getCourseAttainment(courseId), [courseId]);

  useEffect(() => {
    let active = true;
    fetchAll()
      .then((r) => { if (active) setRows(r); })
      .catch((e) => { if (active) setError(String(e)); });
    return () => { active = false; };
  }, [fetchAll]);

  if (error) return <main className="p-8 text-red-600">Failed to load: {error}</main>;
  if (!rows) return <main className="p-8">Loading…</main>;
  return (
    <main className="p-8 max-w-3xl">
      <h1 className="text-xl font-semibold mb-4">CO Attainment</h1>
      {rows.length === 0 ? (
        <p className="text-muted-foreground">No questions/marks yet for this course.</p>
      ) : (
        <AttainmentTable rows={rows} />
      )}
    </main>
  );
}
