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
      const roleUpper = user.role?.toUpperCase();
      const scopeUpper = user.portal_scope?.toUpperCase();
      if (roleUpper === "SUPER_ADMIN") {
        router.push("/colleges");
      } else if (scopeUpper === "STUDENT" || scopeUpper === "PARENT") {
        router.push(user.linked_student_id ? `/students/${user.linked_student_id}` : "/dashboard");
      } else if (roleUpper === "IQAC" || scopeUpper === "ADMIN") {
        router.push("/org");
      } else {
        router.push("/dashboard");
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
    <div className="min-h-screen bg-[#f4f6fa] text-[#1e2432] flex flex-col items-center justify-center p-6 relative overflow-hidden">
      <div className="w-full max-w-md bg-white rounded-3xl p-8 border border-slate-200 shadow-xl shadow-[#423A8E]/10 relative z-10">
        <div className="flex items-center justify-center gap-3 mb-6">
          <div className="h-10 w-10 rounded-xl bg-[#423A8E] flex items-center justify-center font-bold text-xl text-white shadow-md shadow-[#423A8E]/25">
            O
          </div>
          <span className="font-extrabold text-2xl tracking-tight text-[#1e2432]">
            OBE<span className="text-[#423A8E]">Platform</span>
          </span>
        </div>

        <h2 className="text-xl font-extrabold text-center text-[#1e2432] mb-2">Welcome Back</h2>
        <p className="text-xs text-slate-500 text-center mb-8">
          Sign in to your institution account to manage outcomes &amp; campus ERP.
        </p>

        <form onSubmit={onSubmit} className="flex flex-col gap-5">
          <div>
            <label htmlFor="email" className="block text-xs font-bold text-slate-700 mb-1.5">Email Address</label>
            <input
              id="email"
              type="email"
              required
              className="w-full px-4 py-3 rounded-xl bg-white border border-slate-300 text-slate-900 placeholder-slate-400 focus:outline-none focus:border-[#423A8E] focus:ring-2 focus:ring-[#423A8E]/20 transition-all text-sm"
              placeholder="user@college.edu"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
            />
          </div>

          <div>
            <label htmlFor="password" className="block text-xs font-bold text-slate-700 mb-1.5">Password</label>
            <input
              id="password"
              type="password"
              required
              className="w-full px-4 py-3 rounded-xl bg-white border border-slate-300 text-slate-900 placeholder-slate-400 focus:outline-none focus:border-[#423A8E] focus:ring-2 focus:ring-[#423A8E]/20 transition-all text-sm"
              placeholder="••••••••"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />
          </div>

          {error && (
            <div className="p-3 rounded-xl bg-[#DC3545]/10 border border-[#DC3545]/25 text-[#DC3545] text-xs text-center font-semibold">
              {error}
            </div>
          )}

          <button
            type="submit"
            disabled={loading}
            className="w-full py-3.5 rounded-xl font-bold text-sm bg-[#423A8E] hover:bg-[#352e75] text-white transition-all shadow-lg shadow-[#423A8E]/25 active:scale-98 disabled:opacity-50"
          >
            {loading ? "Signing in..." : "Sign In to Portal"}
          </button>
        </form>

        {/* Demo Quick-Fill Buttons */}
        <div className="mt-8 pt-6 border-t border-slate-200">
          <p className="text-[11px] font-bold text-slate-500 uppercase tracking-wider text-center mb-3">
            Quick Demo Login Fill
          </p>
          <div className="flex flex-wrap gap-2 justify-center">
            <button
              onClick={() => fillDemo("iqac@demo.edu")}
              className="px-3 py-1.5 rounded-lg bg-slate-100 hover:bg-[#423A8E]/10 border border-slate-200 text-xs text-slate-700 font-semibold transition-colors"
            >
              IQAC Admin
            </button>
            <button
              onClick={() => fillDemo("hod@demo.edu")}
              className="px-3 py-1.5 rounded-lg bg-slate-100 hover:bg-[#423A8E]/10 border border-slate-200 text-xs text-slate-700 font-semibold transition-colors"
            >
              HOD
            </button>
            <button
              onClick={() => fillDemo("mc@demo.edu")}
              className="px-3 py-1.5 rounded-lg bg-slate-100 hover:bg-[#0D6EFD]/10 border border-slate-200 text-xs text-[#0D6EFD] font-semibold transition-colors"
            >
              Module Coordinator
            </button>
            <button
              onClick={() => fillDemo("bos@demo.edu")}
              className="px-3 py-1.5 rounded-lg bg-slate-100 hover:bg-[#198754]/10 border border-slate-200 text-xs text-[#198754] font-semibold transition-colors"
            >
              BoS Member
            </button>
            <button
              onClick={() => fillDemo("faculty@demo.edu")}
              className="px-3 py-1.5 rounded-lg bg-slate-100 hover:bg-[#423A8E]/10 border border-slate-200 text-xs text-slate-700 font-semibold transition-colors"
            >
              Faculty
            </button>
            <button
              onClick={() => fillDemo("superadmin@obe.com")}
              className="px-3 py-1.5 rounded-lg bg-[#423A8E]/10 hover:bg-[#423A8E]/20 border border-[#423A8E]/25 text-xs text-[#423A8E] font-bold transition-colors"
            >
              Super Admin
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
