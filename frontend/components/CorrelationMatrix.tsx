"use client";

export type CO = { id: number; code: string };
export type Outcome = { id: number; code: string };
export type Cell = { co_id: number; col_id: number; weight: number };

export function CorrelationMatrix({
  rowHead, cos, cols, cells, onChange,
}: {
  rowHead: string;
  cos: CO[];
  cols: Outcome[];
  cells: Cell[];
  onChange: (coId: number, colId: number, weight: number) => void;
}) {
  const weightOf = (coId: number, colId: number) =>
    cells.find((c) => c.co_id === coId && c.col_id === colId)?.weight ?? 0;

  return (
    <table className="border-collapse text-sm">
      <thead>
        <tr>
          <th className="border p-2 text-left">{rowHead}</th>
          {cols.map((col) => (
            <th key={col.id} className="border p-2">{col.code}</th>
          ))}
        </tr>
      </thead>
      <tbody>
        {cos.map((co) => (
          <tr key={co.id}>
            <th className="border p-2 text-left">{co.code}</th>
            {cols.map((col) => (
              <td key={col.id} className="border p-1 text-center">
                <select
                  aria-label={`${co.code}-${col.code}`}
                  value={weightOf(co.id, col.id)}
                  onChange={(e) => onChange(co.id, col.id, Number(e.target.value))}
                >
                  {[0, 1, 2, 3].map((w) => (
                    <option key={w} value={w}>{w === 0 ? "–" : w}</option>
                  ))}
                </select>
              </td>
            ))}
          </tr>
        ))}
      </tbody>
    </table>
  );
}
