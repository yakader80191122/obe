export type PoRow = { id: number; code: string; level: number | null };
export type PoAttainment = { pos: PoRow[]; psos: PoRow[] };

const fmt = (n: number | null) => (n === null ? "—" : n.toFixed(2));

function Section({ title, rows }: { title: string; rows: PoRow[] }) {
  return (
    <section className="mb-8">
      <h2 className="text-lg font-medium mb-2">{title}</h2>
      {rows.length === 0 ? (
        <p className="text-sm text-muted-foreground">None defined for this regulation yet.</p>
      ) : (
        <table className="w-full text-sm border-collapse">
          <tbody>
            {rows.map((r) => (
              <tr key={r.id} className="border-b">
                <td className="py-2 pr-4 font-medium">{r.code}</td>
                <td className="py-2 pr-4">{fmt(r.level)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </section>
  );
}

export function PoAttainmentView({ data }: { data: PoAttainment }) {
  if (data.pos.length === 0 && data.psos.length === 0) {
    return (
      <p className="text-muted-foreground">
        No program outcomes defined for this regulation yet.
      </p>
    );
  }
  return (
    <>
      <Section title="Program Outcomes" rows={data.pos} />
      <Section title="Program-Specific Outcomes" rows={data.psos} />
    </>
  );
}
