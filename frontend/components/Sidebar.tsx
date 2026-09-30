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
  college_name?: string | null;
  college_code?: string | null;
  college_logo_url?: string | null;
}

export function Sidebar({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<UserMe | null>(null);
  const [loading, setLoading] = useState(true);
  const [collapsed, setCollapsed] = useState(false);
  const pathname = usePathname();
  const router = useRouter();

  useEffect(() => {
    let active = true;
    if (pathname === "/login" || pathname === "/signup") {
      setLoading(false);
      return;
    }

    setLoading(true);
    const loadMe = () => {
      api.me()
        .then((data: UserMe) => {
          if (active) setUser(data);
        })
        .catch(() => {
          if (active) setUser(null);
        })
        .finally(() => {
          if (active) setLoading(false);
        });
    };

    loadMe();

    if (typeof window !== "undefined") {
      localStorage.setItem("obe_academic_year", "2026-2027");
      window.dispatchEvent(new Event("academic_year_changed"));
      window.addEventListener("user_updated", loadMe);
    }

    return () => {
      active = false;
      if (typeof window !== "undefined") {
        window.removeEventListener("user_updated", loadMe);
      }
    };
  }, [pathname]);

  async function handleLogout() {
    try {
      await api.logout();
    } catch {}
    setUser(null);
    router.push("/login");
  }

  const [academicYear, setAcademicYear] = useState("2026-2027");

  function handleYearChange(year: string) {
    setAcademicYear(year);
    try {
      localStorage.setItem("obe_academic_year", year);
    } catch {}
    if (typeof window !== "undefined") {
      window.dispatchEvent(new Event("academic_year_changed"));
    }
  }

  // Don't render sidebar on login, signup, public survey fill pages, or for super admin
  const isSuperAdmin = user?.role?.toUpperCase() === "SUPER_ADMIN" || pathname.startsWith("/colleges");
  const isPublicPage = pathname === "/login" || pathname === "/signup" || pathname.includes("/fill");

  if (loading || isPublicPage || isSuperAdmin) {
    return <>{children}</>;
  }

  const menuSections = [
    {
      title: "COLLEGE HUB",
      items: [
        { label: "Dashboard Hub", href: "/dashboard", icon: "📊" },
      ],
    },
    {
      title: "ACADEMIC HIERARCHY & GOVERNANCE",
      items: [
        { label: "Org & Depts", href: "/org", icon: "🏢" },
        { label: "Courses & Matrix", href: "/courses", icon: "📚" },
        { label: "Pending Approvals", href: "/workflows/pending", icon: "🛡️" },
        { label: "Students & Roster", href: "/students", icon: "🎓" },
        { label: "Faculty Assignments", href: "/users", icon: "👥" },
      ],
    },
    {
      title: "MARKS & ATTAINMENT",
      items: [
        { label: "Assessments & Marks", href: "/assessments", icon: "📝" },
        { label: "Rubrics Templates", href: "/rubrics", icon: "📋" },
        { label: "CO-PO Attainment", href: "/attainment", icon: "🎯" },
        { label: "Indirect Surveys", href: "/surveys", icon: "📋" },
      ],
    },

    {
      title: "AI REMEDIATION & CQI",
      items: [
        { label: "AI Student Remediation", href: "/remediation", icon: "🤖" },
        { label: "CQI Action Center", href: "/cqi", icon: "⚡" },
        { label: "BoS Curriculum Log", href: "/cqi?tab=bos", icon: "📋" },
        { label: "NAAC SSR Narrative", href: "/cqi/ssr", icon: "✍️" },
      ],
    },
  ];

  if (user?.role?.toUpperCase() === "IQAC") {
    menuSections.push({
      title: "ADMINISTRATION",
      items: [{ label: "Users & Access", href: "/users", icon: "⚙️" }],
    });
  }

  return (
    <div className="flex min-h-screen bg-[#090d16] text-slate-100 relative">
      {/* Sidebar Navigation */}
      <aside
        className={`sticky top-0 h-screen flex flex-col justify-between glass-panel border-r border-slate-800/80 transition-all duration-300 z-40 ${
          collapsed ? "w-20 p-3" : "w-64 p-5"
        }`}
      >
        <div className="space-y-5">
          {/* Header Brand & Toggle */}
          <div className="flex items-center justify-between border-b border-slate-800 pb-3">
            {!collapsed && (
              <div className="flex items-center gap-3 overflow-hidden">
                {user?.college_logo_url ? (
                  <img
                    src={user.college_logo_url}
                    alt={user.college_name || "College Logo"}
                    className="h-10 w-10 shrink-0 rounded-xl object-cover border border-purple-500/30 shadow-md"
                  />
                ) : (
                  <div className="h-10 w-10 shrink-0 rounded-xl bg-gradient-to-tr from-blue-600 via-indigo-500 to-purple-500 flex items-center justify-center font-extrabold text-sm text-white shadow-lg shadow-indigo-500/30">
                    🏫
                  </div>
                )}
                <div className="truncate">
                  <h2 className="font-extrabold text-sm text-white tracking-tight truncate">
                    {user?.college_name ? user.college_name.trim().split(/\s+/)[0] : user?.college_code || "College Portal"}
                  </h2>
                  <span className="px-2 py-0.5 text-[9px] font-bold uppercase rounded-full bg-purple-500/15 border border-purple-500/30 text-purple-300">
                    {user?.role?.replace("_", " ")}
                  </span>
                </div>
              </div>
            )}

            <button
              onClick={() => setCollapsed(!collapsed)}
              className="p-1.5 rounded-xl bg-slate-900 border border-slate-800 text-slate-400 hover:text-white transition-all mx-auto"
              title={collapsed ? "Expand Sidebar" : "Collapse Sidebar"}
            >
              {collapsed ? "▶" : "◀"}
            </button>
          </div>

          {/* Navigation Links */}
          <nav className="space-y-4 overflow-y-auto max-h-[calc(100vh-250px)] pr-1">
            {menuSections.map((section, idx) => (
              <div key={idx} className="space-y-1.5">
                {!collapsed && (
                  <p className="text-[10px] font-bold text-slate-500 uppercase tracking-wider px-2">
                    {section.title}
                  </p>
                )}
                <div className="space-y-1">
                  {section.items.map((item) => {
                    const active = pathname === item.href || (item.href !== "/dashboard" && pathname.startsWith(item.href + "/"));
                    return (
                      <Link
                        key={item.href}
                        href={item.href}
                        className={`flex items-center gap-3 px-3 py-2.5 rounded-xl text-xs font-bold transition-all ${
                          active
                            ? "bg-purple-600/20 text-purple-300 border border-purple-500/30 shadow-md"
                            : "text-slate-400 hover:text-slate-200 hover:bg-slate-900/60"
                        } ${collapsed ? "justify-center" : ""}`}
                        title={collapsed ? item.label : undefined}
                      >
                        <span className="text-base">{item.icon}</span>
                        {!collapsed && <span>{item.label}</span>}
                      </Link>
                    );
                  })}
                </div>
              </div>
            ))}
          </nav>
        </div>

        {/* Footer User Profile & Logout */}
        <div className="border-t border-slate-800 pt-3 space-y-3">
          {!collapsed && user && (
            <div className="p-3 rounded-2xl bg-slate-900/90 border border-slate-800 text-xs space-y-0.5 truncate">
              <p className="font-bold text-slate-200 truncate">{user.email}</p>
              <p className="text-[10px] text-purple-400 font-semibold uppercase">{user.role}</p>
            </div>
          )}

          <button
            onClick={handleLogout}
            className={`w-full py-2.5 rounded-xl text-xs font-semibold bg-rose-500/10 hover:bg-rose-500/20 text-rose-300 border border-rose-500/30 transition-all flex items-center justify-center gap-2 ${
              collapsed ? "p-2" : "px-4"
            }`}
            title="Sign Out"
          >
            <span>🚪</span>
            {!collapsed && <span>Sign Out</span>}
          </button>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col min-w-0 overflow-x-hidden">
        {/* Top Header Bar with College Full Name & Academic Year */}
        <header className="sticky top-0 z-30 glass-panel border-b border-slate-800/80 px-6 py-3 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <span className="text-base font-extrabold text-white tracking-tight flex items-center gap-2">
              <span>🏫</span>
              <span>{user?.college_name ? user.college_name : "Autonomous College Workspace"}</span>
            </span>
          </div>

          <div className="flex items-center gap-4">
            {/* Header Academic Year Selector Pill */}
            <div className="flex items-center gap-2 px-3 py-1.5 rounded-full bg-slate-900 border border-slate-800 text-xs">
              <span className="text-[10px] font-extrabold text-slate-400 uppercase">📅 Academic Year:</span>
              <select
                value={academicYear}
                onChange={(e) => handleYearChange(e.target.value)}
                className="bg-transparent text-purple-300 font-extrabold cursor-pointer focus:outline-none"
              >
                <option value="2026-2027" className="bg-slate-900 text-white">2026 - 2027 (Active)</option>
                <option value="2025-2026" className="bg-slate-900 text-white">2025 - 2026 (Past)</option>
                <option value="2024-2025" className="bg-slate-900 text-white">2024 - 2025 (Archived)</option>
                <option value="2027-2028" className="bg-slate-900 text-white">2027 - 2028 (Upcoming)</option>
              </select>
            </div>

            {user && (
              <div className="hidden sm:flex items-center gap-2 text-xs">
                <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse"></span>
                <span className="font-bold text-slate-200">{user.email}</span>
                <span className="px-2 py-0.5 text-[9px] font-bold uppercase rounded-full bg-purple-500/15 border border-purple-500/30 text-purple-300">
                  {user.role}
                </span>
              </div>
            )}
          </div>
        </header>

        <main className="flex-1 p-2">{children}</main>
      </div>
    </div>
  );
}
