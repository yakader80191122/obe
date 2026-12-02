"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { api } from "@/lib/api";

interface DemoAccount {
  label: string;
  role: string;
  email: string;
  category: "Academic & Governance" | "Campus & Operations" | "Student Portal";
  badgeColor: string;
  icon: string;
  desc: string;
}

const DEMO_ACCOUNTS: DemoAccount[] = [
  // Academic & Governance
  {
    label: "Super Admin",
    role: "Global Overseer",
    email: "superadmin@obe.com",
    category: "Academic & Governance",
    badgeColor: "bg-purple-100 text-purple-900 border-purple-300 hover:bg-purple-200 font-bold",
    icon: "⚡",
    desc: "Multi-tenant colleges & Master Playbook",
  },
  {
    label: "IQAC Admin",
    role: "Dean / Director",
    email: "iqac@obe.com",
    category: "Academic & Governance",
    badgeColor: "bg-indigo-50 text-indigo-900 border-indigo-200 hover:bg-indigo-100",
    icon: "🏛️",
    desc: "Curriculum structure, regulations & SSR",
  },
  {
    label: "HOD",
    role: "Head of Dept (CSE)",
    email: "hod@alpha.edu",
    category: "Academic & Governance",
    badgeColor: "bg-blue-50 text-blue-900 border-blue-200 hover:bg-blue-100",
    icon: "🎓",
    desc: "Course matrix, timetable & attainment",
  },
  {
    label: "Faculty",
    role: "Course Instructor",
    email: "faculty@alpha.edu",
    category: "Academic & Governance",
    badgeColor: "bg-sky-50 text-sky-900 border-sky-200 hover:bg-sky-100",
    icon: "👨‍🏫",
    desc: "Marks entry, rubrics & session attendance",
  },
  {
    label: "Module Coord.",
    role: "Module Coordinator",
    email: "mc@alpha.edu",
    category: "Academic & Governance",
    badgeColor: "bg-cyan-50 text-cyan-900 border-cyan-200 hover:bg-cyan-100",
    icon: "📑",
    desc: "Course group syllabus & CIE signoff",
  },
  {
    label: "BoS Member",
    role: "Board of Studies",
    email: "bos@alpha.edu",
    category: "Academic & Governance",
    badgeColor: "bg-teal-50 text-teal-900 border-teal-200 hover:bg-teal-100",
    icon: "📜",
    desc: "Curriculum revision log & minutes",
  },

  // Campus & Operations
  {
    label: "Chief Librarian",
    role: "Library & Catalog",
    email: "librarian@alpha.edu",
    category: "Campus & Operations",
    badgeColor: "bg-amber-50 text-amber-900 border-amber-200 hover:bg-amber-100",
    icon: "📚",
    desc: "Book catalog, circulation & fines",
  },
  {
    label: "Finance Officer",
    role: "Bursar & Accounts",
    email: "finance@alpha.edu",
    category: "Campus & Operations",
    badgeColor: "bg-emerald-50 text-emerald-900 border-emerald-200 hover:bg-emerald-100",
    icon: "💰",
    desc: "Fee collection, receipts & ledgers",
  },
  {
    label: "Hostel & Transport",
    role: "Campus Warden",
    email: "transport@alpha.edu",
    category: "Campus & Operations",
    badgeColor: "bg-orange-50 text-orange-900 border-orange-200 hover:bg-orange-100",
    icon: "🚌",
    desc: "Rooms, bus routes & mess attendance",
  },
  {
    label: "HR & Payroll",
    role: "HR Manager",
    email: "hr@alpha.edu",
    category: "Campus & Operations",
    badgeColor: "bg-rose-50 text-rose-900 border-rose-200 hover:bg-rose-100",
    icon: "💼",
    desc: "Staff roster, leave approval & payroll",
  },
  {
    label: "Placement (TPO)",
    role: "Placement & Alumni",
    email: "placement@alpha.edu",
    category: "Campus & Operations",
    badgeColor: "bg-violet-50 text-violet-900 border-violet-200 hover:bg-violet-100",
    icon: "🚀",
    desc: "Campus drives, offers & alumni network",
  },

  // Student Self-Service
  {
    label: "Student Self-Service",
    role: "Aarav Sharma (26ME001)",
    email: "student@alpha.edu",
    category: "Student Portal",
    badgeColor: "bg-emerald-100 text-emerald-950 border-emerald-400 hover:bg-emerald-200 font-bold ring-2 ring-emerald-500/20",
    icon: "🎒",
    desc: "360° Profile, attendance, timetable, dues & grievances",
  },
];

