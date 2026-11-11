"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { api } from "@/lib/api";

type Program = {
  id: number;
  name: string;
  code: string;
  level: string;
  degree: string | null;
  department_id: number;
};

type Regulation = {
  id: number;
  code: string;
  start_year: number;
  end_year?: number | null;
  program_id: number;
};

export default function GlobalOutcomesHubPage() {
  const [programs, setPrograms] = useState<Program[]>([]);
  const [regulations, setRegulations] = useState<Regulation[]>([]);
  const [selectedLevel, setSelectedLevel] = useState<"ALL" | "UG" | "PG">("ALL");
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    async function loadData() {
      try {
        const [progRes, regRes] = await Promise.all([
          api.listPrograms(1, 100).catch(() => []),
          api.listRegulations(1, 100).catch(() => []),
        ]);
        const progList = Array.isArray(progRes) ? progRes : ((progRes as any)?.items || []);
        const regList = Array.isArray(regRes) ? regRes : ((regRes as any)?.items || []);
        setPrograms(progList);
        setRegulations(regList);
      } catch (err) {
        console.error("Failed to load outcomes hub", err);
      } finally {
        setLoading(false);
      }
    }
    loadData();
  }, []);

  const filteredPrograms = programs.filter((p) => {
    if (selectedLevel === "ALL") return true;
    return p.level?.toUpperCase() === selectedLevel;
  });

  return (
    <div className="space-y-8 max-w-7xl mx-auto text-slate-800 bg-[#f4f6fa] min-h-screen p-6 md:p-10">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-slate-200 pb-6">
        <div>
          <div className="flex items-center gap-2 text-xs font-semibold text-[#423A8E] mb-2">
            <span>OBE Implementation Lifecycle</span>
            <span>•</span>
            <span>Step 2: Educational Objectives & Outcomes</span>
          </div>
          <h1 className="text-3xl font-extrabold tracking-tight text-[#1e2432] flex items-center gap-3">
            <span>🎯</span> Outcomes & Educational Objectives Hub
          </h1>
          <p className="text-xs text-slate-500 mt-1 max-w-2xl">
            Configure Programme Educational Objectives (PEOs), Programme Outcomes (POs), and Programme Specific Outcomes
            (PSOs) distinct for Undergraduate (UG) and Postgraduate (PG) curricula.
          </p>
        </div>

        {/* Level Filters */}
        <div className="flex items-center bg-slate-50 border border-slate-200 p-1 rounded-xl">
          {(["ALL", "UG", "PG"] as const).map((lvl) => (
            <button
              key={lvl}
              onClick={() => setSelectedLevel(lvl)}
              className={`px-4 py-1.5 rounded-lg text-xs font-bold transition-all ${
                selectedLevel === lvl
                  ? "bg-[#423A8E] text-white shadow"
                  : "text-slate-500 hover:text-slate-800"
              }`}
            >
              {lvl === "ALL" ? "All Programs" : lvl === "UG" ? "Undergraduate (UG)" : "Postgraduate (PG)"}
            </button>
          ))}
        </div>
      </div>

      {/* NBA Cascade Banner */}
      <div className="glass-panel p-5 rounded-2xl border border-[#423A8E]/30 bg-[#423A8E]/10 flex flex-col md:flex-row items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2 font-bold text-xs text-[#423A8E]">
            <span>✨</span>
            <span>Accreditation Framework Compliance</span>
          </div>
          <p className="text-xs text-slate-700 leading-relaxed">
            Vision &amp; Mission → <strong>PEOs (3–5 years post-grad)</strong> → <strong>POs (Graduation attributes)</strong> →{" "}
            <strong>PSOs (Branch specific)</strong> → <strong>COs (Course level)</strong> → Attainment &amp; CQI.
          </p>
        </div>
        <Link
          href="/org"
          className="px-4 py-2 rounded-xl text-xs font-bold bg-slate-50 border border-slate-200 hover:bg-slate-100 text-slate-800 shrink-0 transition-all"
        >
          View Vision &amp; Mission ➔
        </Link>
      </div>

      {/* Program & Regulations Grid */}
      {loading ? (
        <div className="p-12 text-center text-xs text-slate-500">Loading academic programs and regulations...</div>
      ) : filteredPrograms.length === 0 ? (
        <div className="glass-panel p-10 rounded-3xl border border-slate-200 text-center space-y-3">
          <p className="text-sm font-semibold text-slate-500">No programs found for selected filter.</p>
          <Link
            href="/org"
            className="inline-block px-4 py-2 rounded-xl text-xs font-bold bg-[#423A8E] hover:bg-[#352e75] text-white"
          >
            Create Program in Org Structure
          </Link>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          {filteredPrograms.map((prog) => {
            const isPG = prog.level?.toUpperCase() === "PG";
            const progRegs = regulations.filter((r) => r.program_id === prog.id);

            return (
              <div
                key={prog.id}
                className="glass-panel p-6 rounded-3xl border border-slate-200 hover:border-slate-300 transition-all flex flex-col justify-between space-y-5 group"
              >
                <div className="space-y-3">
                  <div className="flex items-center justify-between">
                    <span
                      className={`px-3 py-1 rounded-full text-[10px] font-black uppercase tracking-wider ${
                        isPG
                          ? "bg-[#423A8E]/10 text-[#423A8E] border border-[#423A8E]/30"
                          : "bg-[#0D6EFD]/10 text-[#0D6EFD] border border-[#0D6EFD]/30"
                      }`}
                    >
                      {isPG ? "Postgraduate (PG)" : "Undergraduate (UG)"}
                    </span>

                    {prog.degree && (
                      <span className="text-xs font-mono font-bold text-slate-500">
                        {prog.degree}
                      </span>
                    )}
                  </div>

                  <div>
                    <h3 className="text-lg font-bold text-[#1e2432] group-hover:text-[#423A8E] transition-colors">
                      {prog.name}
                    </h3>
                    <p className="text-xs text-slate-500 font-mono mt-0.5">{prog.code}</p>
                  </div>
                </div>

                <div className="space-y-3 pt-3 border-t border-slate-200">
                  <h4 className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                    Academic Regulations ({progRegs.length})
                  </h4>

                  {progRegs.length === 0 ? (
                    <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 text-xs text-slate-500 flex items-center justify-between">
                      <span>No active regulation</span>
                      <Link href="/org" className="text-[#423A8E] hover:underline font-semibold">
                        + Add in Org
                      </Link>
                    </div>
                  ) : (
                    <div className="space-y-2">
                      {progRegs.map((reg) => (
                        <div
                          key={reg.id}
                          className="p-3.5 rounded-xl bg-white border border-slate-200 flex items-center justify-between"
                        >
                          <div>
                            <span className="font-mono font-black text-xs text-[#423A8E]">{reg.code}</span>
                            <span className="text-[11px] text-slate-500 ml-2">
                              ({reg.start_year} – {reg.end_year ?? "Present"})
                            </span>
                          </div>

                          <Link
                            href={`/regulations/${reg.id}/outcomes`}
                            className="px-3.5 py-1.5 rounded-lg text-xs font-bold bg-[#423A8E]/10 text-[#423A8E] border border-[#423A8E]/30 hover:bg-[#423A8E] hover:text-white transition-all flex items-center gap-1.5"
                          >
                            <span>Configure Outcomes</span>
                            <span>➔</span>
                          </Link>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
