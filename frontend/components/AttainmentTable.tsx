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
  indirect_level?: number | null;
  combined_level?: number | null;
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
  const hasIndirect = rows.some((r) => r.indirect_level !== undefined && r.indirect_level !== null);

  return (
    <table className="w-full text-left text-sm border-collapse">
      <thead>
        <tr className="border-b border-slate-800 text-slate-400 text-xs font-semibold uppercase tracking-wider">
          <th className="py-3 px-4">CO Outcome</th>
          <th className="py-3 px-4">Internal Attainment</th>
          <th className="py-3 px-4">End-Sem Attainment</th>
          <th className="py-3 px-4">Direct Attainment (80%)</th>
          {hasIndirect && <th className="py-3 px-4 text-purple-400">Indirect Survey (20%)</th>}
          {hasIndirect && <th className="py-3 px-4 text-emerald-400">Combined Attainment</th>}
        </tr>
      </thead>
      <tbody className="divide-y divide-slate-800/40">
        {rows.map((r) => {
          const directVal = r.level;
          const indirectVal = r.indirect_level;
          const combinedVal = r.combined_level ?? directVal;

          return (
            <tr key={r.co_id} className="hover:bg-slate-800/20 transition-colors">
              <td className="py-4 px-4 font-bold text-slate-100 font-mono">
                <span className="px-2 py-1 rounded bg-slate-900 border border-slate-800">
                  {r.code}
                </span>
              </td>
              <LevelCell level={r.internal_level} pct={r.internal_pct} />
              <LevelCell level={r.external_level} pct={r.external_pct} />
              <td className="py-4 px-4">
                {directVal !== null ? (
                  <span className={`px-2.5 py-1 rounded-xl text-xs font-extrabold font-mono border ${
                    directVal >= 2.0
                      ? "bg-blue-500/10 border-blue-500/20 text-blue-400"
                      : directVal >= 1.5
                      ? "bg-amber-500/10 border-amber-500/20 text-amber-400"
                      : "bg-rose-500/10 border-rose-500/20 text-rose-400"
                  }`}>
                    {directVal.toFixed(2)}
                  </span>
                ) : (
                  <span className="text-slate-500">—</span>
                )}
              </td>
              {hasIndirect && (
                <td className="py-4 px-4 font-bold font-mono text-purple-300">
                  {indirectVal !== null && indirectVal !== undefined ? (
                    <span className="px-2.5 py-1 rounded-xl text-xs font-extrabold bg-purple-500/10 border border-purple-500/20">
                      {indirectVal.toFixed(2)}
                    </span>
                  ) : (
                    <span className="text-slate-500">—</span>
                  )}
                </td>
              )}
              {hasIndirect && (
                <td className="py-4 px-4 font-bold font-mono">
                  {combinedVal !== null && combinedVal !== undefined ? (
                    <span className={`px-2.5 py-1 rounded-xl text-xs font-extrabold border ${
                      combinedVal >= 2.0
                        ? "bg-emerald-500/10 border-emerald-500/20 text-emerald-400"
                        : combinedVal >= 1.5
                        ? "bg-amber-500/10 border-amber-500/20 text-amber-400"
                        : "bg-rose-500/10 border-rose-500/20 text-rose-400"
                    }`}>
                      {combinedVal.toFixed(2)}
                    </span>
                  ) : (
                    <span className="text-slate-500">—</span>
                  )}
                </td>
              )}
            </tr>
          );
        })}
      </tbody>
    </table>
  );
}

