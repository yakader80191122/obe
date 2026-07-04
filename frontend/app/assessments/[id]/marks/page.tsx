"use client";
import { use, useCallback, useEffect, useState } from "react";
import { api } from "@/lib/api";
import { MarksGrid, type Question, type Student, type Mark } from "@/components/MarksGrid";

type Grid = { questions: Question[]; students: Student[]; marks: Mark[] };

const EMPTY_GRID: Grid = { questions: [], students: [], marks: [] };

export default function MarksPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const assessmentId = Number(id);
  const [grid, setGrid] = useState<Grid>(EMPTY_GRID);
  const [status, setStatus] = useState("");

  const fetchAll = useCallback((): Promise<Grid> => api.getMarksGrid(assessmentId), [assessmentId]);

  const apply = useCallback((g: Grid) => {
    setGrid(g);
  }, []);

  useEffect(() => {
    let active = true;
    fetchAll().then((g) => { if (active) apply(g); }).catch(() => {});
    return () => { active = false; };
  }, [fetchAll, apply]);

  async function onChange(questionId: number, studentId: number, marks: number) {
    await api.saveMarks(assessmentId, [{ question_id: questionId, student_id: studentId, marks }]);
    apply(await fetchAll());
  }

  async function onUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    const res = await api.importMarks(assessmentId, file);
    setStatus(`Imported ${res.upserted}; ${res.errors.length} error(s)`);
    apply(await fetchAll());
  }

  return (
    <main className="mx-auto mt-12 max-w-4xl">
      <h1 className="text-xl font-semibold">Marks Entry</h1>
      <div className="mt-2 flex items-center gap-4 text-sm">
        <a className="underline" href={api.marksTemplateUrl(assessmentId)} download>
          Download Excel template
        </a>
        <label className="cursor-pointer underline">
          Upload filled template
          <input type="file" accept=".xlsx" className="hidden" onChange={onUpload} />
        </label>
        {status && <span className="text-gray-600">{status}</span>}
      </div>
      <div className="mt-4 overflow-x-auto">
        <MarksGrid {...grid} onChange={onChange} />
      </div>
    </main>
  );
}
