"use client";

interface CORow {
  co_code: string;
  statement: string;
  target_level: number;
  attained_level: number;
}

interface OutcomeRow {
  code: string;
  statement: string;
  attained_level: number;
}

interface AnalyticsDashboardProps {
  coAttainments?: CORow[];
  poAttainments?: OutcomeRow[];
  targetLevel?: number;
  passPercentage?: number;
  gapCount?: number;
}

export function AnalyticsDashboard({
  coAttainments = [
    { co_code: "CO1", statement: "Apply programming concepts", target_level: 2.0, attained_level: 2.5 },
    { co_code: "CO2", statement: "Analyze data structures", target_level: 2.0, attained_level: 1.2 },
    { co_code: "CO3", statement: "Design database schemas", target_level: 2.0, attained_level: 2.2 },
    { co_code: "CO4", statement: "Develop web applications", target_level: 2.0, attained_level: 2.8 },
  ],
  poAttainments = [
    { code: "PO1", statement: "Engineering Knowledge", attained_level: 2.4 },
    { code: "PO2", statement: "Problem Analysis", attained_level: 1.8 },
    { code: "PO3", statement: "Design / Development", attained_level: 2.1 },
    { code: "PO4", statement: "Modern Tool Usage", attained_level: 2.6 },
  ],
  targetLevel = 2.0,
  passPercentage = 84.5,
  gapCount = 1,
}: AnalyticsDashboardProps) {
  const maxLevel = 3.0;

  return (
    <div className="space-y-6">
      {/* Metric Cards Row */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
        <div className="glass-card p-5 rounded-2xl border border-slate-200 flex items-center justify-between">
          <div>
            <p className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider">Pass Percentage</p>
            <h3 className="text-2xl font-extrabold text-[#198754] mt-1">{passPercentage}%</h3>
            <p className="text-[10px] text-slate-500 mt-1">Cohort Clearing Threshold</p>
          </div>
          <div className="w-10 h-10 rounded-xl bg-[#198754]/10 border border-[#198754]/30 text-[#198754] flex items-center justify-center font-bold text-lg">
            ✓
          </div>
        </div>

        <div className="glass-card p-5 rounded-2xl border border-slate-200 flex items-center justify-between">
          <div>
            <p className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider">Target Level</p>
            <h3 className="text-2xl font-extrabold text-[#0D6EFD] mt-1">{targetLevel.toFixed(1)} / 3.0</h3>
            <p className="text-[10px] text-slate-500 mt-1">Regulation Benchmark</p>
          </div>
          <div className="w-10 h-10 rounded-xl bg-[#0D6EFD]/10 border border-blue-500/20 text-[#0D6EFD] flex items-center justify-center font-bold text-lg">
            🎯
          </div>
        </div>

        <div className="glass-card p-5 rounded-2xl border border-slate-200 flex items-center justify-between">
          <div>
            <p className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider">Attainment Gaps</p>
            <h3 className={`text-2xl font-extrabold mt-1 ${gapCount > 0 ? "text-[#DC3545]" : "text-[#198754]"}`}>
              {gapCount} {gapCount === 1 ? "CO Gap" : "CO Gaps"}
            </h3>
            <p className="text-[10px] text-slate-500 mt-1">Below Target Threshold</p>
          </div>
          <div className="w-10 h-10 rounded-xl bg-[#DC3545]/10 border border-[#DC3545]/30 text-[#DC3545] flex items-center justify-center font-bold text-lg">
            ⚠️
          </div>
        </div>

        <div className="glass-card p-5 rounded-2xl border border-slate-200 flex items-center justify-between">
          <div>
            <p className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider">CQI Status</p>
            <h3 className="text-2xl font-extrabold text-[#423A8E] mt-1">Active</h3>
            <p className="text-[10px] text-slate-500 mt-1">AI Remediation Engaged</p>
          </div>
          <div className="w-10 h-10 rounded-xl bg-[#423A8E]/10 border border-[#423A8E]/30 text-[#423A8E] flex items-center justify-center font-bold text-lg">
            🤖
          </div>
        </div>
      </div>

      {/* Visual Attainment Bar Charts */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* CO Attainment Visual Chart */}
        <div className="glass-panel p-6 rounded-3xl border border-slate-200 space-y-4">
          <div className="flex items-center justify-between border-b border-slate-200 pb-3">
            <div>
              <h3 className="text-sm font-bold text-[#1e2432]">Course Outcome (CO) Attainment Bar Chart</h3>
              <p className="text-[11px] text-slate-500">Target Level: {targetLevel.toFixed(1)}</p>
            </div>
            <span className="text-[10px] font-semibold text-[#0D6EFD] bg-[#0D6EFD]/10 px-2.5 py-1 rounded-full border border-blue-500/20">
              Direct Blend
            </span>
          </div>

          <div className="space-y-4 pt-2">
            {coAttainments.map((co) => {
              const pct = Math.min((co.attained_level / maxLevel) * 100, 100);
              const targetPct = (co.target_level / maxLevel) * 100;
              const isMet = co.attained_level >= co.target_level;

              return (
                <div key={co.co_code} className="space-y-1.5">
                  <div className="flex justify-between text-xs font-semibold">
                    <span className="text-[#1e2432] flex items-center gap-2">
                      <span className="font-mono text-[#423A8E] font-bold">{co.co_code}</span>
                      <span className="text-slate-500 text-[11px] truncate max-w-[200px]">{co.statement}</span>
                    </span>
                    <span className={isMet ? "text-[#198754]" : "text-[#DC3545] font-bold"}>
                      L{co.attained_level.toFixed(2)} / L{co.target_level.toFixed(1)} {isMet ? "✓" : "⚠️ Gap"}
                    </span>
                  </div>

                  <div className="relative w-full h-4 bg-slate-50 rounded-full overflow-hidden border border-slate-200">
                    {/* Target Line Indicator */}
                    <div
                      className="absolute top-0 bottom-0 w-0.5 bg-blue-400 z-10 shadow-[0_0_8px_#60a5fa]"
                      style={{ left: `${targetPct}%` }}
                      title={`Target Level: ${co.target_level}`}
                    ></div>

                    {/* Attained Fill Bar */}
                    <div
                      className={`h-full rounded-full transition-all duration-500 ${
                        isMet
                          ? "bg-gradient-to-r from-blue-600 via-indigo-500 to-emerald-500 shadow-md shadow-emerald-500/20"
                          : "bg-gradient-to-r from-rose-600 to-amber-500 shadow-md shadow-rose-500/20"
                      }`}
                      style={{ width: `${pct}%` }}
                    ></div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* PO Rollup Visual Chart */}
        <div className="glass-panel p-6 rounded-3xl border border-slate-200 space-y-4">
          <div className="flex items-center justify-between border-b border-slate-200 pb-3">
            <div>
              <h3 className="text-sm font-bold text-[#1e2432]">Program Outcome (PO) Rollup Chart</h3>
              <p className="text-[11px] text-slate-500">Weighted Matrix Rollup (L0 - L3)</p>
            </div>
            <span className="text-[10px] font-semibold text-[#423A8E] bg-[#423A8E]/10 px-2.5 py-1 rounded-full border border-[#423A8E]/30">
              PO Rollup
            </span>
          </div>

          <div className="space-y-4 pt-2">
            {poAttainments.map((po) => {
              const pct = Math.min((po.attained_level / maxLevel) * 100, 100);

              return (
                <div key={po.code} className="space-y-1.5">
                  <div className="flex justify-between text-xs font-semibold">
                    <span className="text-[#1e2432] flex items-center gap-2">
                      <span className="font-mono text-[#008e90] font-bold">{po.code}</span>
                      <span className="text-slate-500 text-[11px] truncate max-w-[200px]">{po.statement}</span>
                    </span>
                    <span className="text-[#008e90] font-bold">L{po.attained_level.toFixed(2)}</span>
                  </div>

                  <div className="w-full h-4 bg-slate-50 rounded-full overflow-hidden border border-slate-200">
                    <div
                      className="h-full rounded-full bg-gradient-to-r from-indigo-600 via-purple-600 to-cyan-500 transition-all duration-500 shadow-md shadow-purple-600/20"
                      style={{ width: `${pct}%` }}
                    ></div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}
