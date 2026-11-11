"use client";

export type PeoRow = {
  peo_id: number;
  code: string;
  statement: string;
  direct_level?: number | null;
  indirect_level?: number | null;
  combined_level?: number | null;
  response_count?: number;
};

export type PeoAttainmentData = {
  peos: PeoRow[];
  direct_weight?: number;
  indirect_weight?: number;
};

const fmt = (n: number | null | undefined) =>
  n === undefined || n === null ? "—" : n.toFixed(2);

export function PeoAttainmentView({
  data,
  targetLevel = 2.0,
}: {
  data: PeoAttainmentData;
  targetLevel?: number;
}) {
  const dW = data.direct_weight ?? 0.8;
  const iW = data.indirect_weight ?? 0.2;
  const totalW = dW + iW;
  const dPct = totalW > 0 ? Math.round((dW / totalW) * 100) : 80;
  const iPct = totalW > 0 ? 100 - dPct : 20;

  if (!data.peos || data.peos.length === 0) {
    return (
      <div className="glass-panel p-8 rounded-3xl border border-slate-200 text-center text-slate-500 text-xs">
        No Program Educational Objectives (PEOs) defined for this regulation yet.
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Educational Explainer */}
      <div className="p-5 rounded-3xl bg-gradient-to-r from-[#198754]/10 via-[#00CCCD]/10 to-[#423A8E]/10 border border-slate-200 text-xs text-slate-700 space-y-2">
        <div className="flex items-center justify-between flex-wrap gap-2">
          <div className="flex items-center gap-2 font-bold text-sm text-[#1e2432]">
            <span>🎓</span>
            <h3>Program Educational Objectives (PEO) Attainment Engine</h3>
          </div>
          <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-white border border-slate-200 text-[#198754]">
            Target ≥ {targetLevel.toFixed(2)} / 3.00
          </span>
        </div>
        <p className="leading-relaxed text-slate-500">
          Evaluates graduate career accomplishments (3–5 years post-graduation) by blending direct PO rollup levels ({dPct}%) with long-term Alumni & Employer Likert survey feedback ({iPct}%).
        </p>
      </div>

      <div className="glass-panel p-6 rounded-3xl border border-slate-200 shadow-xl space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-slate-200 pb-3">
          <h2 className="text-base font-extrabold text-[#1e2432] flex items-center gap-2">
            <span>🏆</span> PEO Attainment Breakdown
          </h2>
          <div className="flex items-center gap-2 text-[11px] font-mono">
            <span className="px-2.5 py-1 rounded-lg bg-[#0D6EFD]/10 border border-blue-500/30 text-[#0D6EFD] font-bold">
              PO Rollup ({dPct}%)
            </span>
            <span className="px-2.5 py-1 rounded-lg bg-[#423A8E]/10 border border-[#423A8E]/30 text-[#423A8E] font-bold">
              Alumni/Employer Feedback ({iPct}%)
            </span>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-xs text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 text-slate-500 font-bold uppercase tracking-wider">
                <th className="py-3 px-4">PEO Code</th>
                <th className="py-3 px-4 max-w-xs">Objective Statement</th>
                <th className="py-3 px-4 text-[#0D6EFD]">Direct PO Level ({dPct}%)</th>
                <th className="py-3 px-4 text-[#423A8E]">Alumni/Employer Survey ({iPct}%)</th>
                <th className="py-3 px-4 text-[#198754]">Combined Unified Score</th>
                <th className="py-3 px-4 text-slate-500">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {data.peos.map((peo) => {
                const combined = peo.combined_level;
                const hasCombined = combined !== null && combined !== undefined;
                const isMet = hasCombined && combined >= targetLevel;

                return (
                  <tr key={peo.peo_id} className="hover:bg-slate-100 transition-colors">
                    <td className="py-3.5 px-4 font-mono font-extrabold text-[#1e2432]">{peo.code}</td>
                    <td className="py-3.5 px-4 text-slate-700 max-w-xs leading-relaxed">
                      {peo.statement}
                    </td>
                    <td className="py-3.5 px-4 font-mono font-bold text-[#0D6EFD]">
                      {fmt(peo.direct_level)} / 3.00
                    </td>
                    <td className="py-3.5 px-4 font-mono font-bold text-[#423A8E]">
                      {fmt(peo.indirect_level)} {peo.response_count ? `(${peo.response_count} responses)` : ""}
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
      </div>
    </div>
  );
}
