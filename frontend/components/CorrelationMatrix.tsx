"use client";

export type CO = { id: number; code: string; statement?: string; bloom?: string };
export type Outcome = { id: number; code: string; statement?: string };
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
    <table className="w-full border-collapse text-xs bg-slate-50 text-slate-700">
      <thead>
        <tr className="border-b border-slate-200 bg-white">
          <th className="p-3.5 text-left font-bold text-slate-500 uppercase tracking-wider border-r border-slate-200">{rowHead}</th>
          {cols.map((col) => (
            <th key={col.id} className="p-3.5 text-center font-bold text-slate-500 uppercase tracking-wider border-r border-slate-200 last:border-0">{col.code}</th>
          ))}
        </tr>
      </thead>
      <tbody className="divide-y divide-slate-200">
        {cos.map((co) => (
          <tr key={co.id} className="hover:bg-slate-100 transition-colors">
            <th className="p-3.5 text-left font-mono font-bold text-[#423A8E] border-r border-slate-200">{co.code}</th>
            {cols.map((col) => (
              <td key={col.id} className="p-2 text-center border-r border-slate-200 last:border-0">
                <select
                  aria-label={`${co.code}-${col.code}`}
                  value={weightOf(co.id, col.id)}
                  onChange={(e) => onChange(co.id, col.id, Number(e.target.value))}
                  className="bg-white border border-slate-200 hover:border-slate-300 rounded-lg py-1 px-3 text-xs font-bold text-[#423A8E] focus:outline-none focus:border-[#423A8E] cursor-pointer transition-all min-w-[50px] text-center"
                >
                  {[0, 1, 2, 3].map((w) => (
                    <option key={w} value={w} className="bg-[#f4f6fa] text-slate-800">
                      {w === 0 ? "–" : w}
                    </option>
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
