"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { api } from "@/lib/api";

export default function LoginPage() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const router = useRouter();

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    setLoading(true);
    try {
      await api.login(email, password);
      const user = await api.me();
      if (user.role?.toUpperCase() === "SUPER_ADMIN") {
        router.push("/colleges");
      } else {
        router.push("/org");
      }
    } catch {
      setError("Invalid credentials. Please check your email and password.");
    } finally {
      setLoading(false);
    }
  }

  function fillDemo(demoEmail: string) {
    setEmail(demoEmail);
    if (demoEmail === "superadmin@obe.com") {
      setPassword("superadmin");
    } else {
      setPassword("pw");
    }
  }

  return (
    <div className="min-h-screen bg-[#090d16] text-slate-100 flex flex-col items-center justify-center p-6 relative overflow-hidden">
      {/* Ambient background glow */}
      <div className="glow-effect top-1/4 left-1/3"></div>

      <div className="w-full max-w-md glass-panel rounded-3xl p-8 border border-slate-800 shadow-2xl relative z-10">
        <div className="flex items-center justify-center gap-3 mb-6">
          <div className="h-10 w-10 rounded-xl bg-gradient-to-tr from-blue-600 to-purple-600 flex items-center justify-center font-bold text-xl text-white shadow-lg">
            O
          </div>
          <span className="font-extrabold text-2xl tracking-tight text-white">OBE<span className="text-blue-500">Platform</span></span>
        </div>

        <h2 className="text-xl font-bold text-center text-white mb-2">Welcome Back</h2>
        <p className="text-xs text-slate-400 text-center mb-8">
          Sign in to your institution account to manage outcomes & attainment.
        </p>

        <form onSubmit={onSubmit} className="flex flex-col gap-5">
          <div>
            <label htmlFor="email" className="block text-xs font-semibold text-slate-300 mb-1.5">Email Address</label>
            <input
              id="email"
              type="email"
              required
              className="w-full px-4 py-3 rounded-xl bg-slate-900/80 border border-slate-700/80 text-white placeholder-slate-500 focus:outline-none focus:border-blue-500 focus:ring-1 focus:ring-blue-500 transition-all text-sm"
              placeholder="user@college.edu"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
            />
          </div>

          <div>
            <label htmlFor="password" className="block text-xs font-semibold text-slate-300 mb-1.5">Password</label>
            <input
              id="password"
              type="password"
              required
              className="w-full px-4 py-3 rounded-xl bg-slate-900/80 border border-slate-700/80 text-white placeholder-slate-500 focus:outline-none focus:border-blue-500 focus:ring-1 focus:ring-blue-500 transition-all text-sm"
              placeholder="••••••••"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />
          </div>

          {error && (
            <div className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/20 text-rose-400 text-xs text-center font-medium">
              {error}
            </div>
          )}

          <button
            type="submit"
            disabled={loading}
            className="w-full py-3.5 rounded-xl font-semibold text-sm bg-gradient-to-r from-blue-600 via-indigo-600 to-purple-600 text-white hover:opacity-95 transition-all shadow-lg shadow-indigo-600/30 active:scale-98 disabled:opacity-50"
          >
            {loading ? "Signing in..." : "Sign In to Portal"}
          </button>
        </form>

        {/* Demo Quick-Fill Buttons */}
        <div className="mt-8 pt-6 border-t border-slate-800/80">
          <p className="text-[11px] font-semibold text-slate-400 uppercase tracking-wider text-center mb-3">
            Quick Demo Login Fill
          </p>
          <div className="flex flex-wrap gap-2 justify-center">
            <button
              onClick={() => fillDemo("iqac@demo.edu")}
              className="px-3 py-1.5 rounded-lg bg-slate-800/80 hover:bg-slate-700 border border-slate-700 text-xs text-slate-300 font-medium transition-colors"
            >
              IQAC Admin
            </button>
            <button
              onClick={() => fillDemo("hod@demo.edu")}
              className="px-3 py-1.5 rounded-lg bg-slate-800/80 hover:bg-slate-700 border border-slate-700 text-xs text-slate-300 font-medium transition-colors"
            >
              HOD
            </button>
            <button
              onClick={() => fillDemo("mc@demo.edu")}
              className="px-3 py-1.5 rounded-lg bg-slate-800/80 hover:bg-slate-700 border border-slate-700 text-xs text-indigo-300 font-medium transition-colors"
            >
              Module Coordinator
            </button>
            <button
              onClick={() => fillDemo("bos@demo.edu")}
              className="px-3 py-1.5 rounded-lg bg-slate-800/80 hover:bg-slate-700 border border-slate-700 text-xs text-emerald-300 font-medium transition-colors"
            >
              BoS Member
            </button>
            <button
              onClick={() => fillDemo("faculty@demo.edu")}
              className="px-3 py-1.5 rounded-lg bg-slate-800/80 hover:bg-slate-700 border border-slate-700 text-xs text-slate-300 font-medium transition-colors"
            >
              Faculty
            </button>
            <button
              onClick={() => fillDemo("superadmin@obe.com")}
              className="px-3 py-1.5 rounded-lg bg-slate-800/80 hover:bg-slate-700 border border-slate-700 text-xs text-purple-300 font-medium transition-colors"
            >
              Super Admin
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

