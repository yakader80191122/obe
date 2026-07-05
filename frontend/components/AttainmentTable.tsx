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

const fmt = (n: number | null) => (n === null ? "—" : n.toFixed(2));
const fmtPct = (n: number | null) => (n === null ? null : `${n.toFixed(1)}%`);

// Shows the attainment band level with the raw cohort-average % that drove it, muted.
function LevelCell({ level, pct }: { level: number | null; pct: number | null }) {
  const p = fmtPct(pct);
  return (
    <td className="py-2 pr-4">
      {fmt(level)}
      {p && <span className="ml-1.5 text-xs text-muted-foreground">{p}</span>}
    </td>
  );
}

export function AttainmentTable({ rows }: { rows: COAttainment[] }) {
  return (
    <table className="w-full text-sm border-collapse">
      <thead>
        <tr className="border-b text-left">
          <th className="py-2 pr-4">CO</th>
          <th className="py-2 pr-4">Internal</th>
          <th className="py-2 pr-4">End-sem</th>
          <th className="py-2 pr-4">Attainment</th>
          <th className="py-2 pr-4">Students (int/ext)</th>
        </tr>
      </thead>
      <tbody>
        {rows.map((r) => (
          <tr key={r.co_id} className="border-b">
            <td className="py-2 pr-4 font-medium">{r.code}</td>
            <LevelCell level={r.internal_level} pct={r.internal_pct} />
            <LevelCell level={r.external_level} pct={r.external_pct} />
            <td className="py-2 pr-4 font-semibold">{fmt(r.level)}</td>
            <td className="py-2 pr-4 text-muted-foreground">
              {r.students_internal}/{r.students_external}
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}
