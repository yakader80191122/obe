"use client";
import { use, useCallback, useEffect, useState } from "react";
import { api } from "@/lib/api";

type PO = { id: number; code: string; statement: string };
type Course = { id: number; code: string; title: string };

export default function OutcomesPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const regId = Number(id);
  const [pos, setPos] = useState<PO[]>([]);
  const [courses, setCourses] = useState<Course[]>([]);
  const [code, setCode] = useState("");
  const [statement, setStatement] = useState("");

  const load = useCallback(async () => {
    const [p, c] = await Promise.all([api.listPos(regId), api.listCourses(regId)]);
    return { pos: p, courses: c };
  }, [regId]);

  const apply = useCallback((d: { pos: PO[]; courses: Course[] }) => {
    setPos(d.pos);
    setCourses(d.courses);
  }, []);

  useEffect(() => {
    let active = true;
    load().then((d) => { if (active) apply(d); }).catch(() => {});
    return () => { active = false; };
  }, [load, apply]);

  async function addPo(e: React.FormEvent) {
    e.preventDefault();
    await api.createPo(regId, code, statement);
    setCode(""); setStatement("");
    apply(await load());
  }

  return (
    <main className="mx-auto mt-12 max-w-2xl">
      <h1 className="text-xl font-semibold">Program Outcomes</h1>
      <a className="text-sm underline" href={api.reportUrl(regId)}>
        Download attainment report
      </a>
      <ul className="mt-4 divide-y">
        {pos.map((p) => (
          <li key={p.id} className="py-2"><b>{p.code}</b> — {p.statement}</li>
        ))}
      </ul>
      <form onSubmit={addPo} className="mt-4 flex gap-2">
        <input className="border p-1" aria-label="po code" placeholder="PO1"
               value={code} onChange={(e) => setCode(e.target.value)} />
        <input className="border p-1 flex-1" aria-label="po statement"
               placeholder="statement" value={statement}
               onChange={(e) => setStatement(e.target.value)} />
        <button type="submit" className="bg-black px-3 text-white">Add PO</button>
      </form>
      <h2 className="mt-8 text-lg font-semibold">Courses</h2>
      <ul className="mt-2 divide-y">
        {courses.map((c) => (
          <li key={c.id} className="py-2">
            <a className="underline" href={`/courses/${c.id}/matrix`}>{c.code}</a> — {c.title}
          </li>
        ))}
      </ul>
    </main>
  );
}
