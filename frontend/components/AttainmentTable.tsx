"use client";

export type COAttainment = {
  co_id: number;
  code: string;
  level: number | null;
  internal_level: number | null;
  external_level: number | null;
  internal_pct: number | null;
  external_pct: number | null;
  students_internal: number;
  students_external: number;
};

const fmtPct = (n: number | null) => (n === null ? null : `${n.toFixed(1)}%`);

function LevelCell({ level, pct }: { level: number | null; pct: number | null }) {
  const p = fmtPct(pct);
  if (level === null) {
    return <td className="py-4 px-4 text-slate-500">—</td>;
  }
  return (
    <td className="py-4 px-4">
      <span className="font-bold text-slate-200">{level.toFixed(2)}</span>
      {p && (
        <span className="ml-2 px-1.5 py-0.5 rounded-lg text-[10px] font-extrabold bg-slate-900 border border-slate-800 text-slate-400 font-mono">
          {p}
        </span>
      )}
    </td>
  );
}

export function AttainmentTable({ rows }: { rows: COAttainment[] }) {
  return (
    <table className="w-full text-left text-sm border-collapse">
      <thead>
        <tr className="border-b border-slate-800 text-slate-400 text-xs font-semibold uppercase tracking-wider">
          <th className="py-3 px-4">CO Outcome</th>
          <th className="py-3 px-4">Internal Attainment</th>
          <th className="py-3 px-4">End-Sem Attainment</th>
          <th className="py-3 px-4">Blended Attainment</th>
          <th className="py-3 px-4">Enrolled Students (Int/Ext)</th>
        </tr>
      </thead>
      <tbody className="divide-y divide-slate-800/40">
        {rows.map((r) => (
          <tr key={r.co_id} className="hover:bg-slate-800/20 transition-colors">
            <td className="py-4 px-4 font-bold text-slate-100 font-mono">
              <span className="px-2 py-1 rounded bg-slate-900 border border-slate-800">
                {r.code}
              </span>
            </td>
            <LevelCell level={r.internal_level} pct={r.internal_pct} />
            <LevelCell level={r.external_level} pct={r.external_pct} />
            <td className="py-4 px-4">
              {r.level !== null ? (
                <span className={`px-2.5 py-1 rounded-xl text-xs font-extrabold font-mono border ${
                  r.level >= 2.0
                    ? "bg-emerald-500/10 border-emerald-500/20 text-emerald-400"
                    : r.level >= 1.5
                    ? "bg-amber-500/10 border-amber-500/20 text-amber-400"
                    : "bg-rose-500/10 border-rose-500/20 text-rose-400"
                }`}>
                  {r.level.toFixed(2)}
                </span>
              ) : (
                <span className="text-slate-500">—</span>
              )}
            </td>
            <td className="py-4 px-4 font-semibold text-slate-400 font-mono">
              {r.students_internal} Int / {r.students_external} Ext
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}
