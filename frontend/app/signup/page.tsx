"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { api } from "@/lib/api";

export default function SelfServiceSignupPage() {
  const router = useRouter();
  const [name, setName] = useState("");
  const [code, setCode] = useState("");
  const [adminEmail, setAdminEmail] = useState("");
  const [adminPassword, setAdminPassword] = useState("");
  const [selectedPlan, setSelectedPlan] = useState("growth");

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  async function handleSignup(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    setLoading(true);

    try {
      await api.publicCollegeSignup({
        name,
        code,
        admin_email: adminEmail,
        admin_password: adminPassword,
        plan: selectedPlan,
      });

      // Auto login as newly created IQAC Admin
      await api.login(adminEmail, adminPassword);
      router.push("/org");
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Failed to complete institution signup");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="min-h-screen bg-[#f4f6fa] text-slate-800 py-12 px-6 relative overflow-hidden flex flex-col items-center justify-center">
      {/* Background Glow */}
      <div className="glow-effect top-10 left-1/3 !bg-[radial-gradient(circle,rgba(59,130,246,0.2)_0%,rgba(0,0,0,0)_70%)]"></div>
      <div className="glow-effect bottom-10 right-10 !bg-[radial-gradient(circle,rgba(168,85,247,0.2)_0%,rgba(0,0,0,0)_70%)]"></div>

      <div className="w-full max-w-4xl space-y-8 relative z-10">
        {/* Header */}
        <div className="text-center space-y-3">
          <div className="inline-flex items-center gap-2 px-3.5 py-1 rounded-full gradient-badge text-xs font-semibold text-[#423A8E] border border-[#423A8E]/30 mb-2">
            🚀 Self-Service Institution Onboarding
          </div>
          <h1 className="text-3xl md:text-5xl font-extrabold text-[#1e2432] tracking-tight">
            Register Your <span className="gradient-text">Autonomous Institution</span>
          </h1>
          <p className="text-sm text-slate-500 max-w-xl mx-auto">
            Get instant access to Outcome-Based Education direct attainment calculations, NAAC reporting, and AI remediation engines.
          </p>
        </div>

        {error && (
          <div className="p-4 rounded-2xl bg-[#DC3545]/10 border border-[#DC3545]/30 text-[#DC3545] text-sm font-medium text-center">
            {error}
          </div>
        )}

        <form onSubmit={handleSignup} className="space-y-8">
          {/* Step 1: Institution Details */}
          <div className="glass-panel p-8 rounded-3xl border border-slate-200 space-y-6">
            <h2 className="text-lg font-bold text-[#1e2432] flex items-center gap-2">
              <span className="w-6 h-6 rounded-lg bg-[#0D6EFD]/10 text-[#0D6EFD] text-xs flex items-center justify-center font-bold">1</span>
              Institution Profile
            </h2>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">College / Institution Name</label>
                <input
                  type="text"
                  required
                  placeholder="e.g. Loyola College of Arts & Science"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className="w-full px-4 py-3 rounded-xl bg-slate-50 border border-slate-300 text-[#1e2432] placeholder-slate-400 text-sm focus:outline-none focus:border-blue-500"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">Institution Code</label>
                <input
                  type="text"
                  required
                  placeholder="e.g. LCAS"
                  value={code}
                  onChange={(e) => setCode(e.target.value)}
                  className="w-full px-4 py-3 rounded-xl bg-slate-50 border border-slate-300 text-[#1e2432] placeholder-slate-400 text-sm focus:outline-none focus:border-blue-500 uppercase"
                />
              </div>
            </div>
          </div>

          {/* Step 2: Select SaaS Subscription Tier */}
          <div className="glass-panel p-8 rounded-3xl border border-slate-200 space-y-6">
            <h2 className="text-lg font-bold text-[#1e2432] flex items-center gap-2">
              <span className="w-6 h-6 rounded-lg bg-[#423A8E]/10 text-[#423A8E] text-xs flex items-center justify-center font-bold">2</span>
              Select SaaS Subscription Plan
            </h2>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
              {/* Starter Plan */}
              <div
                onClick={() => setSelectedPlan("starter")}
                className={`glass-card p-6 rounded-2xl border cursor-pointer transition-all ${
                  selectedPlan === "starter"
                    ? "border-blue-500 bg-[#0D6EFD]/10 ring-2 ring-blue-500/40"
                    : "border-slate-200 hover:border-slate-300"
                }`}
              >
                <div className="text-xs font-bold text-[#0D6EFD] uppercase tracking-wider mb-2">Starter Tier</div>
                <h3 className="text-2xl font-extrabold text-[#1e2432]">$199 <span className="text-xs font-normal text-slate-500">/mo</span></h3>
                <ul className="text-xs text-slate-700 space-y-2 mt-4">
                  <li>✓ Up to 5 Departments</li>
                  <li>✓ Direct Attainment Loop</li>
                  <li>✓ Excel Report Exports</li>
                </ul>
              </div>

              {/* Growth Plan (Popular) */}
              <div
                onClick={() => setSelectedPlan("growth")}
                className={`glass-card p-6 rounded-2xl border cursor-pointer relative transition-all ${
                  selectedPlan === "growth"
                    ? "border-[#423A8E] bg-[#423A8E]/10 ring-2 ring-purple-500/40"
                    : "border-slate-200 hover:border-slate-300"
                }`}
              >
                <span className="absolute -top-3 right-4 px-3 py-0.5 rounded-full text-[9px] font-extrabold uppercase tracking-wider bg-gradient-to-r from-purple-500 to-pink-500 text-white shadow-md">
                  Most Popular
                </span>
                <div className="text-xs font-bold text-[#423A8E] uppercase tracking-wider mb-2">Growth Tier</div>
                <h3 className="text-2xl font-extrabold text-[#1e2432]">$499 <span className="text-xs font-normal text-slate-500">/mo</span></h3>
                <ul className="text-xs text-slate-700 space-y-2 mt-4">
                  <li>✓ Up to 15 Departments</li>
                  <li>✓ Full AI CQI & Remediation Engine</li>
                  <li>✓ Question Bloom Taxonomy Heatmap</li>
                </ul>
              </div>

              {/* Enterprise Plan */}
              <div
                onClick={() => setSelectedPlan("enterprise")}
                className={`glass-card p-6 rounded-2xl border cursor-pointer transition-all ${
                  selectedPlan === "enterprise"
                    ? "border-emerald-500 bg-[#198754]/10 ring-2 ring-emerald-500/40"
                    : "border-slate-200 hover:border-slate-300"
                }`}
              >
                <div className="text-xs font-bold text-[#198754] uppercase tracking-wider mb-2">Enterprise Tier</div>
                <h3 className="text-2xl font-extrabold text-[#1e2432]">$999 <span className="text-xs font-normal text-slate-500">/mo</span></h3>
                <ul className="text-xs text-slate-700 space-y-2 mt-4">
                  <li>✓ Unlimited Departments & Staff</li>
                  <li>✓ Custom NAAC Accreditation Formats</li>
                  <li>✓ Dedicated Account Support</li>
                </ul>
              </div>
            </div>
          </div>

          {/* Step 3: Primary IQAC Administrator Account */}
          <div className="glass-panel p-8 rounded-3xl border border-slate-200 space-y-6">
            <h2 className="text-lg font-bold text-[#1e2432] flex items-center gap-2">
              <span className="w-6 h-6 rounded-lg bg-pink-500/20 text-pink-700 text-xs flex items-center justify-center font-bold">3</span>
              Primary IQAC Administrator Account
            </h2>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">IQAC Admin Email</label>
                <input
                  type="email"
                  required
                  placeholder="iqac@college.edu"
                  value={adminEmail}
                  onChange={(e) => setAdminEmail(e.target.value)}
                  className="w-full px-4 py-3 rounded-xl bg-slate-50 border border-slate-300 text-[#1e2432] placeholder-slate-400 text-sm focus:outline-none focus:border-pink-500"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">Password</label>
                <input
                  type="password"
                  required
                  placeholder="••••••••"
                  value={adminPassword}
                  onChange={(e) => setAdminPassword(e.target.value)}
                  className="w-full px-4 py-3 rounded-xl bg-slate-50 border border-slate-300 text-[#1e2432] placeholder-slate-400 text-sm focus:outline-none focus:border-pink-500"
                />
              </div>
            </div>
          </div>

          <button
            type="submit"
            disabled={loading}
            className="w-full py-4 rounded-2xl font-bold text-base bg-gradient-to-r from-blue-600 via-indigo-600 to-purple-600 text-white hover:opacity-95 shadow-xl shadow-indigo-600/30 transition-all active:scale-98 disabled:opacity-50"
          >
            {loading ? "Registering Institution..." : "🚀 Complete Registration & Start Free Trial"}
          </button>
        </form>

        <div className="text-center text-xs text-slate-500">
          Already have an account?{" "}
          <Link href="/login" className="text-[#0D6EFD] hover:underline font-semibold">
            Sign In to Portal
          </Link>
        </div>
      </div>
    </div>
  );
}
