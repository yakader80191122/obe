"use client";

export type Question = { id: number; number: string; max_marks: number };
export type Student = { id: number; roll_no: string; name: string };
export type Mark = { question_id: number; student_id: number; marks: number };

export function MarksGrid({
  questions, students, marks, onChange,
}: {
  questions: Question[];
  students: Student[];
  marks: Mark[];
  onChange: (questionId: number, studentId: number, marks: number) => void;
}) {
  const markOf = (qId: number, sId: number) =>
    marks.find((m) => m.question_id === qId && m.student_id === sId)?.marks ?? "";

  return (
    <table className="border-collapse text-sm">
      <thead>
        <tr>
          <th className="border p-2 text-left">Roll \ Q</th>
          {questions.map((q) => (
            <th key={q.id} className="border p-2">{q.number}<br />/{q.max_marks}</th>
          ))}
        </tr>
      </thead>
      <tbody>
        {students.map((s) => (
          <tr key={s.id}>
            <th className="border p-2 text-left">{s.roll_no}</th>
            {questions.map((q) => (
              <td key={q.id} className="border p-1 text-center">
                <input
                  type="number" min={0} max={q.max_marks} step="0.5"
                  className="w-16 text-center"
                  aria-label={`${s.roll_no}-${q.number}`}
                  value={markOf(q.id, s.id)}
                  onChange={(e) =>
                    onChange(q.id, s.id, e.target.value === "" ? 0 : Number(e.target.value))}
                />
              </td>
            ))}
          </tr>
        ))}
      </tbody>
    </table>
  );
}
