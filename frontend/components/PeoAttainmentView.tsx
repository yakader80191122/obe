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
}: {
  data: PeoAttainmentData;
}) {
  const dW = data.direct_weight ?? 0.8;
  const iW = data.indirect_weight ?? 0.2;
  const dPct = Math.round(dW * 100);
  const iPct = Math.round(iW * 100);

  if (!data.peos || data.peos.length === 0) {
    return (
      <div className="glass-panel p-8 rounded-3xl border border-slate-800 text-center text-slate-400 text-xs">
        No Program Educational Objectives (PEOs) defined for this regulation yet.
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Educational Explainer */}
      <div className="p-5 rounded-3xl bg-gradient-to-r from-emerald-950/40 via-teal-950/40 to-indigo-950/40 border border-slate-800 text-xs text-slate-300 space-y-2">
        <div className="flex items-center gap-2 font-bold text-sm text-white">
          <span>🎓</span>
          <h3>Program Educational Objectives (PEO) Attainment Engine</h3>
        </div>
        <p className="leading-relaxed text-slate-400">
          Evaluates graduate career accomplishments (3–5 years post-graduation) by blending direct PO rollup levels ({dPct}%) with long-term Alumni & Employer Likert survey feedback ({iPct}%).
        </p>
      </div>

      <div className="glass-panel p-6 rounded-3xl border border-slate-800 shadow-xl space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-slate-800/80 pb-3">
          <h2 className="text-base font-extrabold text-white flex items-center gap-2">
            <span>🏆</span> PEO Attainment Breakdown
          </h2>
          <div className="flex items-center gap-2 text-[11px] font-mono">
            <span className="px-2.5 py-1 rounded-lg bg-blue-500/15 border border-blue-500/30 text-blue-300 font-bold">
              PO Rollup ({dPct}%)
            </span>
            <span className="px-2.5 py-1 rounded-lg bg-purple-500/15 border border-purple-500/30 text-purple-300 font-bold">
              Alumni/Employer Feedback ({iPct}%)
            </span>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-xs text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-800 text-slate-400 font-bold uppercase tracking-wider">
                <th className="py-3 px-4">PEO Code</th>
                <th className="py-3 px-4 max-w-xs">Objective Statement</th>
                <th className="py-3 px-4 text-blue-400">Direct PO Level ({dPct}%)</th>
                <th className="py-3 px-4 text-purple-400">Alumni/Employer Survey ({iPct}%)</th>
                <th className="py-3 px-4 text-emerald-400">Combined Unified Score</th>
                <th className="py-3 px-4 text-slate-400">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/40">
              {data.peos.map((peo) => {
                const combined = peo.combined_level;
                const hasCombined = combined !== null && combined !== undefined;
                const isMet = hasCombined && combined >= 2.0;

                return (
                  <tr key={peo.peo_id} className="hover:bg-slate-800/30 transition-colors">
                    <td className="py-3.5 px-4 font-mono font-extrabold text-white">{peo.code}</td>
                    <td className="py-3.5 px-4 text-slate-300 max-w-xs leading-relaxed">
                      {peo.statement}
                    </td>
                    <td className="py-3.5 px-4 font-mono font-bold text-blue-300">
                      {fmt(peo.direct_level)} / 3.00
                    </td>
                    <td className="py-3.5 px-4 font-mono font-bold text-purple-300">
                      {fmt(peo.indirect_level)} {peo.response_count ? `(${peo.response_count} responses)` : ""}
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
      </div>
    </div>
  );
}
