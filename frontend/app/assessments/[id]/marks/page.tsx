"use client";
import { use, useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { api } from "@/lib/api";
import { MarksGrid, type Question, type Student, type Mark } from "@/components/MarksGrid";

type Grid = { questions: Question[]; students: Student[]; marks: Mark[] };
type CO = { id: number; code: string; statement?: string; bloom?: string };

const EMPTY_GRID: Grid = { questions: [], students: [], marks: [] };

export default function MarksPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const assessmentId = Number(id);
  const [grid, setGrid] = useState<Grid>(EMPTY_GRID);
  const [cos, setCos] = useState<CO[]>([]);
  const [courseId, setCourseId] = useState<number | null>(null);
  const [assessmentName, setAssessmentName] = useState("");
  const [status, setStatus] = useState("");

  // New Question Form State
  const [newQNumber, setNewQNumber] = useState("");
  const [newQMaxMarks, setNewQMaxMarks] = useState<number | "">("");
  const [newQCoId, setNewQCoId] = useState<number | "">("");
  const [newQBloom, setNewQBloom] = useState("k3");
  const [addingQ, setAddingQ] = useState(false);

  const fetchAll = useCallback((): Promise<Grid> => api.getMarksGrid(assessmentId), [assessmentId]);

  const loadMetaData = useCallback(async () => {
    try {
      const asm = await api.getAssessment(assessmentId);
      setAssessmentName(asm.name);
      setCourseId(asm.course_id);
      const c = await api.listCos(asm.course_id);
      setCos(c);
      if (c.length > 0) setNewQCoId(c[0].id);
    } catch (e) {}
  }, [assessmentId]);

  const apply = useCallback((g: Grid) => {
    setGrid(g);
  }, []);

  useEffect(() => {
    let active = true;
    loadMetaData();
    fetchAll().then((g) => { if (active) apply(g); }).catch(() => {});
    return () => { active = false; };
  }, [fetchAll, apply, loadMetaData]);

  // Sync Bloom level with selected CO
  useEffect(() => {
    if (newQCoId && cos.length > 0) {
      const selectedCo = cos.find((c) => c.id === Number(newQCoId));
      if (selectedCo && selectedCo.bloom) {
        setNewQBloom(selectedCo.bloom);
      }
    }
  }, [newQCoId, cos]);

  async function onChange(questionId: number, studentId: number, marks: number) {
    await api.saveMarks(assessmentId, [{ question_id: questionId, student_id: studentId, marks }]);
    apply(await fetchAll());
  }

  async function onUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const res = await api.importMarks(assessmentId, file);
      setStatus(`✓ Imported ${res.upserted} records successfully!`);
      apply(await fetchAll());
    } catch (err: any) {
      setStatus(`❌ Error: ${err.message || String(err)}`);
    }
  }

  async function handleAddQuestion(e: React.FormEvent) {
    e.preventDefault();
    if (!newQNumber || !newQMaxMarks || !newQCoId) return;
    setAddingQ(true);
    try {
      await api.createQuestion(assessmentId, {
        number: newQNumber.trim().toUpperCase(),
        max_marks: Number(newQMaxMarks),
        co_id: Number(newQCoId),
        bloom: newQBloom,
      });
      setNewQNumber("");
      setNewQMaxMarks("");
      apply(await fetchAll());
    } catch (err: unknown) {
      alert(err instanceof Error ? err.message : "Failed to add Question");
    } finally {
      setAddingQ(false);
    }
  }

  async function handleDeleteQuestion(qId: number) {
    if (!confirm("Are you sure you want to delete this question? All entered student marks for this question will be permanently deleted.")) return;
    try {
      await api.deleteQuestion(assessmentId, qId);
      apply(await fetchAll());
    } catch (err: unknown) {
      alert(err instanceof Error ? err.message : "Failed to delete Question");
    }
  }

  return (
    <div className="space-y-6 max-w-6xl mx-auto text-slate-100 bg-[#090d16] min-h-screen">
      {/* Top Navigation */}
      <div className="flex justify-between items-center">
        <Link
          href="/assessments"
          className="text-xs font-bold text-emerald-400 hover:text-emerald-300 flex items-center gap-1.5"
        >
          ← Back to Assessments Catalog
        </Link>
        <div className="flex items-center gap-2">
          <Link
            href={`/assessments/${assessmentId}/rubric`}
            className="px-4 py-2 rounded-xl text-xs font-bold bg-purple-600/20 border border-purple-500/40 hover:bg-purple-600 hover:text-white text-purple-300 transition-all flex items-center gap-1.5 cursor-pointer shadow-md"
          >
            📋 Criteria-Based Rubric Grid
          </Link>
          <a
            href={api.marksTemplateUrl(assessmentId)}
            className="px-4 py-2 rounded-xl text-xs font-bold bg-slate-900 border border-slate-800 hover:bg-slate-800 text-slate-200 transition-all flex items-center gap-1.5"
            download
          >
            📥 Download Excel Template
          </a>
          <label className="px-4 py-2 rounded-xl text-xs font-bold bg-emerald-600 hover:bg-emerald-500 text-white transition-all flex items-center gap-1.5 cursor-pointer">
            📤 Upload Marks Excel
            <input type="file" accept=".xlsx" className="hidden" onChange={onUpload} />
          </label>
        </div>
      </div>

      {status && (
        <div className="p-3.5 rounded-2xl bg-slate-900 border border-slate-800 text-xs font-bold text-slate-300">
          {status}
        </div>
      )}

      {/* Main Grid Layout */}
      <div className="grid grid-cols-1 lg:grid-cols-4 gap-6">
        {/* Left 3 Columns: Roster Grid */}
        <div className="lg:col-span-3 space-y-6">
          <div className="glass-panel p-6 rounded-3xl border border-slate-800 space-y-4">
            <div className="flex justify-between items-center">
              <div>
                <h1 className="text-2xl font-extrabold tracking-tight text-white">Marks Entry: {assessmentName}</h1>
                <p className="text-xs text-slate-400 mt-1">
                  Enter student marks question-by-question below. Use arrow keys to navigate the grid.
                </p>
              </div>
              <span className="bg-emerald-500/10 border border-emerald-500/20 text-emerald-400 font-mono text-[10px] font-bold px-3 py-1 rounded-full">
                Saved Live ✓
              </span>
            </div>

            {grid.questions.length === 0 ? (
              <div className="text-center py-12 border border-dashed border-slate-800 rounded-2xl bg-slate-900/10">
                <span className="text-3xl">📝</span>
                <h3 className="text-sm font-bold text-slate-300 mt-2">No Questions Defined</h3>
                <p className="text-xs text-slate-500 max-w-xs mx-auto mt-1">
                  Please add exam questions in the panel on the right before entering student marks.
                </p>
              </div>
            ) : (
              <div className="mt-4 overflow-x-auto rounded-2xl border border-slate-800">
                <MarksGrid {...grid} onChange={onChange} />
              </div>
            )}
          </div>
        </div>

        {/* Right 1 Column: Questions Configurator */}
        <div className="lg:col-span-1 space-y-6">
          {/* Question List */}
          <div className="glass-panel p-6 rounded-3xl border border-slate-800 space-y-4">
            <h2 className="text-sm font-bold uppercase tracking-wider text-emerald-400">Exam Questions Schema</h2>
            {grid.questions.length === 0 ? (
              <p className="text-[10px] text-slate-500 italic">No questions defined for this test.</p>
            ) : (
              <div className="divide-y divide-slate-850">
                {grid.questions.map((q) => (
                  <div key={q.id} className="py-2.5 flex items-center justify-between group">
                    <div>
                      <div className="flex items-center gap-1.5">
                        <span className="text-xs font-mono font-bold text-white">{q.number}</span>
                        <span className="text-[9px] px-1.5 py-0.5 rounded bg-slate-800 text-slate-400 border border-slate-700/50">
                          {q.max_marks} marks
                        </span>
                      </div>
                      <span className="text-[9px] text-emerald-400 font-mono mt-0.5 block">
                        CO: {cos.find((c) => c.id === q.co_id)?.code || `ID ${q.co_id}`} | {q.bloom?.toUpperCase()}
                      </span>
                    </div>
                    <button
                      onClick={() => handleDeleteQuestion(q.id)}
                      className="text-[10px] font-bold text-rose-400 hover:text-rose-300 px-2 py-1 rounded bg-rose-500/10 border border-rose-500/20 opacity-0 group-hover:opacity-100 transition-all"
                    >
                      🗑️
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Add Question Form */}
          <div className="glass-panel p-6 rounded-3xl border border-slate-800 space-y-4">
            <h3 className="text-xs font-bold uppercase tracking-wider text-slate-300">Add Question</h3>
            <form onSubmit={handleAddQuestion} className="space-y-3.5">
              <div>
                <label className="block text-[10px] font-bold text-slate-500 uppercase mb-1">Question Number</label>
                <input
                  type="text"
                  required
                  placeholder="e.g. Q1a"
                  value={newQNumber}
                  onChange={(e) => setNewQNumber(e.target.value)}
                  className="w-full px-4.5 py-2 rounded-xl bg-slate-950 border border-slate-800 focus:border-emerald-500 text-xs text-white uppercase focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-[10px] font-bold text-slate-500 uppercase mb-1">Max Marks</label>
                <input
                  type="number"
                  required
                  min={0.5}
                  step={0.5}
                  placeholder="e.g. 10"
                  value={newQMaxMarks}
                  onChange={(e) => setNewQMaxMarks(e.target.value === "" ? "" : Number(e.target.value))}
                  className="w-full px-4.5 py-2 rounded-xl bg-slate-950 border border-slate-800 focus:border-emerald-500 text-xs text-white focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-[10px] font-bold text-slate-500 uppercase mb-1">Mapped CO</label>
                <select
                  required
                  value={newQCoId}
                  onChange={(e) => setNewQCoId(Number(e.target.value))}
                  className="w-full px-4.5 py-2 rounded-xl bg-slate-950 border border-slate-800 focus:border-emerald-500 text-xs text-white focus:outline-none"
                >
                  {cos.map((c) => (
                    <option key={c.id} value={c.id} className="bg-[#090d16]">
                      {c.code} — {c.statement?.slice(0, 30)}...
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-[10px] font-bold text-slate-500 uppercase mb-1">Bloom Level</label>
                <select
                  value={newQBloom}
                  onChange={(e) => setNewQBloom(e.target.value)}
                  className="w-full px-4.5 py-2 rounded-xl bg-slate-950 border border-slate-800 focus:border-emerald-500 text-xs text-white focus:outline-none"
                >
                  <option value="k1">K1 - Remember</option>
                  <option value="k2">K2 - Understand</option>
                  <option value="k3">K3 - Apply</option>
                  <option value="k4">K4 - Analyze</option>
                  <option value="k5">K5 - Evaluate</option>
                  <option value="k6">K6 - Create</option>
                </select>
              </div>

              <button
                type="submit"
                disabled={addingQ}
                className="w-full py-2.5 rounded-xl text-xs font-bold bg-emerald-600 hover:bg-emerald-500 text-white shadow-md transition-all disabled:opacity-50"
              >
                {addingQ ? "Adding..." : "+ Add Question"}
              </button>
            </form>
          </div>
        </div>
      </div>
    </div>
  );
}
