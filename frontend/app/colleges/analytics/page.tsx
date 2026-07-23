"use client";

import { useEffect, useState } from "react";
import { api } from "@/lib/api";

interface College {
  id: number;
  name: string;
  code: string;
}

type Currency = "INR" | "AED" | "USD";

interface PlanConfig {
  id: string;
  name: string;
  price: number;
  departments: string;
  aiRemediation: boolean;
  cqiEngine: boolean;
  customExport: boolean;
}

export default function SuperAdminAnalyticsPage() {
  const [colleges, setColleges] = useState<College[]>([]);
  const [loading, setLoading] = useState(true);
  const [currency, setCurrency] = useState<Currency>("INR");

  // Dynamic Subscription Plans List
  const [plans, setPlans] = useState<PlanConfig[]>([
    { id: "starter", name: "Starter Tier", price: 15000, departments: "5 Departments", aiRemediation: false, cqiEngine: false, customExport: false },
    { id: "growth", name: "Growth Tier", price: 35000, departments: "15 Departments", aiRemediation: true, cqiEngine: true, customExport: false },
    { id: "enterprise", name: "Enterprise Tier", price: 75000, departments: "Unlimited", aiRemediation: true, cqiEngine: true, customExport: true },
  ]);

  const currencySymbols: Record<Currency, string> = { INR: "₹", AED: "AED ", USD: "$" };
  const currencyMultiplier: Record<Currency, number> = { INR: 1, AED: 0.044, USD: 0.012 };

  // Modals State
  const [isPlanEditorOpen, setIsPlanEditorOpen] = useState(false);
  const [isCreatePlanModalOpen, setIsCreatePlanModalOpen] = useState(false);

  // New Subscription Plan Form State
  const [newPlanName, setNewPlanName] = useState("");
  const [newPlanPrice, setNewPlanPrice] = useState(25000);
  const [newPlanDepts, setNewPlanDepts] = useState("10 Departments");
  const [newPlanAiRemediation, setNewPlanAiRemediation] = useState(true);
  const [newPlanCqiEngine, setNewPlanCqiEngine] = useState(true);
  const [newPlanCustomExport, setNewPlanCustomExport] = useState(false);

  useEffect(() => {
    api.listColleges()
      .then(setColleges)
      .catch(() => {})
      .finally(() => setLoading(false));
  }, []);

  function handleCreateNewPlan(e: React.FormEvent) {
    e.preventDefault();
    if (!newPlanName) return;

    const newPlanId = newPlanName.toLowerCase().replace(/[^a-z0-9]/g, "_");
    const createdPlan: PlanConfig = {
      id: newPlanId,
      name: newPlanName,
      price: newPlanPrice,
      departments: newPlanDepts,
      aiRemediation: newPlanAiRemediation,
      cqiEngine: newPlanCqiEngine,
      customExport: newPlanCustomExport,
    };

    setPlans((prev) => [...prev, createdPlan]);
    setIsCreatePlanModalOpen(false);

    // Reset Form
    setNewPlanName("");
    setNewPlanPrice(25000);
    setNewPlanDepts("10 Departments");
  }

  const symbol = currencySymbols[currency];
  const multiplier = currencyMultiplier[currency];

  const starterCount = Math.ceil(colleges.length * 0.2) || 1;
  const growthCount = Math.ceil(colleges.length * 0.5) || 2;
  const enterpriseCount = Math.max(0, colleges.length - starterCount - growthCount) || 1;

  const mrrStarter = starterCount * Math.round(plans[0]?.price * multiplier || 15000);
  const mrrGrowth = growthCount * Math.round(plans[1]?.price * multiplier || 35000);
  const mrrEnterprise = enterpriseCount * Math.round(plans[2]?.price * multiplier || 75000);
  const totalMrr = mrrStarter + mrrGrowth + mrrEnterprise;
  const totalArr = totalMrr * 12;

  return (
    <div className="min-h-screen bg-[#090d16] text-slate-100 p-6 md:p-10 relative overflow-hidden space-y-8">
      {/* Ambient Lighting */}
      <div className="glow-effect top-10 right-1/4 !bg-[radial-gradient(circle,rgba(168,85,247,0.18)_0%,rgba(0,0,0,0)_70%)]"></div>
      <div className="glow-effect bottom-20 left-10 !bg-[radial-gradient(circle,rgba(6,182,212,0.18)_0%,rgba(0,0,0,0)_70%)]"></div>

      <div className="max-w-7xl mx-auto space-y-8 relative z-10">
        {/* Header Bar */}
        <header className="glass-panel p-6 rounded-3xl border border-slate-800 shadow-2xl flex flex-col lg:flex-row lg:items-center justify-between gap-6">
          {/* Left Info */}
          <div className="flex items-center gap-4">
            <div className="h-12 w-12 shrink-0 rounded-2xl bg-gradient-to-tr from-emerald-500 via-teal-600 to-indigo-600 flex items-center justify-center font-bold text-2xl text-white shadow-lg shadow-teal-500/30">
              📊
            </div>
            <div>
              <div className="flex items-center gap-3 flex-wrap">
                <h1 className="text-2xl font-extrabold text-white tracking-tight">SaaS Revenue & Tier Management</h1>
                <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider bg-emerald-500/15 border border-emerald-500/30 text-emerald-300">
                  Super Admin Control
                </span>
              </div>
              <p className="text-xs text-slate-400 mt-1">
                Financial analytics, dynamic subscription plan creation, and regional currency pricing
              </p>
            </div>
          </div>

          {/* Right Controls Container */}
          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3 shrink-0">
            {/* Currency Selector */}
            <div className="inline-flex items-center bg-slate-900/90 p-1.5 rounded-2xl border border-slate-800 shrink-0">
              {(["INR", "AED", "USD"] as Currency[]).map((c) => (
                <button
                  key={c}
                  onClick={() => setCurrency(c)}
                  className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all whitespace-nowrap ${
                    currency === c
                      ? "bg-gradient-to-r from-emerald-600 to-teal-600 text-white shadow-md"
                      : "text-slate-400 hover:text-white"
                  }`}
                >
                  {c === "INR" ? "🇮🇳 INR (₹)" : c === "AED" ? "🇦🇪 UAE (AED)" : "🇺🇸 USD ($)"}
                </button>
              ))}
            </div>

            {/* Action Buttons */}
            <div className="flex items-center gap-2">
              <button
                onClick={() => setIsCreatePlanModalOpen(true)}
                className="px-4 py-2.5 rounded-xl text-xs font-bold bg-gradient-to-r from-emerald-600 to-teal-600 text-white shadow-lg shadow-emerald-600/20 hover:opacity-95 transition-all whitespace-nowrap"
              >
                + Create Plan
              </button>

              <button
                onClick={() => setIsPlanEditorOpen(true)}
                className="px-4 py-2.5 rounded-xl text-xs font-bold bg-slate-900 hover:bg-slate-800 text-purple-300 border border-purple-500/30 transition-all whitespace-nowrap"
              >
                ⚙️ Config Plans
              </button>
            </div>
          </div>
        </header>

        {loading ? (
          <div className="glass-panel p-12 text-center text-slate-500 text-sm rounded-3xl">Computing financial analytics...</div>
        ) : (
          <div className="space-y-8">
            {/* High-Level Revenue Metrics Cards */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
              <div className="glass-card p-5 rounded-2xl border border-slate-800 flex items-center justify-between">
                <div>
                  <p className="text-[11px] font-semibold text-slate-400 uppercase tracking-wider">Monthly Revenue ({currency})</p>
                  <h3 className="text-2xl font-extrabold text-emerald-400 mt-1">{symbol}{totalMrr.toLocaleString()}</h3>
                  <p className="text-[10px] text-slate-500 mt-1">Net Active MRR</p>
                </div>
                <div className="w-10 h-10 rounded-xl bg-emerald-500/10 border border-emerald-500/20 text-emerald-400 flex items-center justify-center font-bold text-lg">
                  💰
                </div>
              </div>

              <div className="glass-card p-5 rounded-2xl border border-slate-800 flex items-center justify-between">
                <div>
                  <p className="text-[11px] font-semibold text-slate-400 uppercase tracking-wider">Annual Run Rate (ARR)</p>
                  <h3 className="text-2xl font-extrabold text-blue-400 mt-1">{symbol}{totalArr.toLocaleString()}</h3>
                  <p className="text-[10px] text-slate-500 mt-1">12-Month Projected ARR</p>
                </div>
                <div className="w-10 h-10 rounded-xl bg-blue-500/10 border border-blue-500/20 text-blue-400 flex items-center justify-center font-bold text-lg">
                  📈
                </div>
              </div>

              <div className="glass-card p-5 rounded-2xl border border-slate-800 flex items-center justify-between">
                <div>
                  <p className="text-[11px] font-semibold text-slate-400 uppercase tracking-wider">Active Subscription Tiers</p>
                  <h3 className="text-2xl font-extrabold text-purple-300 mt-1">
                    {plans.length} Tiers Configured
                  </h3>
                  <p className="text-[10px] text-slate-500 mt-1">Dynamic SaaS Plans</p>
                </div>
                <div className="w-10 h-10 rounded-xl bg-purple-500/10 border border-purple-500/20 text-purple-400 flex items-center justify-center font-bold text-lg">
                  💎
                </div>
              </div>

              <div className="glass-card p-5 rounded-2xl border border-slate-800 flex items-center justify-between">
                <div>
                  <p className="text-[11px] font-semibold text-slate-400 uppercase tracking-wider">Platform Churn Rate</p>
                  <h3 className="text-2xl font-extrabold text-cyan-300 mt-1">0.0%</h3>
                  <p className="text-[10px] text-slate-500 mt-1">Zero Tenant Churn</p>
                </div>
                <div className="w-10 h-10 rounded-xl bg-cyan-500/10 border border-cyan-500/20 text-cyan-400 flex items-center justify-center font-bold text-lg">
                  ✨
                </div>
              </div>
            </div>

            {/* Dynamic Subscription Plan Tiers Banner */}
            <div className="glass-panel p-8 rounded-3xl border border-slate-800 space-y-6">
              <div className="flex items-center justify-between border-b border-slate-800 pb-3">
                <div>
                  <h2 className="text-lg font-bold text-white">Active Subscription Tiers & Feature Matrix</h2>
                  <p className="text-xs text-slate-400">Dynamically created tiers available for college onboarding</p>
                </div>

                <button
                  onClick={() => setIsCreatePlanModalOpen(true)}
                  className="px-4 py-2 rounded-xl text-xs font-semibold bg-emerald-600 hover:bg-emerald-500 text-white shadow-md"
                >
                  + Add New Tier
                </button>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 lg:grid-cols-4 gap-6">
                {plans.map((plan) => {
                  const convertedPrice = Math.round(plan.price * multiplier);
                  return (
                    <div key={plan.id} className="glass-card p-6 rounded-2xl border border-slate-800 space-y-3">
                      <div className="flex justify-between items-center">
                        <span className="text-xs font-extrabold uppercase tracking-wider text-purple-300">{plan.name}</span>
                        <span className="text-sm font-mono font-extrabold text-emerald-400">
                          {symbol}{convertedPrice.toLocaleString()}/mo
                        </span>
                      </div>

                      <p className="text-xs text-slate-400">{plan.departments}</p>

                      <div className="space-y-2 pt-2 border-t border-slate-800 text-xs">
                        <div className="flex items-center justify-between">
                          <span className="text-slate-400">AI Remediation:</span>
                          <span className={plan.aiRemediation ? "text-emerald-400 font-bold" : "text-slate-600"}>
                            {plan.aiRemediation ? "✓ Enabled" : "🔒 Disabled"}
                          </span>
                        </div>

                        <div className="flex items-center justify-between">
                          <span className="text-slate-400">CQI AI Engine:</span>
                          <span className={plan.cqiEngine ? "text-purple-300 font-bold" : "text-slate-600"}>
                            {plan.cqiEngine ? "✓ Enabled" : "🔒 Disabled"}
                          </span>
                        </div>

                        <div className="flex items-center justify-between">
                          <span className="text-slate-400">NAAC Custom Export:</span>
                          <span className={plan.customExport ? "text-cyan-300 font-bold" : "text-slate-600"}>
                            {plan.customExport ? "✓ Included" : "🔒 Standard"}
                          </span>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        )}

        {/* Modal 1: Create New Subscription Plan */}
        {isCreatePlanModalOpen && (
          <div className="fixed inset-0 bg-black/70 backdrop-blur-sm z-50 flex items-center justify-center p-4">
            <div className="glass-panel max-w-md w-full p-6 rounded-3xl border border-emerald-500/30 shadow-2xl space-y-6">
              <div className="flex items-center justify-between border-b border-slate-800 pb-3">
                <div>
                  <h3 className="text-base font-bold text-white">+ Create New Subscription Plan</h3>
                  <p className="text-xs text-slate-400">Add a custom SaaS subscription tier for institutions</p>
                </div>
                <button onClick={() => setIsCreatePlanModalOpen(false)} className="text-slate-400 hover:text-white font-bold">
                  ✕
                </button>
              </div>

              <form onSubmit={handleCreateNewPlan} className="space-y-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-300 mb-1.5">Plan Tier Name</label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. VIP Custom Tier, Pro Plan"
                    value={newPlanName}
                    onChange={(e) => setNewPlanName(e.target.value)}
                    className="w-full px-4 py-2.5 rounded-xl bg-slate-900 border border-slate-700 text-xs text-white focus:border-emerald-500"
                  />
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-slate-300 mb-1.5">Base Price (INR ₹)</label>
                    <input
                      type="number"
                      required
                      value={newPlanPrice}
                      onChange={(e) => setNewPlanPrice(parseInt(e.target.value, 10) || 0)}
                      className="w-full px-4 py-2.5 rounded-xl bg-slate-900 border border-slate-700 text-xs font-bold text-emerald-400 focus:border-emerald-500"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-300 mb-1.5">Dept. Limit</label>
                    <input
                      type="text"
                      required
                      placeholder="e.g. 25 Departments"
                      value={newPlanDepts}
                      onChange={(e) => setNewPlanDepts(e.target.value)}
                      className="w-full px-4 py-2.5 rounded-xl bg-slate-900 border border-slate-700 text-xs text-white focus:border-emerald-500"
                    />
                  </div>
                </div>

                <div className="space-y-2 text-xs pt-1">
                  <span className="block font-semibold text-slate-300 mb-1">Feature Module Access:</span>
                  <label className="flex items-center gap-2 text-slate-300">
                    <input
                      type="checkbox"
                      checked={newPlanAiRemediation}
                      onChange={(e) => setNewPlanAiRemediation(e.target.checked)}
                      className="rounded bg-slate-900 border-slate-700 text-emerald-600 focus:ring-emerald-500"
                    />
                    Include AI Student Remediation Engine
                  </label>
                  <label className="flex items-center gap-2 text-slate-300">
                    <input
                      type="checkbox"
                      checked={newPlanCqiEngine}
                      onChange={(e) => setNewPlanCqiEngine(e.target.checked)}
                      className="rounded bg-slate-900 border-slate-700 text-emerald-600 focus:ring-emerald-500"
                    />
                    Include CQI AI Action Center
                  </label>
                  <label className="flex items-center gap-2 text-slate-300">
                    <input
                      type="checkbox"
                      checked={newPlanCustomExport}
                      onChange={(e) => setNewPlanCustomExport(e.target.checked)}
                      className="rounded bg-slate-900 border-slate-700 text-emerald-600 focus:ring-emerald-500"
                    />
                    Include Custom NAAC Export Format
                  </label>
                </div>

                <div className="flex justify-end gap-3 pt-2">
                  <button
                    type="button"
                    onClick={() => setIsCreatePlanModalOpen(false)}
                    className="px-4 py-2 rounded-xl text-xs font-semibold bg-slate-800 text-slate-300 hover:bg-slate-700"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    className="px-5 py-2 rounded-xl text-xs font-semibold bg-gradient-to-r from-emerald-600 to-teal-600 text-white hover:opacity-95 shadow-md shadow-emerald-600/20"
                  >
                    Save & Create Plan
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}

        {/* Modal 2: Dynamic Subscription Plan Configurator */}
        {isPlanEditorOpen && (
          <div className="fixed inset-0 bg-black/70 backdrop-blur-sm z-50 flex items-center justify-center p-4">
            <div className="glass-panel max-w-2xl w-full p-6 rounded-3xl border border-purple-500/30 shadow-2xl space-y-6">
              <div className="flex items-center justify-between border-b border-slate-800 pb-3">
                <div>
                  <h3 className="text-base font-bold text-white">⚙️ Dynamic Subscription Plan Configurator</h3>
                  <p className="text-xs text-slate-400">Edit existing plans or add new subscription tiers</p>
                </div>
                <button onClick={() => setIsPlanEditorOpen(false)} className="text-slate-400 hover:text-white font-bold">
                  ✕
                </button>
              </div>

              <div className="space-y-4 max-h-96 overflow-y-auto pr-2">
                {plans.map((p, idx) => (
                  <div key={p.id} className="p-4 rounded-2xl bg-slate-900/80 border border-slate-800 space-y-3">
                    <div className="flex justify-between items-center">
                      <span className="text-xs font-bold uppercase text-purple-300">{p.name}</span>
                      <div className="flex items-center gap-2">
                        <span className="text-xs font-bold text-slate-400">Base ₹</span>
                        <input
                          type="number"
                          value={p.price}
                          onChange={(e) => {
                            const val = parseInt(e.target.value, 10) || 0;
                            setPlans((prev) => {
                              const copy = [...prev];
                              copy[idx].price = val;
                              return copy;
                            });
                          }}
                          className="w-28 px-3 py-1.5 rounded-xl bg-slate-950 border border-slate-700 text-xs font-bold text-emerald-400 text-right focus:border-emerald-500"
                        />
                      </div>
                    </div>
                  </div>
                ))}
              </div>

              <div className="flex justify-between items-center pt-2">
                <button
                  type="button"
                  onClick={() => {
                    setIsPlanEditorOpen(false);
                    setIsCreatePlanModalOpen(true);
                  }}
                  className="px-4 py-2 rounded-xl text-xs font-semibold bg-emerald-500/15 text-emerald-300 border border-emerald-500/30 hover:bg-emerald-500/25"
                >
                  + Add Another Plan Tier
                </button>

                <button
                  onClick={() => setIsPlanEditorOpen(false)}
                  className="px-5 py-2 rounded-xl text-xs font-semibold bg-gradient-to-r from-purple-600 to-indigo-600 text-white hover:opacity-95 shadow-md shadow-purple-600/30"
                >
                  Save Changes
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
