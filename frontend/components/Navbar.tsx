"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { api } from "@/lib/api";

interface UserMe {
  id: number;
  email: string;
  role: "SUPER_ADMIN" | "IQAC" | "HOD" | "FACULTY";
  college_id: number | null;
}

export function Navbar() {
  const [user, setUser] = useState<UserMe | null>(null);
  const [loading, setLoading] = useState(true);
  const pathname = usePathname();
  const router = useRouter();

  useEffect(() => {
    let active = true;
    if (pathname === "/login") {
      setUser(null);
      setLoading(false);
      return;
    }

    api
      .me()
      .then((data: UserMe) => {
        if (active) {
          setUser(data);
          setLoading(false);
        }
      })
      .catch(() => {
        if (active) {
          setUser(null);
          setLoading(false);
        }
      });

    return () => {
      active = false;
    };
  }, [pathname]);

  async function handleLogout() {
    try {
      await api.logout();
    } catch {
      // Ignored
    } finally {
      setUser(null);
      router.push("/login");
    }
  }

  if (pathname === "/login" || loading || !user || user.role?.toUpperCase() !== "SUPER_ADMIN") return null;

  return (
    <header className="sticky top-0 z-50 glass-panel border-b border-slate-800/80 px-6 py-3.5">
      <div className="max-w-7xl mx-auto flex items-center justify-between">
        {/* Brand Logo */}
        <Link href="/" className="flex items-center gap-3 group">
          <div className="h-10 w-10 rounded-xl bg-gradient-to-tr from-blue-600 via-indigo-500 to-purple-500 flex items-center justify-center font-bold text-xl text-white shadow-lg shadow-indigo-500/30 group-hover:scale-105 transition-transform">
            O
          </div>
          <div>
            <span className="font-extrabold text-xl tracking-tight text-white">
              OBE<span className="text-blue-500">Platform</span>
            </span>
            <span className="ml-2 px-2 py-0.5 text-[10px] font-semibold tracking-wide uppercase rounded-full gradient-badge text-purple-300 hidden sm:inline-block">
              Arts & Science SaaS
            </span>
          </div>
        </Link>

        {/* Dynamic Navigation Links based on Role */}
        <nav className="hidden md:flex items-center gap-6 text-sm font-medium text-slate-300">
          {user?.role?.toUpperCase() === "SUPER_ADMIN" ? (
            <div className="flex items-center gap-2">
              <Link
                href="/colleges"
                className={`px-3 py-1.5 rounded-lg transition-colors font-semibold ${
                  pathname === "/colleges"
                    ? "bg-purple-500/15 text-purple-300 border border-purple-500/30"
                    : "text-slate-400 hover:text-purple-300"
                }`}
              >
                ⚡ Institutions
              </Link>
              <Link
                href="/colleges/analytics"
                className={`px-3 py-1.5 rounded-lg transition-colors font-semibold ${
                  pathname === "/colleges/analytics"
                    ? "bg-purple-500/15 text-purple-300 border border-purple-500/30"
                    : "text-slate-400 hover:text-purple-300"
                }`}
              >
                📊 Revenue & Tiers
              </Link>
              <Link
                href="/colleges/audit"
                className={`px-3 py-1.5 rounded-lg transition-colors font-semibold ${
                  pathname === "/colleges/audit"
                    ? "bg-purple-500/15 text-purple-300 border border-purple-500/30"
                    : "text-slate-400 hover:text-purple-300"
                }`}
              >
                📜 Security & Audit
              </Link>
            </div>
          ) : (
            <div className="flex items-center gap-2">
              <span className="px-3 py-1 rounded-full text-xs font-semibold bg-purple-500/10 border border-purple-500/20 text-purple-300 flex items-center gap-1.5">
                <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse"></span>
                Autonomous College Workspace
              </span>
            </div>
          )}
        </nav>

        {/* User Auth Info & Logout Button */}
        <div className="flex items-center gap-4">
          {loading ? (
            <div className="w-24 h-8 bg-slate-800/60 rounded-xl animate-pulse"></div>
          ) : user ? (
            <div className="flex items-center gap-3">
              {/* User Email & Role Badge */}
              <div className="hidden sm:flex flex-col items-end">
                <span className="text-xs font-bold text-slate-200">{user.email}</span>
                <span className="text-[10px] font-semibold text-purple-400 uppercase tracking-wider">
                  {user.role.replace("_", " ")}
                </span>
              </div>

              {/* Sign Out Button */}
              <button
                onClick={handleLogout}
                className="px-4 py-2 rounded-xl text-xs font-semibold bg-rose-500/10 hover:bg-rose-500/20 text-rose-300 border border-rose-500/30 transition-all active:scale-95 flex items-center gap-1.5"
              >
                <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M17 16l4-4m0 0l-4-4m4 4H7m6 4v1a3 3 0 01-3 3H6a3 3 0 01-3-3V7a3 3 0 013-3h4a3 3 0 013 3v1" />
                </svg>
                Sign Out
              </button>
            </div>
          ) : (
            <Link
              href="/login"
              className="px-5 py-2.5 rounded-xl text-xs font-semibold bg-gradient-to-r from-blue-600 via-indigo-600 to-purple-600 text-white hover:opacity-95 transition-all shadow-md shadow-indigo-600/30 active:scale-95"
            >
              Sign In / Portal
            </Link>
          )}
        </div>
      </div>
    </header>
  );
}