export default function LoginPage() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [branding, setBranding] = useState<{
    matched: boolean;
    brand_name?: string;
    logo_url?: string | null;
    primary_color?: string;
    code?: string;
  } | null>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (typeof window === "undefined") return;
    const params = new URLSearchParams(window.location.search);
    const tenantCode = params.get("tenant") || "";
    const host = window.location.hostname || "";
    if (!tenantCode && (host === "localhost" || host === "127.0.0.1")) return;
    api
      .getBranding({ code: tenantCode || undefined, host })
      .then((res) => {
        if (res?.matched) setBranding(res);
      })
      .catch(() => {});
  }, []);
  const router = useRouter();
  const showDemoAccounts =
    process.env.NEXT_PUBLIC_SHOW_DEMO_ACCOUNTS === "true" ||
    (process.env.NEXT_PUBLIC_SHOW_DEMO_ACCOUNTS !== "false" && process.env.NODE_ENV !== "production");

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    setLoading(true);
    try {
      await api.login(email, password);
      const user = await api.me();
      const roleUpper = user.role?.toUpperCase();
      const scopeUpper = user.portal_scope?.toUpperCase();
      const customCode = user.custom_role?.code;

      if (roleUpper === "SUPER_ADMIN") {
        router.push("/colleges");
      } else if (scopeUpper === "STUDENT" || scopeUpper === "PARENT") {
        router.push(user.linked_student_id ? `/students/${user.linked_student_id}` : "/dashboard");
      } else if (customCode === "LIBRARIAN") {
        router.push("/library");
      } else if (customCode === "FINANCE_OFFICER") {
        router.push("/finance");
      } else if (customCode === "HOSTEL_WARDEN") {
        router.push("/campus-services");
      } else if (customCode === "HR_MANAGER") {
        router.push("/hr");
      } else if (customCode === "PLACEMENT_OFFICER") {
        router.push("/placements");
      } else if (roleUpper === "IQAC" || scopeUpper === "ADMIN") {
        router.push("/dashboard");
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
    <div className="min-h-screen bg-[#f4f6fa] text-[#1e2432] flex flex-col items-center justify-center p-4 sm:p-6 relative overflow-hidden">
      <div className="w-full max-w-2xl bg-white rounded-3xl p-6 sm:p-8 border border-slate-200 shadow-xl shadow-[#423A8E]/10 relative z-10">
        <div className="flex items-center justify-center gap-3 mb-4">
          {branding?.matched && branding.logo_url ? (
            <img
              src={branding.logo_url}
              alt={branding.brand_name || "Institution Logo"}
              className="h-10 w-10 rounded-xl object-cover border border-slate-200 shadow-sm"
            />
          ) : (
            <div
              className="h-10 w-10 rounded-xl flex items-center justify-center font-extrabold text-base text-white shadow-md"
              style={{ backgroundColor: branding?.matched && branding.primary_color ? branding.primary_color : "#423A8E" }}
            >
              {branding?.matched && branding.code ? branding.code.slice(0, 3) : "CP"}
            </div>
          )}
          <span className="font-extrabold text-2xl tracking-tight text-[#1e2432]">
            {branding?.matched ? (
              branding.brand_name
            ) : (
              <>
                Campus<span className="text-[#423A8E]">Pulse</span>
              </>
            )}
          </span>
        </div>

        <h2 className="text-xl font-extrabold text-center text-[#1e2432] mb-1">
          {branding?.matched ? `${branding.code} Institutional Portal` : "Sign In to Portal"}
        </h2>
        <p className="text-xs text-slate-500 text-center mb-6">
          Enterprise Outcome-Based Education &amp; Comprehensive Campus ERP
        </p>

        <form onSubmit={onSubmit} className="flex flex-col gap-4 max-w-md mx-auto">
          <div>
            <label htmlFor="email" className="block text-xs font-bold text-slate-700 mb-1">Email Address</label>
            <input
              id="email"
              type="email"
              required
              className="w-full px-4 py-2.5 rounded-xl bg-white border border-slate-300 text-slate-900 placeholder-slate-400 focus:outline-none focus:border-[#423A8E] focus:ring-2 focus:ring-[#423A8E]/20 transition-all text-sm"
              placeholder="user@alpha.edu"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
            />
          </div>

          <div>
            <div className="flex items-center justify-between mb-1">
              <label htmlFor="password" className="block text-xs font-bold text-slate-700">Password</label>
              <Link href="/forgot-password" className="text-[11px] font-bold text-[#423A8E] hover:underline">
                Forgot password?
              </Link>
            </div>
            <input
              id="password"
              type="password"
              required
              className="w-full px-4 py-2.5 rounded-xl bg-white border border-slate-300 text-slate-900 placeholder-slate-400 focus:outline-none focus:border-[#423A8E] focus:ring-2 focus:ring-[#423A8E]/20 transition-all text-sm"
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
            className="w-full py-3 rounded-xl font-bold text-sm bg-[#423A8E] hover:bg-[#352e75] text-white transition-all shadow-lg shadow-[#423A8E]/25 active:scale-98 disabled:opacity-50 mt-1"
          >
            {loading ? "Signing in..." : "Sign In to Portal"}
          </button>

          <div className="flex items-center justify-between text-[11px] text-slate-500 pt-1">
            <Link href="/" className="hover:text-[#423A8E] font-semibold">
              ← Back to CampusPulse Home
            </Link>
            <Link href="/signup" className="text-[#423A8E] hover:underline font-bold">
              New campus? Start Free Trial →
            </Link>
          </div>
        </form>

        {/* Demo Quick-Fill Section (hidden in production builds unless NEXT_PUBLIC_SHOW_DEMO_ACCOUNTS=true) */}
        {showDemoAccounts && (
        <div className="mt-8 pt-6 border-t border-slate-200">
          <div className="flex items-center justify-between mb-3">
            <p className="text-[11px] font-bold text-slate-500 uppercase tracking-wider">
              1-Click Demo Role Accounts
            </p>
            <span className="text-[10px] bg-slate-100 text-slate-600 px-2 py-0.5 rounded font-mono border border-slate-200">
              Pass: <b>pw</b> (SuperAdmin: <b>superadmin</b>)
            </span>
          </div>

          {/* Group 1: Academic & Governance */}
          <div className="mb-3">
            <span className="text-[10px] font-extrabold text-slate-400 uppercase tracking-wider block mb-1.5">
              Academic &amp; Governance
            </span>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
              {DEMO_ACCOUNTS.filter((a) => a.category === "Academic & Governance").map((acc) => (
                <button
                  key={acc.email}
                  type="button"
                  onClick={() => fillDemo(acc.email)}
                  title={`${acc.desc} (${acc.email})`}
                  className={`text-left px-2.5 py-1.5 rounded-lg border text-xs transition-all flex flex-col ${acc.badgeColor}`}
                >
                  <span className="font-bold flex items-center gap-1 truncate">
                    <span>{acc.icon}</span> {acc.label}
                  </span>
                  <span className="text-[10px] opacity-75 font-mono truncate">{acc.email}</span>
                </button>
              ))}
            </div>
          </div>

          {/* Group 2: Campus & Operations */}
          <div className="mb-3">
            <span className="text-[10px] font-extrabold text-slate-400 uppercase tracking-wider block mb-1.5">
              Campus Operations &amp; Administration
            </span>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
              {DEMO_ACCOUNTS.filter((a) => a.category === "Campus & Operations").map((acc) => (
                <button
                  key={acc.email}
                  type="button"
                  onClick={() => fillDemo(acc.email)}
                  title={`${acc.desc} (${acc.email})`}
                  className={`text-left px-2.5 py-1.5 rounded-lg border text-xs transition-all flex flex-col ${acc.badgeColor}`}
                >
                  <span className="font-bold flex items-center gap-1 truncate">
                    <span>{acc.icon}</span> {acc.label}
                  </span>
                  <span className="text-[10px] opacity-75 font-mono truncate">{acc.email}</span>
                </button>
              ))}
            </div>
          </div>

          {/* Group 3: Student Self-Service */}
          <div>
            <span className="text-[10px] font-extrabold text-slate-400 uppercase tracking-wider block mb-1.5">
              Student Self-Service
            </span>
            <div className="grid grid-cols-1 gap-2">
              {DEMO_ACCOUNTS.filter((a) => a.category === "Student Portal").map((acc) => (
                <button
                  key={acc.email}
                  type="button"
                  onClick={() => fillDemo(acc.email)}
                  title={`${acc.desc} (${acc.email})`}
                  className={`text-left px-3 py-2 rounded-xl border text-xs transition-all flex items-center justify-between ${acc.badgeColor}`}
                >
                  <div className="flex items-center gap-2">
                    <span className="text-base">{acc.icon}</span>
                    <div>
                      <div className="font-bold flex items-center gap-2">
                        <span>{acc.label}</span>
                        <span className="text-[10px] bg-emerald-200/60 px-1.5 py-0.5 rounded font-medium text-emerald-900">
                          {acc.role}
                        </span>
                      </div>
                      <div className="text-[10px] opacity-75">{acc.desc}</div>
                    </div>
                  </div>
                  <span className="text-[11px] font-mono font-semibold opacity-90 hidden sm:inline">
                    {acc.email}
                  </span>
                </button>
              ))}
            </div>
          </div>
        </div>
        )}
      </div>
    </div>
  );
}
