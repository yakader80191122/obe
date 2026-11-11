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
  targetLevel = 2.0,
}: {
  title: string;
  rows: PoRow[];
  directWeight?: number;
  indirectWeight?: number;
  targetLevel?: number;
}) {
  const dTotal = directWeight + indirectWeight;
  const dPct = dTotal > 0 ? Math.round((directWeight / dTotal) * 100) : 80;
  const iPct = dTotal > 0 ? 100 - dPct : 20;

  return (
    <section className="mb-8 glass-panel p-6 rounded-3xl border border-slate-200 shadow-xl space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-slate-200 pb-3">
        <h2 className="text-base font-extrabold text-[#1e2432] flex items-center gap-2">
          <span>🎯</span> {title}
        </h2>
        <div className="flex items-center gap-2 text-[11px] font-mono">
          <span className="px-2.5 py-1 rounded-lg bg-[#0D6EFD]/10 border border-blue-500/30 text-[#0D6EFD] font-bold">
            Direct Weight: {dPct}%
          </span>
          <span className="px-2.5 py-1 rounded-lg bg-[#423A8E]/10 border border-[#423A8E]/30 text-[#423A8E] font-bold">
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
              <tr className="border-b border-slate-200 text-slate-500 font-bold uppercase tracking-wider">
                <th className="py-3 px-4">Outcome Code</th>
                <th className="py-3 px-4 text-[#0D6EFD]">Direct Level ({dPct}%)</th>
                <th className="py-3 px-4 text-[#423A8E]">Indirect Survey ({iPct}%)</th>
                <th className="py-3 px-4 text-[#198754]">Combined Unified Score</th>
                <th className="py-3 px-4 text-slate-500">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {rows.map((r) => {
                const direct = r.direct_level ?? r.level;
                const indirect = r.indirect_level ?? null;
                const combined =
                  r.combined_level ??
                  (direct !== null && indirect !== null
                    ? (direct * directWeight + indirect * indirectWeight) / (directWeight + indirectWeight)
                    : direct ?? indirect);

                const hasCombined = combined !== null && combined !== undefined;
                const isMet = hasCombined && combined >= targetLevel;

                return (
                  <tr key={r.id} className="hover:bg-slate-100 transition-colors">
                    <td className="py-3.5 px-4 font-mono font-extrabold text-[#1e2432]">{r.code}</td>
                    <td className="py-3.5 px-4 font-mono font-bold text-[#0D6EFD]">
                      {fmt(direct)} / 3.00
                    </td>
                    <td className="py-3.5 px-4 font-mono font-bold text-[#423A8E]">
                      {fmt(indirect)} {r.response_count ? `(${r.response_count} responses)` : ""}
                    </td>
                    <td className="py-3.5 px-4 font-mono font-black text-sm text-[#198754]">
                      {fmt(combined)} / 3.00
                    </td>
                    <td className="py-3.5 px-4">
                      <span
                        className={`px-2.5 py-1 rounded-full text-[10px] font-bold uppercase tracking-wider border ${
                          !hasCombined
                            ? "bg-slate-500/15 text-slate-500 border-slate-500/30"
                            : isMet
                            ? "bg-[#198754]/10 text-[#198754] border-[#198754]/30"
                            : "bg-[#DC3545]/10 text-[#DC3545] border-[#DC3545]/30"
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
  targetLevel = 2.0,
}: {
  data: PoAttainment;
  directWeight?: number;
  indirectWeight?: number;
  targetLevel?: number;
}) {
  if (data.pos.length === 0 && data.psos.length === 0) {
    return (
      <div className="glass-panel p-8 rounded-3xl border border-slate-200 text-center text-slate-500 text-xs">
        No program outcomes defined for this regulation yet.
      </div>
    );
  }

  const blendTotal = directWeight + indirectWeight;
  const blendDirectPct = blendTotal > 0 ? Math.round((directWeight / blendTotal) * 100) : 80;
  const blendIndirectPct = blendTotal > 0 ? 100 - blendDirectPct : 20;

  return (
    <div className="space-y-6">
      {/* Explainer Banner */}
      <div className="p-5 rounded-3xl bg-gradient-to-r from-[#423A8E]/10 via-[#0D6EFD]/5 to-[#198754]/10 border border-slate-200 text-xs text-slate-700 space-y-2">
        <div className="flex items-center justify-between flex-wrap gap-2">
          <div className="flex items-center gap-2 font-bold text-sm text-[#1e2432]">
            <span>⚡</span>
            <h3>Combined Direct + Indirect Attainment Engine</h3>
          </div>
          <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-white border border-slate-200 text-[#198754]">
            Target ≥ {targetLevel.toFixed(2)} / 3.00
          </span>
        </div>
        <p className="leading-relaxed text-slate-500">
          Computes a holistic unified score blending direct assessment exam marks ({blendDirectPct}%) with indirect Likert survey feedback ({blendIndirectPct}%).
        </p>
      </div>

      <Section
        title="Program Outcomes (PO) Attainment"
        rows={data.pos}
        directWeight={directWeight}
        indirectWeight={indirectWeight}
        targetLevel={targetLevel}
      />
      <Section
        title="Program-Specific Outcomes (PSO) Attainment"
        rows={data.psos}
        directWeight={directWeight}
        indirectWeight={indirectWeight}
        targetLevel={targetLevel}
      />
    </div>
  );
}
