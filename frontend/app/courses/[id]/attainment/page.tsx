"use client";
import { use, useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { AttainmentTable, type COAttainment } from "@/components/AttainmentTable";
import { api } from "@/lib/api";

type Course = {
  code: string;
  title: string;
  credits: number;
  semester: number;
};

export default function CourseAttainmentPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const courseId = Number(id);
  const [rows, setRows] = useState<COAttainment[] | null>(null);
  const [course, setCourse] = useState<Course | null>(null);
  const [selectedTerm, setSelectedTerm] = useState<string>("");
  const [error, setError] = useState<string | null>(null);

  // Course Notes States
  const [notes, setNotes] = useState<any[]>([]);
  const [newNoteType, setNewNoteType] = useState("attainment_reflection");
  const [newNoteContent, setNewNoteContent] = useState("");
  const [notesLoading, setNotesLoading] = useState(false);
  const [notesSaving, setNotesSaving] = useState(false);

  function formatTerm(termCode: string, courseSem?: number) {
    if (!termCode) return "";
    const parts = termCode.split("-");
    if (parts.length !== 2) return termCode;
    const yearStart = Number(parts[0]);
    if (isNaN(yearStart)) return termCode;
    const isOdd = parts[1].toLowerCase() === "odd";
    
    let yearLabel = "";
    if (courseSem) {
      const studyYear = Math.ceil(courseSem / 2);
      const suffixes = ["th", "st", "nd", "rd", "th", "th", "th", "th", "th"];
      yearLabel = `${studyYear}${suffixes[studyYear] || "th"} Year — `;
    }
    return `${yearStart} - ${yearStart + 1} (${yearLabel}${isOdd ? "Odd Sem" : "Even Sem"})`;
  }

  const fetchAll = useCallback((): Promise<COAttainment[]> => 
    api.getCourseAttainment(courseId, selectedTerm || undefined), 
    [courseId, selectedTerm]
  );

  useEffect(() => {
    let active = true;
    setRows(null); // Clear previous row data while reloading
    fetchAll()
      .then((r) => { if (active) setRows(r); })
      .catch((e) => { if (active) setError(String(e)); });

    api.getCourse(courseId)
      .then((c) => { if (active) setCourse(c); })
      .catch(() => {});

    return () => { active = false; };
  }, [courseId, fetchAll]);

  const fetchNotes = useCallback(async () => {
    setNotesLoading(true);
    try {
      const data = await api.listCourseNotes(courseId);
      setNotes(data);
    } catch (e) {
      console.error(e);
    } finally {
      setNotesLoading(false);
    }
  }, [courseId]);

  useEffect(() => {
    fetchNotes();
  }, [courseId, fetchNotes]);

  const handleSaveNote = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newNoteContent.trim()) return;
    const term = selectedTerm || "2026-Odd";
    setNotesSaving(true);
    try {
      await api.createCourseNote(courseId, {
        term: term,
        note_type: newNoteType,
        content: newNoteContent,
      });
      setNewNoteContent("");
      fetchNotes();
      alert("✓ Faculty reflection note saved successfully!");
    } catch (err: any) {
      alert("Failed to save reflection note: " + err.message);
    } finally {
      setNotesSaving(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#090d16] text-slate-100 p-6 md:p-10 relative overflow-hidden space-y-8">
      {/* Ambient Lighting */}
      <div className="glow-effect top-10 left-1/3 !bg-[radial-gradient(circle,rgba(59,130,246,0.18)_0%,rgba(0,0,0,0)_70%)]"></div>

      <div className="max-w-4xl mx-auto space-y-6 relative z-10">
        {/* Navigation Link Back */}
        <div>
          <Link
            href="/attainment"
            className="text-xs font-bold text-emerald-400 hover:text-emerald-300 flex items-center gap-1.5"
          >
            ← Back to Attainment Analysis
          </Link>
        </div>

        <header className="glass-panel p-6 rounded-3xl border border-slate-800 shadow-2xl flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center gap-4">
            <div className="h-12 w-12 rounded-2xl bg-gradient-to-tr from-emerald-500 via-teal-600 to-indigo-600 flex items-center justify-center font-bold text-2xl text-white shadow-lg shadow-emerald-500/30">
              📊
            </div>
            <div>
              <div className="flex items-center gap-2.5">
                <h1 className="text-xl font-extrabold text-white tracking-tight">
                  {course ? `${course.code} - Course Outcome Attainment` : "Course Outcome Attainment"}
                </h1>
              </div>
              <p className="text-xs text-slate-400 mt-1">
                {course ? `${course.title} • Semester ${course.semester} • ${course.credits} Credits` : "Direct Attainment Table"}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <label className="text-xs font-semibold text-slate-400">Cohort Academic Year:</label>
            <select
              value={selectedTerm}
              onChange={(e) => setSelectedTerm(e.target.value)}
              className="px-3 py-2 rounded-xl bg-slate-900 border border-slate-850 text-xs font-bold text-slate-200 focus:outline-none focus:border-emerald-500 cursor-pointer"
            >
              <option value="">All Cohorts (Cumulative)</option>
              {["2024-Odd", "2024-Even", "2025-Odd", "2025-Even", "2026-Odd", "2026-Even", "2027-Odd", "2027-Even"].map((t) => (
                <option key={t} value={t}>
                  {formatTerm(t, course?.semester)}
                </option>
              ))}
            </select>
          </div>
        </header>

        {/* Educational Explainer Banner */}
        <div className="p-5 rounded-3xl bg-emerald-500/10 border border-emerald-500/20 text-emerald-300 text-xs space-y-3">
          <div className="flex items-center gap-2 font-bold text-sm text-white">
            <span>💡</span>
            <h3>How is Course Attainment calculated?</h3>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 leading-relaxed">
            <div>
              <p className="font-bold text-white mb-0.5">📚 Credit Weighting ({course?.credits || 4} Credits):</p>
              <p className="text-slate-400">
                Credits represent the curricular weight. In the final degree-level PO rollup, this course's attainment is multiplied by its credits, ensuring core courses contribute proportionally.
              </p>
            </div>
            <div>
              <p className="font-bold text-white mb-0.5">🎯 Student Attainment Score:</p>
              <p className="text-slate-400">
                Calculated question-by-question. Shows the percentage of students meeting or exceeding the target marks for this outcome (e.g. 50% target threshold score).
              </p>
            </div>
          </div>
        </div>

        {/* Attainment Table Container */}
        <div className="glass-panel p-6 rounded-3xl border border-slate-800 space-y-4">
          <div className="flex items-center justify-between border-b border-slate-800 pb-3">
            <h2 className="text-sm font-bold text-white uppercase tracking-wider flex items-center gap-2">
              <span>📋</span> Course Outcomes Breakdown
            </h2>
          </div>

          {!rows ? (
            <div className="h-40 glass-card rounded-2xl animate-pulse flex items-center justify-center text-xs text-slate-400">
              Calculating CO attainments...
            </div>
          ) : rows.length === 0 ? (
            <div className="p-8 text-center text-xs text-slate-500 italic">
              No questions or marks recorded for this course yet.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <AttainmentTable rows={rows} />
            </div>
          )}
        </div>

        {/* Faculty Reflections & Journal Container */}
        <div className="glass-panel p-6 rounded-3xl border border-slate-800 space-y-6">
          <div>
            <h2 className="text-sm font-bold text-white uppercase tracking-wider flex items-center gap-2">
              <span>✍️</span> Faculty Reflections & Journal
            </h2>
            <p className="text-[11px] text-slate-400 mt-1">
              Record qualitative self-study feedback and observations. These notes will compile into the NAAC SSR narrative drafts.
            </p>
          </div>

          <form onSubmit={handleSaveNote} className="space-y-4">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label className="block text-[10px] font-bold text-slate-400 uppercase mb-1">Target Term</label>
                <select
                  value={selectedTerm || "2026-Odd"}
                  disabled={true}
                  className="w-full px-3 py-2 rounded-xl bg-slate-900 border border-slate-800 text-xs text-slate-300 font-bold"
                >
                  <option value={selectedTerm || "2026-Odd"}>
                    {selectedTerm ? formatTerm(selectedTerm, course?.semester) : "Cumulative/Selected Term"}
                  </option>
                </select>
                <span className="text-[9px] text-slate-500 mt-1 block">Note: Reflections are tied to the selected academic year cohort dropdown above.</span>
              </div>

              <div>
                <label className="block text-[10px] font-bold text-slate-400 uppercase mb-1">Reflection Type</label>
                <select
                  value={newNoteType}
                  onChange={(e) => setNewNoteType(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl bg-slate-900 border border-slate-800 text-xs text-white"
                >
                  <option value="attainment_reflection">Attainment reflection (Gap analysis review)</option>
                  <option value="remediation_feedback">Remediation feedback (Weak students tutoring)</option>
                  <option value="syllabus_review">Syllabus / Curriculum review feedback</option>
                  <option value="general">General notes</option>
                </select>
              </div>
            </div>

            <div>
              <label className="block text-[10px] font-bold text-slate-400 uppercase mb-1">Your reflection notes</label>
              <textarea
                value={newNoteContent}
                onChange={(e) => setNewNoteContent(e.target.value)}
                placeholder="Describe your reflections on this cohort's performance, remediation details, or outcomes alignment..."
                rows={3}
                required
                className="w-full px-4 py-3 rounded-2xl bg-slate-950 border border-slate-800 focus:border-emerald-500 text-xs text-white focus:outline-none resize-none leading-relaxed"
              />
            </div>

            <div className="flex justify-end">
              <button
                type="submit"
                disabled={notesSaving || !newNoteContent.trim()}
                className="px-5 py-2 rounded-xl text-xs font-bold bg-emerald-600 hover:bg-emerald-500 text-white transition-all disabled:opacity-50"
              >
                {notesSaving ? "Saving Note..." : "Save Reflection"}
              </button>
            </div>
          </form>

          {/* Reflections List Feed */}
          <div className="space-y-3 pt-4 border-t border-slate-850">
            <h3 className="text-xs font-bold uppercase tracking-wider text-slate-400">Past Reflections History</h3>
            
            {notesLoading ? (
              <div className="text-center py-4 text-xs text-slate-500">Loading reflection feed...</div>
            ) : notes.length === 0 ? (
              <div className="text-center py-4 text-xs text-slate-500 italic">No notes recorded for this course yet. Feel free to log the first reflection!</div>
            ) : (
              <div className="space-y-3 max-h-60 overflow-y-auto pr-1">
                {notes.map((note) => (
                  <div key={note.id} className="p-3.5 rounded-2xl bg-slate-950 border border-slate-850 space-y-2 text-xs">
                    <div className="flex justify-between items-center text-[10px] text-slate-400">
                      <div className="flex items-center gap-2">
                        <span className="font-bold text-slate-200">{note.author_email}</span>
                        <span>•</span>
                        <span className="px-1.5 py-0.5 rounded bg-slate-900 border border-slate-800 uppercase font-mono text-[9px]">
                          {note.note_type.replace("_", " ")}
                        </span>
                      </div>
                      <span className="font-bold text-emerald-400">{formatTerm(note.term, course?.semester)}</span>
                    </div>
                    <p className="text-slate-300 font-serif leading-relaxed">{note.content}</p>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

      </div>
    </div>
  );
}
