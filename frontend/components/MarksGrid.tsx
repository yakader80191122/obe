"use client";

import { useRef, useState } from "react";

export type Question = { id: number; number: string; max_marks: number; co_id?: number; bloom?: string };
export type Student = { id: number; roll_no: string; name: string };
export type Mark = { question_id: number; student_id: number; marks: number };

export function MarksGrid({
  questions,
  students,
  marks,
  onChange,
  onSave,
  saving = false,
}: {
  questions: Question[];
  students: Student[];
  marks: Mark[];
  onChange: (questionId: number, studentId: number, marks: number) => void;
  onSave?: () => void;
  saving?: boolean;
}) {
  const gridRef = useRef<HTMLTableElement>(null);
  const [dirty, setDirty] = useState(false);

  const markOf = (qId: number, sId: number) =>
    marks.find((m) => m.question_id === qId && m.student_id === sId)?.marks ?? "";

  function handleKeyDown(e: React.KeyboardEvent<HTMLInputElement>, rowIndex: number, colIndex: number) {
    let targetRow = rowIndex;
    let targetCol = colIndex;

    if (e.key === "ArrowUp") {
      e.preventDefault();
      targetRow = Math.max(0, rowIndex - 1);
    } else if (e.key === "ArrowDown" || e.key === "Enter") {
      e.preventDefault();
      targetRow = Math.min(students.length - 1, rowIndex + 1);
    } else if (e.key === "ArrowLeft") {
      e.preventDefault();
      targetCol = Math.max(0, colIndex - 1);
    } else if (e.key === "ArrowRight") {
      e.preventDefault();
      targetCol = Math.min(questions.length - 1, colIndex + 1);
    } else {
      return;
    }

    const input = gridRef.current?.querySelector<HTMLInputElement>(
      `input[data-row="${targetRow}"][data-col="${targetCol}"]`
    );
    input?.focus();
    input?.select();
  }

  function handleValueChange(qId: number, sId: number, val: string, maxMarks: number) {
    const num = val === "" ? 0 : Number(val);
    onChange(qId, sId, num);
    setDirty(true);
    if (onSave) {
      onSave();
    }
  }

  return (
    <div className="space-y-4">
      {/* Auto-Save & Keyboard Help Badge */}
      <div className="flex items-center justify-between text-xs">
        <div className="flex items-center gap-2 text-slate-400">
          <span className="px-2 py-0.5 rounded-md bg-slate-800 border border-slate-700 text-slate-300 font-mono font-bold">
            Arrow Keys / Enter
          </span>
          <span>Use keyboard arrows to navigate cells quickly</span>
        </div>

        <div>
          {saving ? (
            <span className="px-3 py-1 rounded-full bg-blue-500/15 text-blue-400 border border-blue-500/30 font-semibold animate-pulse">
              Autosaving marks...
            </span>
          ) : dirty ? (
            <span className="px-3 py-1 rounded-full bg-amber-500/15 text-amber-400 border border-amber-500/30 font-semibold">
              Unsaved Changes
            </span>
          ) : (
            <span className="px-3 py-1 rounded-full bg-emerald-500/15 text-emerald-400 border border-emerald-500/30 font-semibold">
              All Changes Saved ✓
            </span>
          )}
        </div>
      </div>

      {/* Interactive Grid Table */}
      <div className="overflow-x-auto glass-panel rounded-2xl border border-slate-800">
        <table ref={gridRef} className="w-full border-collapse text-sm text-left">
          <thead>
            <tr className="bg-slate-900/90 border-b border-slate-800 text-slate-300">
              <th className="p-3 font-semibold text-xs uppercase tracking-wider border-r border-slate-800 min-w-[140px]">
                Student Roll No
              </th>
              {questions.map((q) => (
                <th key={q.id} className="p-3 text-center border-r border-slate-800 last:border-r-0 min-w-[90px]">
                  <div className="font-mono font-bold text-blue-400">Q{q.number}</div>
                  <div className="text-[10px] text-slate-400">Max: {q.max_marks}m</div>
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-800/60">
            {students.map((s, rIdx) => (
              <tr key={s.id} className="hover:bg-slate-800/20 transition-colors">
                <td className="p-3 font-semibold text-slate-200 border-r border-slate-800 bg-slate-900/40">
                  <div>{s.roll_no}</div>
                  <div className="text-[10px] text-slate-500 font-normal">{s.name}</div>
                </td>

                {questions.map((q, cIdx) => {
                  const val = markOf(q.id, s.id);
                  const numVal = typeof val === "number" ? val : 0;
                  const isInvalid = numVal > q.max_marks;
                  const isValid = val !== "" && !isInvalid;

                  return (
                    <td key={q.id} className="p-2 text-center border-r border-slate-800/60 last:border-r-0">
                      <input
                        type="number"
                        min={0}
                        max={q.max_marks}
                        step="0.5"
                        data-row={rIdx}
                        data-col={cIdx}
                        aria-label={`${s.roll_no}-${q.number}`}
                        className={`w-16 px-2 py-1.5 text-center font-mono text-xs font-bold rounded-xl border transition-all focus:outline-none focus:ring-2 focus:ring-purple-500 ${
                          isInvalid
                            ? "bg-rose-500/15 border-rose-500 text-rose-300 ring-2 ring-rose-500/40"
                            : isValid
                            ? "bg-slate-900 border-emerald-500/40 text-emerald-300"
                            : "bg-slate-900 border-slate-700 text-slate-200"
                        }`}
                        value={val}
                        onKeyDown={(e) => handleKeyDown(e, rIdx, cIdx)}
                        onChange={(e) => handleValueChange(q.id, s.id, e.target.value, q.max_marks)}
                      />
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

