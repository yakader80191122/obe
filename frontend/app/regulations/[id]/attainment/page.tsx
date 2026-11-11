"use client";
import { use, useCallback, useEffect, useState } from "react";
import { PoAttainmentView, type PoAttainment, type PoRow } from "@/components/PoAttainmentView";
import { PeoAttainmentView, type PeoAttainmentData } from "@/components/PeoAttainmentView";
import { AttainmentTrendChart, type SnapshotItem } from "@/components/AttainmentTrendChart";
import { FormulaConfigPanel } from "@/components/FormulaConfigPanel";
import { api } from "@/lib/api";

export default function PoAttainmentPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const regId = Number(id);
  const [activeTab, setActiveTab] = useState<"po" | "peo" | "trends" | "config">("po");

  const [poData, setPoData] = useState<PoAttainment | null>(null);
  const [peoData, setPeoData] = useState<PeoAttainmentData | null>(null);
  const [snapshots, setSnapshots] = useState<SnapshotItem[]>([]);

  const [directWeight, setDirectWeight] = useState(0.8);
  const [indirectWeight, setIndirectWeight] = useState(0.2);
  const [targetLevel, setTargetLevel] = useState(2.0);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  const fetchPoData = useCallback(async (): Promise<PoAttainment> => {
    const [directData, indirectPos, cfg] = await Promise.all([
      api.getPoAttainment(regId),
      api.getRegulationIndirectPOAttainment(regId).catch(() => []),
      api.getAttainmentConfig(regId).catch(() => null),
    ]);

    const dW = cfg?.po_direct_weight ?? 0.8;
    const iW = cfg?.po_indirect_weight ?? 0.2;
    setDirectWeight(dW);
    setIndirectWeight(iW);
    setTargetLevel(cfg?.target_level ?? 2.0);

    const indirectMap: Record<number, any> = {};
    if (Array.isArray(indirectPos)) {
      indirectPos.forEach((item: any) => {
        indirectMap[item.po_id] = item;
      });
    }

    const mergedPos: PoRow[] = (directData.pos || []).map((p: any) => {
      const ind = indirectMap[p.id];
      return {
        ...p,
        direct_level: p.level,
        indirect_level: ind?.indirect_level ?? null,
        combined_level: ind?.combined_level ?? p.level,
        response_count: ind?.response_count ?? 0,
      };
    });

    const mergedPsos: PoRow[] = (directData.psos || []).map((p: any) => {
      const ind = indirectMap[p.id];
      return {
        ...p,
        direct_level: p.level,
        indirect_level: ind?.indirect_level ?? null,
        combined_level: ind?.combined_level ?? p.level,
        response_count: ind?.response_count ?? 0,
      };
    });

    return { pos: mergedPos, psos: mergedPsos };
  }, [regId]);

  const loadAll = useCallback(async () => {
    setLoading(true);
    try {
      const poRes = await fetchPoData();
      setPoData(poRes);

      const peoRes = await api.getPeoAttainment(regId).catch(() => null);
      if (peoRes) setPeoData(peoRes);

      const snapRes = await api.listAttainmentSnapshots(regId).catch(() => []);
      setSnapshots(snapRes);

      setError(null);
    } catch (e: any) {
      setError(String(e));
    } finally {
      setLoading(false);
    }
  }, [regId, fetchPoData]);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  if (error)
    return (
      <main className="p-8 max-w-4xl mx-auto text-[#DC3545] font-bold bg-[#DC3545]/10 border border-[#DC3545]/35 rounded-3xl">
        Failed to load attainment data: {error}
      </main>
    );

  if (loading && !poData)
    return (
      <main className="p-8 max-w-4xl mx-auto text-slate-500 animate-pulse font-mono text-xs">
        Computing Direct & Indirect Outcome Attainment...
      </main>
    );

  return (
    <main className="p-6 md:p-10 max-w-5xl mx-auto space-y-6">
      <header className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 glass-panel p-6 rounded-3xl border border-slate-200 shadow-2xl">
        <div>
          <h1 className="text-2xl font-black text-[#1e2432] tracking-tight flex items-center gap-2">
            🏆 Regulation Attainment & YoY Trend Suite
          </h1>
          <p className="text-xs text-slate-500 mt-1">
            Integrated Direct & Indirect Attainment for PO, PSO & PEO Outcomes with Historical Batch Snapshots
          </p>
        </div>
      </header>

      {/* Main Tab Navigation */}
      <div className="flex items-center gap-2 border-b border-slate-200 pb-3">
        <button
          onClick={() => setActiveTab("po")}
          className={`px-5 py-2.5 rounded-2xl text-xs font-bold transition-all cursor-pointer ${
            activeTab === "po"
              ? "bg-gradient-to-r from-blue-600 to-indigo-600 text-white shadow-lg shadow-blue-500/20"
              : "bg-slate-50 text-slate-500 hover:text-[#1e2432] border border-slate-200"
          }`}
        >
          🎯 PO & PSO Attainment
        </button>

        <button
          onClick={() => setActiveTab("peo")}
          className={`px-5 py-2.5 rounded-2xl text-xs font-bold transition-all cursor-pointer ${
            activeTab === "peo"
              ? "bg-gradient-to-r from-emerald-600 to-teal-600 text-white shadow-lg shadow-emerald-500/20"
              : "bg-slate-50 text-slate-500 hover:text-[#1e2432] border border-slate-200"
          }`}
        >
          🎓 PEO Attainment Engine
        </button>

        <button
          onClick={() => setActiveTab("trends")}
          className={`px-5 py-2.5 rounded-2xl text-xs font-bold transition-all cursor-pointer ${
            activeTab === "trends"
              ? "bg-gradient-to-r from-purple-600 to-indigo-600 text-white shadow-lg shadow-purple-500/20"
              : "bg-slate-50 text-slate-500 hover:text-[#1e2432] border border-slate-200"
          }`}
        >
          📈 Historical YoY Trends &amp; Snapshots
        </button>

        <button
          onClick={() => setActiveTab("config")}
          className={`px-5 py-2.5 rounded-2xl text-xs font-bold transition-all cursor-pointer ${
            activeTab === "config"
              ? "bg-[#423A8E] text-white shadow-lg"
              : "bg-slate-50 text-slate-500 hover:text-[#1e2432] border border-slate-200"
          }`}
        >
          ⚙️ Configure Formulas
        </button>
      </div>

      {/* Tab Contents */}
      {activeTab === "po" && poData && (
        <PoAttainmentView
          data={poData}
          directWeight={directWeight}
          indirectWeight={indirectWeight}
          targetLevel={targetLevel}
        />
      )}

      {activeTab === "peo" && peoData && (
        <PeoAttainmentView data={peoData} targetLevel={targetLevel} />
      )}

      {activeTab === "trends" && (
        <AttainmentTrendChart
          regulationId={regId}
          snapshots={snapshots}
          onRefresh={loadAll}
        />
      )}

      {activeTab === "config" && (
        <FormulaConfigPanel
          regulationId={regId}
          onSaved={() => {
            loadAll();
          }}
        />
      )}
    </main>
  );
}
