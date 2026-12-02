"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { api } from "@/lib/api";
import { isPublicAppRoute } from "@/lib/publicRoutes";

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
    if (isPublicAppRoute(pathname)) {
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

  if (isPublicAppRoute(pathname) || loading || !user || user.role?.toUpperCase() !== "SUPER_ADMIN") return null;

  return (
    <header className="sticky top-0 z-50 breeze-topbar px-6 py-3.5 shadow-sm print:hidden">
      <div className="max-w-7xl mx-auto flex items-center justify-between">
        {/* Brand Logo */}
        <Link href="/" className="flex items-center gap-3 group">
          <div className="h-10 w-10 rounded-xl bg-[#423A8E] flex items-center justify-center font-extrabold text-base text-white shadow-md shadow-[#423A8E]/30 group-hover:scale-105 transition-transform">
            CP
          </div>
          <div>
            <span className="font-extrabold text-xl tracking-tight text-white">
              Campus<span className="text-[#00CCCD]">Pulse</span>
            </span>
            <span className="ml-2 px-2 py-0.5 text-[10px] font-semibold tracking-wide uppercase rounded-full bg-[#423A8E] text-white hidden sm:inline-block">
              Campus SaaS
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
                    ? "bg-[#423A8E] text-white"
                    : "text-slate-300 hover:text-[#00CCCD]"
                }`}
              >
                ⚡ Institutions
              </Link>
              <Link
                href="/colleges/analytics"
                className={`px-3 py-1.5 rounded-lg transition-colors font-semibold ${
                  pathname === "/colleges/analytics"
                    ? "bg-[#423A8E] text-white"
                    : "text-slate-300 hover:text-[#00CCCD]"
                }`}
              >
                📊 Revenue & Tiers
              </Link>
              <Link
                href="/colleges/audit"
                className={`px-3 py-1.5 rounded-lg transition-colors font-semibold ${
                  pathname === "/colleges/audit"
                    ? "bg-[#423A8E] text-white"
                    : "text-slate-300 hover:text-[#00CCCD]"
                }`}
              >
                📜 Security & Audit
              </Link>
              <Link
                href="/guide"
                className={`px-3 py-1.5 rounded-lg transition-colors font-semibold ${
                  pathname === "/guide"
                    ? "bg-[#423A8E] text-white"
                    : "text-slate-300 hover:text-[#00CCCD]"
                }`}
              >
                📖 Master Feature Guide
              </Link>
            </div>
          ) : (
            <div className="flex items-center gap-2">
              <span className="px-3 py-1 rounded-full text-xs font-semibold bg-[#423A8E]/30 border border-[#00CCCD]/40 text-[#00CCCD] flex items-center gap-1.5">
                <span className="w-2 h-2 rounded-full bg-[#00CCCD] animate-pulse"></span>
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
                <span className="text-xs font-bold text-slate-100">{user.email}</span>
                <span className="text-[10px] font-semibold text-[#00CCCD] uppercase tracking-wider">
                  {user.role.replace("_", " ")}
                </span>
              </div>

              {/* Sign Out Button */}
              <button
                onClick={handleLogout}
                className="px-4 py-2 rounded-xl text-xs font-semibold bg-[#DC3545] hover:bg-[#bb2d3b] text-white transition-all active:scale-95 flex items-center gap-1.5"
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
              className="px-5 py-2.5 rounded-xl text-xs font-semibold bg-[#00CCCD] text-slate-950 hover:bg-[#00b5b6] transition-all shadow-md active:scale-95"
            >
              Sign In / Portal
            </Link>
          )}
        </div>
      </div>
    </header>
  );
}
