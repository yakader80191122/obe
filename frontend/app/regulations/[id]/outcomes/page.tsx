"use client";
import { use, useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { api } from "@/lib/api";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";

type PO = { id: number; code: string; statement: string };
type Course = { id: number; code: string; title: string };

export default function OutcomesPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const regId = Number(id);
  const [pos, setPos] = useState<PO[]>([]);
  const [courses, setCourses] = useState<Course[]>([]);
  const [code, setCode] = useState("");
  const [statement, setStatement] = useState("");
  const [adding, setAdding] = useState(false);
  const [gapAnalysis, setGapAnalysis] = useState("");
  const [analyzing, setAnalyzing] = useState(false);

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
    if (!code || !statement) return;
    setAdding(true);
    try {
      await api.createPo(regId, code.trim().toUpperCase(), statement.trim());
      setCode("");
      setStatement("");
      apply(await load());
    } catch (err: unknown) {
      alert(err instanceof Error ? err.message : "Failed to add Program Outcome");
    } finally {
      setAdding(false);
    }
  }

  async function handleDeletePo(poId: number) {
    if (!confirm("Are you sure you want to delete this Program Outcome? All associated CO correlation weights will also be removed.")) return;
    try {
      await api.deletePo(regId, poId);
      apply(await load());
    } catch (err: unknown) {
      alert(err instanceof Error ? err.message : "Failed to delete Program Outcome");
    }
  }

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

  return (
    <div className="space-y-6 max-w-5xl mx-auto text-slate-100 bg-[#090d16] min-h-screen p-6 md:p-10">
      {/* Navigation Link Back */}
      <div className="flex justify-between items-center">
        <Link
          href="/courses"
          className="text-xs font-bold text-purple-400 hover:text-purple-300 flex items-center gap-1.5"
        >
          ← Back to Course Catalog
        </Link>
        <a
          href={api.reportUrl(regId)}
          className="px-4 py-2 rounded-xl text-xs font-bold bg-slate-900 border border-slate-800 hover:bg-slate-800 text-slate-200 transition-all flex items-center gap-1.5"
        >
          📥 Download Attainment Report
        </a>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Left 2 Columns: Outcomes List and Creation Form */}
        <div className="lg:col-span-2 space-y-6">
          <div className="glass-panel p-6 rounded-3xl border border-slate-800 space-y-4">
            <h1 className="text-2xl font-extrabold tracking-tight text-white">Program Outcomes (POs)</h1>
            <p className="text-xs text-slate-400">
              Define the broad skills, knowledge, and capabilities students are expected to attain by graduation.
            </p>

            {pos.length === 0 ? (
              <p className="text-xs text-slate-500 italic py-4">No Program Outcomes added yet. Create one below.</p>
            ) : (
              <div className="divide-y divide-slate-850">
                {pos.map((p) => (
                  <div key={p.id} className="py-3.5 flex items-start justify-between gap-4 group">
                    <div className="space-y-1">
                      <span className="text-xs font-mono font-extrabold text-purple-400 px-2 py-0.5 rounded bg-purple-500/10 border border-purple-500/20">
                        {p.code}
                      </span>
                      <p className="text-xs font-semibold text-slate-200 mt-1.5 leading-relaxed">
                        {p.statement}
                      </p>
                    </div>

                    <button
                      onClick={() => handleDeletePo(p.id)}
                      className="px-2.5 py-1.5 rounded-lg border border-rose-500/30 text-rose-400 hover:bg-rose-500 hover:text-white transition-all text-xs font-bold flex items-center gap-1 opacity-60 group-hover:opacity-100"
                    >
                      🗑️ Delete
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Add PO Form Card */}
          <div className="glass-panel p-6 rounded-3xl border border-slate-800 space-y-4">
            <h3 className="text-sm font-bold uppercase tracking-wider text-purple-400">Add Program Outcome (PO)</h3>
            <form onSubmit={addPo} className="space-y-4">
              <div className="grid grid-cols-4 gap-4">
                <div className="col-span-1">
                  <label className="block text-[10px] font-bold text-slate-400 uppercase mb-1">PO Code</label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. PO1"
                    value={code}
                    onChange={(e) => setCode(e.target.value)}
                    className="w-full px-4 py-2.5 rounded-xl bg-slate-950 border border-slate-800 focus:border-purple-500 text-xs text-white uppercase font-bold focus:outline-none"
                  />
                </div>
                <div className="col-span-3">
                  <label className="block text-[10px] font-bold text-slate-400 uppercase mb-1">PO Statement / Description</label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. Design software systems using advanced programming frameworks"
                    value={statement}
                    onChange={(e) => setStatement(e.target.value)}
                    className="w-full px-4 py-2.5 rounded-xl bg-slate-950 border border-slate-800 focus:border-purple-500 text-xs text-white focus:outline-none"
                  />
                </div>
              </div>

              <button
                type="submit"
                disabled={adding}
                className="px-5 py-2.5 rounded-xl text-xs font-bold bg-purple-600 hover:bg-purple-500 text-white shadow-md transition-all disabled:opacity-50"
              >
                {adding ? "Adding..." : "+ Add Program Outcome"}
              </button>
            </form>
          </div>
        </div>

        {/* Right Column: Associated Courses */}
        <div className="lg:col-span-1">
          <div className="glass-panel p-6 rounded-3xl border border-slate-800 space-y-4">
            <h2 className="text-sm font-bold text-white uppercase tracking-wider">📚 Syllabus Courses</h2>
            <p className="text-[10px] text-slate-400">
              Select a course below to configure its Course Outcomes (COs) and articulation matrix.
            </p>

            <div className="divide-y divide-slate-850">
              {courses.map((c) => (
                <div key={c.id} className="py-3 flex flex-col gap-1 hover:bg-slate-800/10 rounded-lg p-2 transition-colors">
                  <span className="text-[10px] font-mono font-bold text-purple-400">{c.code}</span>
                  <Link
                    href={`/courses/${c.id}/matrix`}
                    className="text-xs font-bold text-slate-200 hover:text-purple-300 transition-colors"
                  >
                    {c.title} ➔
                  </Link>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* Curriculum & Industry Gap Analyzer */}
      <div className="glass-panel p-6 rounded-3xl border border-slate-800 space-y-4">
        <h2 className="text-xl font-extrabold tracking-tight text-white">Curriculum & Industry Gap Analyzer</h2>
        <p className="text-xs text-slate-400">
          Analyze the gap between the current Program Outcomes, Course Outcomes, and the industry needs.
        </p>

        <form onSubmit={handleAnalyzeGap} className="flex gap-4">
          <button
            type="submit"
            disabled={analyzing}
            className="px-6 py-2.5 rounded-xl text-sm font-bold bg-blue-600 hover:bg-blue-500 text-white shadow-md transition-all disabled:opacity-50"
          >
            {analyzing ? "Analyzing..." : "Analyze Curriculum Gap"}
          </button>
        </form>

        {gapAnalysis && (
          <div className="mt-6 p-4 rounded-xl bg-slate-900 border border-slate-800 text-sm text-slate-300 prose prose-invert max-w-none">
            <ReactMarkdown remarkPlugins={[remarkGfm]}>{gapAnalysis}</ReactMarkdown>
          </div>
        )}
      </div>
    </div>
  );
}
