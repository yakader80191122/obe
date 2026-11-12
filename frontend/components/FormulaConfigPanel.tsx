"use client";

import { useCallback, useEffect, useState } from "react";
import { api } from "@/lib/api";

export type FormulaConfigValues = {
  target_pct: number;
  method: "band" | "average";
  direct_scale: "discrete" | "continuous";
  l1_min: number;
  l2_min: number;
  l3_min: number;
  target_level: number;
  internal_weight: number;
  external_weight: number;
  direct_weight: number;
  indirect_weight: number;
  po_formula: "weighted_avg" | "nba_scaled" | "simple_avg" | "credit_weighted";
  po_direct_weight: number;
  po_indirect_weight: number;
  indirect_method: "band_mean" | "linear_mean" | "threshold_pct_band";
  indirect_likert_max: number;
  indirect_min_rating: number;
};

export const DEFAULT_FORMULA_CONFIG: FormulaConfigValues = {
  target_pct: 60,
  method: "band",
  direct_scale: "discrete",
  l1_min: 50,
  l2_min: 60,
  l3_min: 70,
  target_level: 2.0,
  internal_weight: 0.2,
  external_weight: 0.8,
  direct_weight: 1.0,
  indirect_weight: 0.0,
  po_formula: "weighted_avg",
  po_direct_weight: 0.8,
  po_indirect_weight: 0.2,
  indirect_method: "band_mean",
  indirect_likert_max: 5,
  indirect_min_rating: 4,
};

type FormulaPreset = {
  key: string;
  label: string;
  description: string;
  config: FormulaConfigValues;
};

type RegulationOption = {
  id: number;
  code: string;
  year?: number;
};

