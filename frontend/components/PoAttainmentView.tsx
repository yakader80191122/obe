export type PoRow = {
  id: number;
  code: string;
  level: number | null;
  direct_level?: number | null;
  indirect_level?: number | null;
  combined_level?: number | null;
  response_count?: number;
};

export type PoAttainment = {
  pos: PoRow[];
  psos: PoRow[];
  direct_weight?: number;
  indirect_weight?: number;
};

const fmt = (n: number | null | undefined) =>
  n === undefined || n === null ? "—" : n.toFixed(2);

function Section({
  title,
  rows,
  directWeight = 0.8,
  indirectWeight = 0.2,
}: {
  title: string;
  rows: PoRow[];
  directWeight?: number;
  indirectWeight?: number;
}) {
  const dPct = Math.round(directWeight * 100);
  const iPct = Math.round(indirectWeight * 100);

  return (
    <section className="mb-8 glass-panel p-6 rounded-3xl border border-slate-800 shadow-xl space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-slate-800/80 pb-3">
        <h2 className="text-base font-extrabold text-white flex items-center gap-2">
          <span>🎯</span> {title}
        </h2>
        <div className="flex items-center gap-2 text-[11px] font-mono">
          <span className="px-2.5 py-1 rounded-lg bg-blue-500/15 border border-blue-500/30 text-blue-300 font-bold">
            Direct Weight: {dPct}%
          </span>
          <span className="px-2.5 py-1 rounded-lg bg-purple-500/15 border border-purple-500/30 text-purple-300 font-bold">
            Indirect Weight: {iPct}%
          </span>
        </div>
      </div>

      {rows.length === 0 ? (
        <p className="text-xs text-slate-500 italic py-4">None defined for this regulation yet.</p>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-xs text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-800 text-slate-400 font-bold uppercase tracking-wider">
                <th className="py-3 px-4">Outcome Code</th>
                <th className="py-3 px-4 text-blue-400">Direct Level ({dPct}%)</th>
                <th className="py-3 px-4 text-purple-400">Indirect Survey ({iPct}%)</th>
                <th className="py-3 px-4 text-emerald-400">Combined Unified Score</th>
                <th className="py-3 px-4 text-slate-400">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/40">
              {rows.map((r) => {
                const direct = r.direct_level ?? r.level;
                const indirect = r.indirect_level ?? null;
                const combined =
                  r.combined_level ??
                  (direct !== null && indirect !== null
                    ? (direct * directWeight + indirect * indirectWeight) / (directWeight + indirectWeight)
                    : direct ?? indirect);

                const hasCombined = combined !== null && combined !== undefined;
                const isMet = hasCombined && combined >= 2.0;

                return (
                  <tr key={r.id} className="hover:bg-slate-800/30 transition-colors">
                    <td className="py-3.5 px-4 font-mono font-extrabold text-white">{r.code}</td>
                    <td className="py-3.5 px-4 font-mono font-bold text-blue-300">
                      {fmt(direct)} / 3.00
                    </td>
                    <td className="py-3.5 px-4 font-mono font-bold text-purple-300">
                      {fmt(indirect)} {r.response_count ? `(${r.response_count} responses)` : ""}
                    </td>
                    <td className="py-3.5 px-4 font-mono font-black text-sm text-emerald-400">
                      {fmt(combined)} / 3.00
                    </td>
                    <td className="py-3.5 px-4">
                      <span
                        className={`px-2.5 py-1 rounded-full text-[10px] font-bold uppercase tracking-wider border ${
                          !hasCombined
                            ? "bg-slate-500/15 text-slate-400 border-slate-500/30"
                            : isMet
                            ? "bg-emerald-500/15 text-emerald-300 border-emerald-500/30"
                            : "bg-rose-500/15 text-rose-300 border-rose-500/30"
                        }`}
                      >
                        {!hasCombined ? "No Data" : isMet ? "Target Met 🟢" : "Gap Detected 🔴"}
                      </span>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}

export function PoAttainmentView({
  data,
  directWeight = 0.8,
  indirectWeight = 0.2,
}: {
  data: PoAttainment;
  directWeight?: number;
  indirectWeight?: number;
}) {
  if (data.pos.length === 0 && data.psos.length === 0) {
    return (
      <div className="glass-panel p-8 rounded-3xl border border-slate-800 text-center text-slate-400 text-xs">
        No program outcomes defined for this regulation yet.
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Explainer Banner */}
      <div className="p-5 rounded-3xl bg-gradient-to-r from-blue-900/30 via-purple-900/30 to-emerald-900/30 border border-slate-800 text-xs text-slate-300 space-y-2">
        <div className="flex items-center gap-2 font-bold text-sm text-white">
          <span>⚡</span>
          <h3>Combined Direct + Indirect Attainment Engine</h3>
        </div>
        <p className="leading-relaxed text-slate-400">
          Computes a holistic unified score blending direct assessment exam marks ({Math.round(directWeight * 100)}%) with indirect Likert survey feedback ({Math.round(indirectWeight * 100)}%).
        </p>
      </div>

      <Section
        title="Program Outcomes (PO) Attainment"
        rows={data.pos}
        directWeight={directWeight}
        indirectWeight={indirectWeight}
      />
      <Section
        title="Program-Specific Outcomes (PSO) Attainment"
        rows={data.psos}
        directWeight={directWeight}
        indirectWeight={indirectWeight}
      />
    </div>
  );
}