export function FormulaConfigPanel({
  regulationId,
  regulations,
  onRegulationChange,
  onSaved,
}: {
  regulationId: number | null;
  regulations?: RegulationOption[];
  onRegulationChange?: (regId: number) => void;
  onSaved?: (saved: FormulaConfigValues) => void;
}) {
  const [cfg, setCfg] = useState<FormulaConfigValues>(DEFAULT_FORMULA_CONFIG);
  const [configSource, setConfigSource] = useState<"regulation_override" | "college_default" | "system_default">("system_default");
  const [presets, setPresets] = useState<FormulaPreset[]>([]);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [canEdit, setCanEdit] = useState(true);
  const [toast, setToast] = useState("");
  const [error, setError] = useState("");

  const loadConfig = useCallback(async () => {
    if (!regulationId) return;
    setLoading(true);
    setError("");
    try {
      const [loadedCfg, loadedPresets, me] = await Promise.all([
        api.getAttainmentConfig(regulationId),
        api.getAttainmentFormulaPresets().catch(() => []),
        api.me().catch(() => null),
      ]);
      setCfg({ ...DEFAULT_FORMULA_CONFIG, ...loadedCfg });
      setConfigSource(loadedCfg?.config_source || "system_default");
      setPresets(Array.isArray(loadedPresets) ? loadedPresets : []);
      if (me?.role && me.role.toLowerCase() !== "iqac" && me.role.toLowerCase() !== "super_admin") {
        setCanEdit(false);
      } else {
        setCanEdit(true);
      }
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Failed to load formula configuration");
    } finally {
      setLoading(false);
    }
  }, [regulationId]);

  useEffect(() => {
    loadConfig();
  }, [loadConfig]);

  function validateConfig(): boolean {
    if (cfg.l1_min > cfg.l2_min || cfg.l2_min > cfg.l3_min) {
      setError("Band thresholds must satisfy Level 1 Min <= Level 2 Min <= Level 3 Min.");
      return false;
    }
    if (cfg.internal_weight + cfg.external_weight <= 0) {
      setError("Internal + External weight must be greater than 0.");
      return false;
    }
    if (cfg.po_direct_weight + cfg.po_indirect_weight <= 0) {
      setError("Direct + Indirect weight must be greater than 0.");
      return false;
    }
    if (cfg.indirect_min_rating > cfg.indirect_likert_max) {
      setError("Minimum positive rating cannot exceed Likert scale max.");
      return false;
    }
    return true;
  }

  function cleanPayload(): Record<string, unknown> {
    const rest: Record<string, unknown> = { ...cfg };
    delete rest.config_source;
    delete rest.regulation_id;
    return rest;
  }

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    if (!regulationId) return;
    setError("");
    setToast("");
    if (!validateConfig()) return;

    setSaving(true);
    try {
      const saved = await api.saveAttainmentConfig(regulationId, cleanPayload());
      const merged = { ...DEFAULT_FORMULA_CONFIG, ...saved };
      setCfg(merged);
      setConfigSource(saved?.config_source || "regulation_override");
      setToast("Attainment formulas saved for this regulation! All CO, PO/PSO & PEO calculations updated.");
      onSaved?.(merged);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Only IQAC can update formula configurations");
    } finally {
      setSaving(false);
    }
  }

  async function handleSaveCollegeDefault() {
    if (!api.saveDefaultAttainmentConfig) return;
    setError("");
    setToast("");
    if (!validateConfig()) return;

    setSaving(true);
    try {
      await api.saveDefaultAttainmentConfig(cleanPayload());
      await loadConfig();
      setToast(
        "Saved as College Default! Every uncustomized regulation on this campus now inherits this formula."
      );
      onSaved?.(cfg);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Only IQAC can update college default formulas");
    } finally {
      setSaving(false);
    }
  }

  async function handleRevertToCollegeDefault() {
    if (!regulationId || !api.deleteAttainmentConfigOverride) return;
    setError("");
    setToast("");
    setSaving(true);
    try {
      const inherited = await api.deleteAttainmentConfigOverride(regulationId);
      const merged = { ...DEFAULT_FORMULA_CONFIG, ...inherited };
      setCfg(merged);
      setConfigSource(inherited?.config_source || "college_default");
      setToast("Removed per-regulation override — now inheriting College Default formula.");
      onSaved?.(merged);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Failed to revert to college default");
    } finally {
      setSaving(false);
    }
  }

  function applyPreset(p: FormulaPreset) {
    setCfg({ ...DEFAULT_FORMULA_CONFIG, ...p.config });
    setToast(`Loaded preset "${p.label}" — click Save Formula Settings to apply.`);
  }

  function handleResetDefault() {
    setCfg({ ...DEFAULT_FORMULA_CONFIG });
    setToast("Reset fields to Standard NBA Default — click Save Formula Settings to apply.");
  }

  if (!regulationId) {
    return (
      <div className="glass-panel p-8 rounded-3xl border border-slate-200 text-center text-xs text-slate-500">
        Create a Regulation in Org Structure first to configure calculation formulas.
      </div>
    );
  }

  const cieTotal = cfg.internal_weight + cfg.external_weight;
  const ciePct = cieTotal > 0 ? Math.round((cfg.internal_weight / cieTotal) * 100) : 0;
  const seePct = cieTotal > 0 ? 100 - ciePct : 0;
  const poBlendTotal = cfg.po_direct_weight + cfg.po_indirect_weight;
  const poDirectPct = poBlendTotal > 0 ? Math.round((cfg.po_direct_weight / poBlendTotal) * 100) : 0;
  const poIndirectPct = poBlendTotal > 0 ? 100 - poDirectPct : 0;

  // Live worked example for 65% cohort result
  const samplePct = 65;
  const sampleDirectScore =
    cfg.direct_scale === "continuous"
      ? ((3.0 * samplePct) / 100).toFixed(2)
      : samplePct >= cfg.l3_min
      ? "3.00"
      : samplePct >= cfg.l2_min
      ? "2.00"
      : samplePct >= cfg.l1_min
      ? "1.00"
      : "0.00";

  return (
    <form onSubmit={handleSave} className="space-y-6">
      {/* Header & Regulation Picker */}
      <div className="glass-panel p-6 rounded-3xl border border-slate-200 space-y-4">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-slate-200 pb-4">
          <div>
            <h2 className="text-lg font-extrabold text-[#1e2432] flex flex-wrap items-center gap-2">
              <span>⚙️</span> Dynamic Attainment Formula Configurator
              <span
                className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold border ${
                  configSource === "regulation_override"
                    ? "bg-amber-500/15 text-amber-800 border-amber-500/30"
                    : configSource === "college_default"
                    ? "bg-emerald-500/15 text-emerald-800 border-emerald-500/30"
                    : "bg-slate-100 text-slate-600 border-slate-300"
                }`}
              >
                {configSource === "regulation_override"
                  ? "Custom Override (Only This Regulation)"
                  : configSource === "college_default"
                  ? "Inheriting College Default"
                  : "Standard System Default"}
              </span>
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Use one shared formula via College Default, or customize specific regulations/batches independently without affecting other streams.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            {regulations && regulations.length > 0 && onRegulationChange && (
              <select
                aria-label="Select Regulation"
                value={regulationId}
                onChange={(e) => onRegulationChange(Number(e.target.value))}
                className="px-3 py-2 rounded-xl bg-slate-50 border border-slate-300 text-xs font-bold text-[#1e2432] focus:border-[#423A8E] focus:outline-none"
              >
                {regulations.map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.code} {r.year ? `(${r.year})` : ""}
                  </option>
                ))}
              </select>
            )}

            <button
              type="button"
              disabled={!canEdit}
              onClick={handleResetDefault}
              className="px-3.5 py-2 rounded-xl text-xs font-bold bg-slate-100 hover:bg-slate-200 text-slate-700 border border-slate-300 disabled:opacity-50"
            >
              ↺ Reset to Default Formulas
            </button>
          </div>
        </div>

        {!canEdit && (
          <div className="p-3 rounded-xl bg-amber-500/15 border border-amber-500/30 text-amber-800 text-xs font-semibold">
            Read-only mode: Only IQAC / Principal accounts can edit regulation calculation formulas.
          </div>
        )}

        {error && (
          <div className="p-3 rounded-xl bg-[#DC3545]/10 border border-[#DC3545]/30 text-[#DC3545] text-xs font-bold">
            {error}
          </div>
        )}
        {toast && (
          <div className="p-3 rounded-xl bg-[#198754]/10 border border-[#198754]/30 text-[#198754] text-xs font-bold">
            ✓ {toast}
          </div>
        )}

        {/* Quick Formula Presets */}
        {presets.length > 0 && (
          <div className="space-y-2">
            <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-500">
              1-Click College Formula Presets
            </label>
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-2.5">
              {presets.map((p) => (
                <button
                  key={p.key}
                  type="button"
                  disabled={!canEdit}
                  onClick={() => applyPreset(p)}
                  className="p-3 rounded-2xl bg-slate-50 hover:bg-[#423A8E]/10 border border-slate-200 hover:border-[#423A8E]/35 text-left transition-all cursor-pointer disabled:opacity-50"
                >
                  <p className="text-xs font-extrabold text-[#423A8E]">{p.label}</p>
                  <p className="text-[10px] text-slate-500 mt-1 line-clamp-2">{p.description}</p>
                </button>
              ))}
            </div>
          </div>
        )}
      </div>

      {loading ? (
        <div className="glass-panel p-8 rounded-3xl border border-slate-200 text-center text-xs text-slate-500">
          Loading regulation formula settings...
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {/* Card 1: Direct CO Formula & Pass Thresholds */}
          <div className="glass-panel p-6 rounded-3xl border border-slate-200 space-y-4">
            <div className="flex items-center justify-between border-b border-slate-200 pb-3">
              <h3 className="text-sm font-extrabold text-[#1e2432] flex items-center gap-2">
                <span>🎯</span> 1. Direct CO Attainment Formula
              </h3>
              <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-[#198754]/10 text-[#198754]">
                Example 65% ➔ {sampleDirectScore}/3.00
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              <div>
                <label className="block font-bold text-slate-700 mb-1">Student Metric Formula</label>
                <select
                  disabled={!canEdit}
                  value={cfg.method}
                  onChange={(e) => setCfg((c) => ({ ...c, method: e.target.value as "band" | "average" }))}
                  className="w-full px-3 py-2 rounded-xl bg-slate-50 border border-slate-300 font-semibold text-[#1e2432]"
                >
                  <option value="band">% Students Clearing Target Mark (Default)</option>
                  <option value="average">Class Mean Percentage (%)</option>
                </select>
              </div>

              <div>
                <label className="block font-bold text-slate-700 mb-1">Output Attainment Scale</label>
                <select
                  disabled={!canEdit}
                  value={cfg.direct_scale}
                  onChange={(e) =>
                    setCfg((c) => ({ ...c, direct_scale: e.target.value as "discrete" | "continuous" }))
                  }
                  className="w-full px-3 py-2 rounded-xl bg-slate-50 border border-slate-300 font-semibold text-[#1e2432]"
                >
                  <option value="discrete">Discrete Step Levels 0 / 1 / 2 / 3 (Default)</option>
                  <option value="continuous">Continuous Linear (metric% / 100 × 3.00)</option>
                </select>
              </div>

              <div>
                <label className="block font-bold text-slate-700 mb-1">Student Target Mark (%)</label>
                <input
                  type="number"
                  min={0}
                  max={100}
                  step="any"
                  disabled={!canEdit || cfg.method === "average"}
                  value={cfg.target_pct}
                  onChange={(e) => setCfg((c) => ({ ...c, target_pct: Number(e.target.value) }))}
                  className="w-full px-3 py-2 rounded-xl bg-slate-50 border border-slate-300 font-mono font-bold text-[#1e2432] disabled:opacity-60"
                />
                <p className="text-[10px] text-slate-500 mt-1">Min % of question/group max to pass a CO.</p>
              </div>

              <div>
                <label className="block font-bold text-slate-700 mb-1">Institutional Target Level (0–3)</label>
                <input
                  type="number"
                  min={0}
                  max={3}
                  step="any"
                  disabled={!canEdit}
                  value={cfg.target_level}
                  onChange={(e) => setCfg((c) => ({ ...c, target_level: Number(e.target.value) }))}
                  className="w-full px-3 py-2 rounded-xl bg-slate-50 border border-slate-300 font-mono font-bold text-[#423A8E]"
                />
                <p className="text-[10px] text-slate-500 mt-1">Threshold for Met vs CQI Gap Alert.</p>
              </div>
            </div>

            <div className="pt-2 border-t border-slate-200 space-y-2">
              <label className="block text-[11px] font-bold text-slate-600 uppercase tracking-wider">
                Attainment Band Cutoffs (used in Discrete Step Mode)
              </label>
              <div className="grid grid-cols-3 gap-2.5 text-xs">
                <div>
                  <label className="block font-semibold text-slate-500 mb-1">Level 1 Min %</label>
                  <input
                    type="number"
                    min={0}
                    max={100}
                    step="any"
                    disabled={!canEdit}
                    value={cfg.l1_min}
                    onChange={(e) => setCfg((c) => ({ ...c, l1_min: Number(e.target.value) }))}
                    className="w-full px-3 py-2 rounded-xl bg-slate-50 border border-slate-300 font-mono font-bold"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-500 mb-1">Level 2 Min %</label>
                  <input
                    type="number"
                    min={0}
                    max={100}
                    step="any"
                    disabled={!canEdit}
                    value={cfg.l2_min}
                    onChange={(e) => setCfg((c) => ({ ...c, l2_min: Number(e.target.value) }))}
                    className="w-full px-3 py-2 rounded-xl bg-slate-50 border border-slate-300 font-mono font-bold"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-500 mb-1">Level 3 Min %</label>
                  <input
                    type="number"
                    min={0}
                    max={100}
                    step="any"
                    disabled={!canEdit}
                    value={cfg.l3_min}
                    onChange={(e) => setCfg((c) => ({ ...c, l3_min: Number(e.target.value) }))}
                    className="w-full px-3 py-2 rounded-xl bg-slate-50 border border-slate-300 font-mono font-bold"
                  />
                </div>
              </div>
            </div>
          </div>

          {/* Card 2: CIE vs SEE Assessment Weights & PO Rollup */}
          <div className="glass-panel p-6 rounded-3xl border border-slate-200 space-y-4">
            <div className="flex items-center justify-between border-b border-slate-200 pb-3">
              <h3 className="text-sm font-extrabold text-[#1e2432] flex items-center gap-2">
                <span>⚖️</span> 2. CIE / SEE &amp; PO Rollup Formula
              </h3>
              <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-[#0D6EFD]/10 text-[#0D6EFD]">
                CIE {ciePct}% : SEE {seePct}%
              </span>
            </div>

            <div className="grid grid-cols-2 gap-3 text-xs">
              <div>
                <label className="block font-bold text-slate-700 mb-1">Internal (CIE + Assign) Weight</label>
                <input
                  type="number"
                  min={0}
                  step="any"
                  disabled={!canEdit}
                  value={cfg.internal_weight}
                  onChange={(e) => setCfg((c) => ({ ...c, internal_weight: Number(e.target.value) }))}
                  className="w-full px-3 py-2 rounded-xl bg-slate-50 border border-slate-300 font-mono font-bold"
                />
              </div>
              <div>
                <label className="block font-bold text-slate-700 mb-1">External (End-Sem SEE) Weight</label>
                <input
                  type="number"
                  min={0}
                  step="any"
                  disabled={!canEdit}
                  value={cfg.external_weight}
                  onChange={(e) => setCfg((c) => ({ ...c, external_weight: Number(e.target.value) }))}
                  className="w-full px-3 py-2 rounded-xl bg-slate-50 border border-slate-300 font-mono font-bold"
                />
              </div>
            </div>

            <div className="space-y-2 text-xs pt-2 border-t border-slate-200">
              <label className="block font-bold text-slate-700">CO ➔ PO / PSO Rollup Formula</label>
              <select
                disabled={!canEdit}
                value={cfg.po_formula}
                onChange={(e) =>
                  setCfg((c) => ({
                    ...c,
                    po_formula: e.target.value as "weighted_avg" | "nba_scaled" | "simple_avg" | "credit_weighted",
                  }))
                }
                className="w-full px-3 py-2 rounded-xl bg-slate-50 border border-slate-300 font-semibold text-[#1e2432]"
              >
                <option value="weighted_avg">Weighted Matrix Average: Σ(CO × w) / Σw (Default)</option>
                <option value="nba_scaled">NBA 3-Point Scaled Weight: Σ(CO × w / 3) / N_mapped</option>
                <option value="credit_weighted">Credit-Weighted Matrix: Σ(CO × w × Credits) / Σ(w × Credits)</option>
                <option value="simple_avg">Simple Mean of Mapped COs: Σ(CO) / N_mapped</option>
              </select>
              <p className="text-[10px] text-slate-500">
                Choose how CO-to-PO correlation weights (1, 2, 3) and course credits aggregate into Program Outcomes.
              </p>
            </div>
          </div>

          {/* Card 3: Indirect Survey Formula */}
          <div className="glass-panel p-6 rounded-3xl border border-slate-200 space-y-4">
            <div className="flex items-center justify-between border-b border-slate-200 pb-3">
              <h3 className="text-sm font-extrabold text-[#1e2432] flex items-center gap-2">
                <span>📋</span> 3. Indirect Attainment (Survey Likert Formula)
              </h3>
              <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-[#423A8E]/10 text-[#423A8E]">
                1–{cfg.indirect_likert_max} Scale
              </span>
            </div>

            <div className="space-y-3 text-xs">
              <div>
                <label className="block font-bold text-slate-700 mb-1">Indirect Survey Scoring Formula</label>
                <select
                  disabled={!canEdit}
                  value={cfg.indirect_method}
                  onChange={(e) =>
                    setCfg((c) => ({
                      ...c,
                      indirect_method: e.target.value as "band_mean" | "linear_mean" | "threshold_pct_band",
                    }))
                  }
                  className="w-full px-3 py-2 rounded-xl bg-slate-50 border border-slate-300 font-semibold text-[#1e2432]"
                >
                  <option value="band_mean">Mean % (Mean / Scale Max × 100) ➔ Band Levels (Default)</option>
                  <option value="linear_mean">Continuous Linear Score: (Mean / Scale Max) × 3.00</option>
                  <option value="threshold_pct_band">% Positive Respondents (Score ≥ Min Rating) ➔ Band Levels</option>
                </select>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Likert Scale Max (e.g. 5)</label>
                  <input
                    type="number"
                    min={2}
                    max={10}
                    disabled={!canEdit}
                    value={cfg.indirect_likert_max}
                    onChange={(e) => setCfg((c) => ({ ...c, indirect_likert_max: Number(e.target.value) }))}
                    className="w-full px-3 py-2 rounded-xl bg-slate-50 border border-slate-300 font-mono font-bold"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Min Positive Rating</label>
                  <input
                    type="number"
                    min={1}
                    max={cfg.indirect_likert_max}
                    disabled={!canEdit || cfg.indirect_method !== "threshold_pct_band"}
                    value={cfg.indirect_min_rating}
                    onChange={(e) => setCfg((c) => ({ ...c, indirect_min_rating: Number(e.target.value) }))}
                    className="w-full px-3 py-2 rounded-xl bg-slate-50 border border-slate-300 font-mono font-bold disabled:opacity-60"
                  />
                  <p className="text-[10px] text-slate-500 mt-1">Used when formula = % Respondents ≥ Min Rating.</p>
                </div>
              </div>
            </div>
          </div>

          {/* Card 4: Direct vs Indirect Blending Ratios */}
          <div className="glass-panel p-6 rounded-3xl border border-slate-200 space-y-4">
            <div className="flex items-center justify-between border-b border-slate-200 pb-3">
              <h3 className="text-sm font-extrabold text-[#1e2432] flex items-center gap-2">
                <span>🔗</span> 4. Direct vs Indirect Blending Weights
              </h3>
              <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-[#00CCCD]/15 text-[#008e90]">
                PO/PEO: {poDirectPct}% : {poIndirectPct}%
              </span>
            </div>

            <div className="space-y-4 text-xs">
              <div className="grid grid-cols-2 gap-3 p-3.5 rounded-2xl bg-slate-50 border border-slate-200">
                <div className="col-span-full font-bold text-[#423A8E]">Program &amp; PEO Blend (Default 80% / 20%)</div>
                <div>
                  <label className="block font-semibold text-slate-600 mb-1">Direct Weight (PO/PEO)</label>
                  <input
                    type="number"
                    min={0}
                    step="any"
                    disabled={!canEdit}
                    value={cfg.po_direct_weight}
                    onChange={(e) => setCfg((c) => ({ ...c, po_direct_weight: Number(e.target.value) }))}
                    className="w-full px-3 py-2 rounded-xl bg-white border border-slate-300 font-mono font-bold"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-600 mb-1">Indirect Survey Weight</label>
                  <input
                    type="number"
                    min={0}
                    step="any"
                    disabled={!canEdit}
                    value={cfg.po_indirect_weight}
                    onChange={(e) => setCfg((c) => ({ ...c, po_indirect_weight: Number(e.target.value) }))}
                    className="w-full px-3 py-2 rounded-xl bg-white border border-slate-300 font-mono font-bold"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3 p-3.5 rounded-2xl bg-slate-50 border border-slate-200">
                <div className="col-span-full font-bold text-[#198754]">Course-Level Direct vs Course-Exit Survey Blend</div>
                <div>
                  <label className="block font-semibold text-slate-600 mb-1">Direct CO Weight (Default 1.0)</label>
                  <input
                    type="number"
                    min={0}
                    step="any"
                    disabled={!canEdit}
                    value={cfg.direct_weight}
                    onChange={(e) => setCfg((c) => ({ ...c, direct_weight: Number(e.target.value) }))}
                    className="w-full px-3 py-2 rounded-xl bg-white border border-slate-300 font-mono font-bold"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-600 mb-1">Course Exit Survey Weight (0.0)</label>
                  <input
                    type="number"
                    min={0}
                    step="any"
                    disabled={!canEdit}
                    value={cfg.indirect_weight}
                    onChange={(e) => setCfg((c) => ({ ...c, indirect_weight: Number(e.target.value) }))}
                    className="w-full px-3 py-2 rounded-xl bg-white border border-slate-300 font-mono font-bold"
                  />
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Save Footer */}
      {canEdit && !loading && (
        <div className="flex flex-wrap justify-end gap-3">
          <button
            type="button"
            onClick={handleResetDefault}
            className="px-4 py-2.5 rounded-xl text-xs font-bold bg-slate-100 hover:bg-slate-200 text-slate-700 border border-slate-300"
          >
            ↺ Restore Standard Default
          </button>
          {configSource === "regulation_override" && (
            <button
              type="button"
              disabled={saving}
              onClick={handleRevertToCollegeDefault}
              className="px-4 py-2.5 rounded-xl text-xs font-bold bg-amber-50 hover:bg-amber-100 text-amber-800 border border-amber-300 disabled:opacity-50"
            >
              ↩ Revert to College Default
            </button>
          )}
          <button
            type="button"
            disabled={saving}
            onClick={handleSaveCollegeDefault}
            className="px-5 py-2.5 rounded-xl text-xs font-bold bg-emerald-600 hover:bg-emerald-700 text-white shadow-sm disabled:opacity-50"
          >
            🏛️ Save as College Default
          </button>
          <button
            type="submit"
            disabled={saving}
            className="px-6 py-2.5 rounded-xl text-xs font-bold bg-[#423A8E] hover:bg-[#352e75] text-white shadow-md disabled:opacity-50"
          >
            {saving ? "Saving Formula Config..." : "💾 Save Formula Settings"}
          </button>
        </div>
      )}
    </form>
  );
}
