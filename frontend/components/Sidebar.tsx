"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { api } from "@/lib/api";
import { isPublicAppRoute } from "@/lib/publicRoutes";
import { ExcelSyncModal } from "./ExcelSyncModal";

interface UserMe {
  id: number;
  email: string;
  role: "SUPER_ADMIN" | "IQAC" | "HOD" | "FACULTY" | "MODULE_COORDINATOR" | "BOS";
  college_id: number | null;
  college_name?: string | null;
  college_code?: string | null;
  college_logo_url?: string | null;
  institution_config?: {
    institution_type: string;
    terminology?: Record<string, string>;
    enabled_modules?: Record<string, boolean>;
  } | null;
  custom_role?: {
    id: number;
    code: string;
    display_name: string;
    portal_scope: string;
  } | null;
  portal_scope?: string | null;
  effective_role_label?: string | null;
  permissions?: string[] | null;
  linked_student_id?: number | null;
}

export function Sidebar({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<UserMe | null>(null);
  const [loading, setLoading] = useState(true);
  const [collapsed, setCollapsed] = useState(false);
  const [isExcelModalOpen, setIsExcelModalOpen] = useState(false);
  const loadedUserRef = useRef(false);
  const pathname = usePathname();
  const router = useRouter();

  useEffect(() => {
    let active = true;
    if (isPublicAppRoute(pathname)) {
      loadedUserRef.current = false;
      setUser(null);
      setLoading(false);
      return;
    }

    const loadMe = (showLoading = false) => {
      if (showLoading) setLoading(true);
      api.me()
        .then((data: UserMe) => {
          if (active) {
            loadedUserRef.current = true;
            setUser(data);
          }
        })
        .catch(() => {
          if (active) {
            loadedUserRef.current = false;
            setUser(null);
          }
        })
        .finally(() => {
          if (active) setLoading(false);
        });
    };

    if (!loadedUserRef.current) {
      loadMe(true);
    }

    const onUserUpdated = () => {
      loadMe(false);
    };

    if (typeof window !== "undefined") {
      localStorage.setItem("obe_academic_year", "2026-2027");
      window.dispatchEvent(new Event("academic_year_changed"));
      window.addEventListener("user_updated", onUserUpdated);
    }

    return () => {
      active = false;
      if (typeof window !== "undefined") {
        window.removeEventListener("user_updated", onUserUpdated);
      }
    };
  }, [pathname]);

  async function handleLogout() {
    try {
      await api.logout();
    } catch { }
    setUser(null);
    router.push("/login");
  }

  const [academicYear, setAcademicYear] = useState("2026-2027");
  const [searchQuery, setSearchQuery] = useState("");
  const [openGroupId, setOpenGroupId] = useState<string | null>(null);

  function handleYearChange(year: string) {
    setAcademicYear(year);
    try {
      localStorage.setItem("obe_academic_year", year);
    } catch { }
    if (typeof window !== "undefined") {
      window.dispatchEvent(new Event("academic_year_changed"));
    }
  }

  // Don't render sidebar on public landing/legal/auth pages or for super admin
  const isSuperAdmin = user?.role?.toUpperCase() === "SUPER_ADMIN" || pathname.startsWith("/colleges");
  const isPublicPage = isPublicAppRoute(pathname);

  const terms = user?.institution_config?.terminology || {};
  const enabledMods = user?.institution_config?.enabled_modules || {};
  const userPerms = user?.permissions || null;
  const isSchoolMode = user?.institution_config?.institution_type === "SCHOOL_K12";
  const isSelfPortal = user?.portal_scope === "STUDENT" || user?.portal_scope === "PARENT";

  const hasPerm = (required?: string[]) => {
    if (!required || required.length === 0) return true;
    if (!userPerms) return true;
    if (userPerms.includes("*")) return true;
    return required.some((reqKey) => {
      if (userPerms.includes(reqKey)) return true;
      const prefix = reqKey.split(".")[0];
      return userPerms.includes(`${prefix}.*`);
    });
  };

  const isModEnabled = (modKey?: string) => {
    if (!modKey) return true;
    if (Object.keys(enabledMods).length === 0) return true;
    return enabledMods[modKey] !== false;
  };

  type NavItem = { label: string; href: string; icon: string; mod?: string; perms?: string[]; keywords?: string };
  type NavGroup = { id: string; title: string; icon: string; items: NavItem[] };

  const pinnedItemsRaw: NavItem[] = [
    { label: "Dashboard Hub", href: "/dashboard", icon: "📊", keywords: "home overview kpi" },
    ...(user?.linked_student_id
      ? [
        {
          label: "My 360° Profile & Docs",
          href: `/students/${user.linked_student_id}`,
          icon: "🪪",
          mod: "sis",
          perms: ["sis.self.view", "sis.profiles.view"],
          keywords: "profile marksheet document id card",
        },
      ]
      : []),
  ];

  const rawGroups: NavGroup[] = [
    {
      id: "academics",
      title: "Academics & Timetable",
      icon: "📅",
      items: [
        { label: "Admissions & Enrolment", href: "/admissions", icon: "📥", mod: "admissions", perms: ["admissions.import.manage"], keywords: "merit application seat" },
        { label: "Timetable & Course Reg", href: "/timetable", icon: "🗓️", mod: "timetable", perms: ["timetable.manage", "timetable.view", "timetable.register_self"], keywords: "schedule slot calendar" },
        { label: "Attendance & Alerts", href: "/attendance", icon: "⏱️", mod: "attendance", perms: ["attendance.sessions.manage"], keywords: "present absent condonation" },
        { label: "LMS & Lesson Plans", href: "/lms", icon: "📖", mod: "lms", perms: ["lms.manage", "lms.view"], keywords: "assignments modules syllabus lesson plan" },
        { label: "Examinations & Seating", href: "/examinations", icon: "📝", mod: "examinations", perms: ["examinations.manage", "examinations.view"], keywords: "hall ticket arrears backlog revaluation" },
      ],
    },
    {
      id: "campus",
      title: "Campus & Finance",
      icon: "💳",
      items: [
        { label: "Fees & Finance", href: "/finance", icon: "💰", mod: "finance", perms: ["finance.structures.manage", "finance.payments.collect"], keywords: "tuition receipt scholarship ledger" },
        { label: "Library Circulation", href: "/library", icon: "📚", mod: "library", perms: ["library.circulation.issue", "library.view"], keywords: "books issue return fine borrow" },
        { label: "Book Catalog & E-Library", href: "/library/catalog", icon: "🗂️", mod: "library", perms: ["library.catalog.manage", "library.circulation.issue", "library.view"], keywords: "catalog isbn books copies shelf" },
        { label: "Hostel Management", href: "/hostel", icon: "🏨", mod: "campus_services", perms: ["campus.hostel.manage", "campus.services.view_own"], keywords: "hostel room bed warden mess gatepass" },
        { label: "Transport & Bus Routes", href: "/transport", icon: "🚌", mod: "campus_services", perms: ["campus.transport.manage", "campus.services.view_own"], keywords: "bus route vehicle driver stop pickup" },
        { label: "Welfare & Grievances", href: "/welfare", icon: "🤝", mod: "welfare", perms: ["welfare.mentoring.manage", "welfare.mentoring.view_assigned", "welfare.grievance.resolve", "welfare.grievance.submit"], keywords: "mentor counselling ptm complaint" },
      ],
    },
    {
      id: "governance",
      title: "Structure & Users",
      icon: "🏛️",
      items: [
        { label: isSchoolMode ? "Institution, Wings & Classes" : "Vision & Org Structure", href: "/org", icon: "🏛️", perms: ["institution.config.manage", "obe.academics.manage"], keywords: "department program regulation vision mission" },
        { label: "Outcomes (PEO / PO / PSO)", href: "/outcomes", icon: "🎯", mod: "obe", perms: ["obe.academics.manage"], keywords: "program outcomes objectives" },
        { label: `${terms.courses || "Courses"} & Matrix`, href: "/courses", icon: "📘", mod: "obe", perms: ["obe.academics.manage"], keywords: "co po pso articulation matrix syllabus" },
        { label: "Pending Approvals", href: "/workflows/pending", icon: "🛡️", mod: "obe", perms: ["obe.academics.manage"], keywords: "workflow review signoff" },
        { label: "Students, Profiles & Docs", href: "/students", icon: "🎓", mod: "sis", perms: ["sis.profiles.view", "obe.academics.manage"], keywords: "sis student directory roster" },
        { label: `${terms.faculty || "Faculty"} Directory`, href: "/faculty", icon: "👨‍🏫", perms: ["obe.academics.manage", "timetable.view", "timetable.manage", "institution.roles.manage"], keywords: "faculty teachers staff directory list qualifications" },
        { label: isSchoolMode ? "Teachers, Roles & Access" : "Faculty, Roles & Access", href: "/users", icon: "👥", perms: ["institution.roles.manage"], keywords: "rbac permissions staff roles" },
      ],
    },
    {
      id: "marks_obe",
      title: "Exams, Marks & OBE",
      icon: "🎯",
      items: [
        { label: "Assessments & Marks", href: "/assessments", icon: "📝", mod: "obe", perms: ["obe.academics.manage"], keywords: "question paper marks entry mid sem" },
        { label: "Rubrics Templates", href: "/rubrics", icon: "📋", mod: "obe", perms: ["obe.academics.manage"], keywords: "viva lab evaluation criteria" },
        { label: "CO-PO Attainment", href: "/attainment", icon: "📈", mod: "obe", perms: ["obe.academics.manage"], keywords: "direct indirect target calculation" },
        { label: "PO / PEO / YoY Trends", href: "/attainment/trends", icon: "🏆", mod: "obe", perms: ["obe.academics.manage"], keywords: "po peo pso yoy trends rollup" },
        { label: "Indirect Surveys", href: "/surveys", icon: "🗳️", mod: "obe", perms: ["obe.academics.manage"], keywords: "course exit alumni employer survey" },
        { label: "AI Student Remediation", href: "/remediation", icon: "🤖", mod: "obe", perms: ["obe.academics.manage"], keywords: "slow learners diagnostics bloom" },
      ],
    },
    {
      id: "quality_research",
      title: "Quality, NAAC & Research",
      icon: "⚡",
      items: [
        { label: "CQI Action Center", href: "/cqi", icon: "⚡", mod: "obe", perms: ["obe.academics.manage"], keywords: "continuous improvement action plan" },
        { label: "BoS Curriculum Log", href: "/cqi/bos", icon: "📋", mod: "obe", perms: ["obe.academics.manage"], keywords: "board of studies revision minutes" },
        { label: "NAAC SSR Narrative", href: "/cqi/ssr", icon: "✍️", mod: "obe", perms: ["obe.academics.manage", "compliance.export"], keywords: "ssr iqac qualitative draft" },
        { label: "Accreditation & Compliance", href: "/compliance", icon: "🏛️", mod: "compliance", perms: ["compliance.export"], keywords: "nirf nba aishe export" },
        { label: "Research & PG Supervision", href: "/research", icon: "🔬", mod: "research", perms: ["research.manage", "research.view", "research.publications.manage", "research.grants.manage", "research.scholars.supervise"], keywords: "phd grants scopus patents publications" },
      ],
    },
    {
      id: "hr_admin",
      title: "HR, Admin & Alumni",
      icon: "👔",
      items: [
        { label: "HR, Leave & Payroll", href: "/hr", icon: "💼", mod: "hr", perms: ["hr.staff.manage", "hr.leave.approve", "hr.payroll.run", "hr.leave.apply_own", "hr.payslip.view_own"], keywords: "salary payslip leave appraisal staff" },
        { label: "Administration & DMS", href: "/administration", icon: "🗄️", mod: "administration", perms: ["administration.assets.manage", "administration.vendors.manage", "administration.dms.manage", "admin.assets.manage", "admin.vendors.manage", "admin.purchase.approve", "admin.dms.manage", "admin.dms.view"], keywords: "assets purchase requisition vendor documents" },
        { label: "Placements & Career", href: "/placements", icon: "🚀", mod: "placements", perms: ["placements.manage"], keywords: "jobs drives companies offers" },
        { label: "Alumni & Outreach", href: "/alumni", icon: "🎓", mod: "alumni", perms: ["alumni.manage", "alumni.view", "alumni.directory.manage", "alumni.events.manage", "alumni.contributions.manage"], keywords: "mentorship donations events chapters" },
      ],
    },
  ];

  const filterItem = (item: NavItem) => {
    if (!isModEnabled(item.mod)) return false;
    if (isSelfPortal && item.href === "/dashboard") return true;
    return hasPerm(item.perms);
  };

  const pinnedItems = pinnedItemsRaw.filter(filterItem);

  const menuGroups = rawGroups
    .map((group) => ({
      ...group,
      items: group.items.filter(filterItem),
    }))
    .filter((group) => group.items.length > 0);

  const allMenuItems = [...pinnedItems, ...menuGroups.flatMap((g) => g.items)];

  const isItemActive = (item: { href: string; label: string }) => {
    if (item.href.includes("?")) {
      const [base, query] = item.href.split("?");
      if (typeof window !== "undefined") {
        return pathname === base && window.location.search.includes(query);
      }
      return false;
    }

    if (pathname === item.href) {
      if (typeof window !== "undefined" && window.location.search.includes("tab=bos") && item.href === "/cqi") {
        return false;
      }
      return true;
    }

    const exactMatchExists = allMenuItems.some((i) => i.href === pathname);
    if (exactMatchExists) {
      return false;
    }

    if (item.href !== "/dashboard" && item.href !== "/" && pathname.startsWith(item.href + "/")) {
      return true;
    }

    return false;
  };

  // Determine which dropdown group owns the currently active route
  const activeGroupId =
    menuGroups.find((g) => g.items.some((item) => isItemActive(item)))?.id ?? null;

  // Automatically expand the dropdown containing the current route on navigation
  useEffect(() => {
    if (!loading && !isPublicPage && !isSuperAdmin && activeGroupId) {
      setOpenGroupId(activeGroupId);
    }
  }, [loading, isPublicPage, isSuperAdmin, activeGroupId]);

  if (loading || isPublicPage || isSuperAdmin) {
    return <>{children}</>;
  }

  const normalizedQuery = searchQuery.trim().toLowerCase();
  const isSearching = normalizedQuery.length > 0;

  const filteredPinned = isSearching
    ? pinnedItems.filter(
      (i) =>
        i.label.toLowerCase().includes(normalizedQuery) ||
        (i.keywords && i.keywords.toLowerCase().includes(normalizedQuery))
    )
    : pinnedItems;

  const visibleGroups = isSearching
    ? menuGroups
      .map((g) => ({
        ...g,
        items: g.items.filter(
          (i) =>
            g.title.toLowerCase().includes(normalizedQuery) ||
            i.label.toLowerCase().includes(normalizedQuery) ||
            (i.keywords && i.keywords.toLowerCase().includes(normalizedQuery))
        ),
      }))
      .filter((g) => g.items.length > 0)
    : menuGroups;

  const totalGroupItems = menuGroups.reduce((sum, g) => sum + g.items.length, 0);
  const autoExpandAllSmallRole = menuGroups.length <= 2 && totalGroupItems <= 6;
  const isExternalPortal = user?.portal_scope === "STUDENT" || user?.portal_scope === "PARENT";
  const roleBadgeLabel =
    user?.effective_role_label ||
    user?.custom_role?.display_name ||
    (user?.portal_scope === "STUDENT"
      ? "Student Portal"
      : user?.portal_scope === "PARENT"
        ? "Parent Portal"
        : user?.role?.replace(/_/g, " "));

  return (
    <div className="flex min-h-screen bg-[#f4f6fa] text-[#1e2432] relative">
      {/* Breeze Light Periwinkle Sidebar Navigation */}
      <aside
        className={`sticky top-0 h-screen flex flex-col justify-between breeze-sidebar transition-all duration-300 z-40 print:hidden ${collapsed ? "w-20 p-3" : "w-64 p-4"
          }`}
      >
        <div className="flex flex-col min-h-0 flex-1 space-y-3">
          {/* Header Brand & Toggle */}
          <div className="flex items-center justify-between border-b border-[#b9cde8] pb-3 shrink-0">
            {!collapsed && (
              <div className="flex items-center gap-3 overflow-hidden">
                {user?.college_logo_url ? (
                  <img
                    src={user.college_logo_url}
                    alt={user.college_name || "College Logo"}
                    className="h-10 w-10 shrink-0 rounded-xl object-cover border border-[#423A8E]/30 shadow-sm bg-white"
                  />
                ) : (
                  <div className="h-10 w-10 shrink-0 rounded-xl bg-[#423A8E] flex items-center justify-center font-extrabold text-sm text-white shadow-md shadow-[#423A8E]/25">
                    🏫
                  </div>
                )}
                <div className="truncate">
                  <h2 className="font-extrabold text-sm text-[#1e2432] tracking-tight truncate">
                    {user?.college_name ? user.college_name.trim().split(/\s+/)[0] : user?.college_code || "College Portal"}
                  </h2>
                  <span className="inline-block px-2 py-0.5 text-[9px] font-bold uppercase rounded-full bg-[#ec4899] text-white shadow-xs">
                    {roleBadgeLabel}
                  </span>
                </div>
              </div>
            )}

            <button
              onClick={() => setCollapsed(!collapsed)}
              className="p-1.5 rounded-xl bg-white/80 border border-[#b9cde8] text-[#423A8E] hover:bg-white transition-all mx-auto shadow-xs cursor-pointer"
              title={collapsed ? "Expand Sidebar" : "Collapse Sidebar"}
              aria-label={collapsed ? "Expand Sidebar" : "Collapse Sidebar"}
            >
              {collapsed ? "▶" : "◀"}
            </button>
          </div>

          {/* Quick Module Filter */}
          {!collapsed && (
            <div className="relative shrink-0">
              <span className="absolute left-2.5 top-1/2 -translate-y-1/2 text-xs text-[#526484] pointer-events-none">
                🔍
              </span>
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Quick find module..."
                aria-label="Quick find module"
                className="w-full pl-8 pr-7 py-1.5 rounded-xl bg-white/80 border border-[#b9cde8] text-xs font-medium text-[#1e2432] placeholder-[#64748b] focus:bg-white focus:border-[#423A8E] focus:outline-none transition"
              />
              {isSearching && (
                <button
                  type="button"
                  onClick={() => setSearchQuery("")}
                  className="absolute right-2 top-1/2 -translate-y-1/2 text-xs font-bold text-slate-400 hover:text-[#423A8E]"
                  aria-label="Clear search"
                >
                  ✕
                </button>
              )}
            </div>
          )}

          {/* Compact Navigation: Pinned Core + Collapsible Dropdown Categories */}
          <nav className="flex-1 overflow-y-auto space-y-2 pr-0.5 min-h-0" aria-label="Main navigation">
            {/* Pinned Core Hub Links */}
            {filteredPinned.length > 0 && (
              <div className="space-y-1 pb-1.5 border-b border-[#b9cde8]/70">
                {filteredPinned.map((item) => {
                  const active = isItemActive(item);
                  return (
                    <Link
                      key={item.href}
                      href={item.href}
                      className={`flex items-center gap-3 px-3 py-2.5 rounded-xl text-xs font-bold transition-all ${active
                        ? "bg-white text-[#423A8E] border border-[#423A8E]/25 shadow-sm ring-1 ring-[#423A8E]/10"
                        : "text-[#2d3748] hover:text-[#423A8E] hover:bg-white/65"
                        } ${collapsed ? "justify-center" : ""}`}
                      title={collapsed ? item.label : undefined}
                    >
                      <span className="text-base shrink-0">{item.icon}</span>
                      {!collapsed && <span className="truncate">{item.label}</span>}
                    </Link>
                  );
                })}
              </div>
            )}

            {/* Collapsible Category Dropdowns */}
            {visibleGroups.length === 0 && isSearching && !collapsed && (
              <p className="text-[11px] text-[#526484] font-medium text-center py-4 px-2">
                No modules match &ldquo;{searchQuery}&rdquo;
              </p>
            )}

            <div className="space-y-1">
              {visibleGroups.map((group) => {
                const isGroupActive = activeGroupId === group.id;
                const isOpen = isSearching || autoExpandAllSmallRole || openGroupId === group.id;

                if (collapsed) {
                  return (
                    <button
                      key={group.id}
                      type="button"
                      onClick={() => {
                        setCollapsed(false);
                        setOpenGroupId(group.id);
                      }}
                      className={`w-full flex items-center justify-center p-2.5 rounded-xl text-base transition-all cursor-pointer ${isGroupActive
                        ? "bg-white text-[#423A8E] border border-[#423A8E]/25 shadow-sm"
                        : "text-[#2d3748] hover:bg-white/70 hover:text-[#423A8E]"
                        }`}
                      title={`${group.title} (${group.items.length})`}
                      aria-label={group.title}
                    >
                      <span>{group.icon}</span>
                    </button>
                  );
                }

                return (
                  <div key={group.id} className="space-y-0.5">
                    <button
                      type="button"
                      aria-expanded={isOpen}
                      onClick={() => setOpenGroupId((prev) => (prev === group.id ? null : group.id))}
                      className={`w-full flex items-center justify-between gap-2 px-3 py-2.5 rounded-xl text-xs font-bold transition-all cursor-pointer ${isGroupActive
                        ? "bg-white/90 text-[#423A8E] border border-[#423A8E]/20 shadow-xs"
                        : isOpen
                          ? "bg-white/75 text-[#423A8E]"
                          : "text-[#2d3748] hover:text-[#423A8E] hover:bg-white/60"
                        }`}
                    >
                      <span className="flex items-center gap-2.5 min-w-0">
                        <span className="text-sm shrink-0">{group.icon}</span>
                        <span className="truncate">{group.title}</span>
                      </span>
                      <span className="flex items-center gap-1.5 shrink-0">
                        <span
                          className={`text-[10px] font-bold px-1.5 py-0.5 rounded-md ${isGroupActive || isOpen
                            ? "bg-[#423A8E]/10 text-[#423A8E]"
                            : "bg-white/70 text-[#526484]"
                            }`}
                        >
                          {group.items.length}
                        </span>
                        <svg
                          viewBox="0 0 20 20"
                          fill="currentColor"
                          className={`w-3.5 h-3.5 transition-transform duration-200 ${isOpen ? "rotate-180 text-[#423A8E]" : "rotate-0 text-[#526484]"
                            }`}
                        >
                          <path
                            fillRule="evenodd"
                            d="M5.23 7.21a.75.75 0 011.06.02L10 11.168l3.71-3.938a.75.75 0 111.08 1.04l-4.25 4.5a.75.75 0 01-1.08 0l-4.25-4.5a.75.75 0 01.02-1.06z"
                            clipRule="evenodd"
                          />
                        </svg>
                      </span>
                    </button>

                    {isOpen && (
                      <div className="ml-3.5 pl-2.5 border-l-2 border-[#423A8E]/20 space-y-0.5 py-1">
                        {group.items.map((item) => {
                          const active = isItemActive(item);
                          return (
                            <Link
                              key={item.href}
                              href={item.href}
                              className={`flex items-center gap-2.5 px-2.5 py-2 rounded-lg text-[11.5px] transition-all ${active
                                ? "bg-white text-[#423A8E] font-bold border border-[#423A8E]/25 shadow-xs"
                                : "text-[#334155] font-semibold hover:text-[#423A8E] hover:bg-white/70"
                                }`}
                            >
                              <span className="text-sm shrink-0">{item.icon}</span>
                              <span className="truncate">{item.label}</span>
                            </Link>
                          );
                        })}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </nav>
        </div>

        {/* Footer User Profile & Logout */}
        <div className="border-t border-[#b9cde8] pt-3 space-y-2.5">
          {!collapsed && user && (
            <div className="p-3 rounded-2xl bg-white/85 border border-[#c5d6ee] text-xs space-y-0.5 truncate shadow-xs">
              <p className="font-bold text-[#1e2432] truncate">{user.email}</p>
              <p className="text-[10px] text-[#423A8E] font-extrabold uppercase">{roleBadgeLabel}</p>
            </div>
          )}

          <button
            onClick={handleLogout}
            className={`w-full py-2.5 rounded-xl text-xs font-bold bg-[#DC3545]/10 hover:bg-[#DC3545] text-[#DC3545] hover:text-white border border-[#DC3545]/25 transition-all flex items-center justify-center gap-2 ${collapsed ? "p-2" : "px-4"
              }`}
            title="Sign Out"
          >
            <span>🚪</span>
            {!collapsed && <span>Sign Out</span>}
          </button>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col min-w-0 overflow-x-hidden bg-[#f4f6fa]">
        {/* Breeze Sleek Dark Top Header Bar */}
        <header className="sticky top-0 z-30 breeze-topbar px-6 py-3 flex items-center justify-between shadow-sm print:hidden">
          <div className="flex items-center gap-3">
            <span className="text-base font-extrabold text-white tracking-tight flex items-center gap-2">
              <span>🏫</span>
              <span>{user?.college_name ? user.college_name : "Autonomous College Workspace"}</span>
            </span>
          </div>

          <div className="flex items-center gap-4">
            {/* Header Academic Year Selector Pill */}
            <div className="flex items-center gap-2 px-3 py-1.5 rounded-full bg-[#2a303c] border border-slate-700 text-xs">
              <span className="text-[10px] font-extrabold text-slate-300 uppercase">📅 Academic Year:</span>
              <select
                value={academicYear}
                onChange={(e) => handleYearChange(e.target.value)}
                className="bg-transparent text-[#00CCCD] font-extrabold cursor-pointer focus:outline-none"
              >
                <option value="2026-2027" className="bg-white text-slate-900">2026 - 2027 (Active)</option>
                <option value="2025-2026" className="bg-white text-slate-900">2025 - 2026 (Past)</option>
                <option value="2024-2025" className="bg-white text-slate-900">2024 - 2025 (Archived)</option>
                <option value="2027-2028" className="bg-white text-slate-900">2027 - 2028 (Upcoming)</option>
              </select>
            </div>

            {!isExternalPortal && (
              <button
                onClick={() => setIsExcelModalOpen(true)}
                className="px-3.5 py-1.5 rounded-full bg-[#00CCCD] hover:bg-[#00b5b6] text-slate-950 font-extrabold text-xs transition flex items-center gap-1.5 shadow-sm active:scale-95"
              >
                <span>⚡</span>
                <span>Excel Sync Hub</span>
              </button>
            )}

            {user && (
              <div className="hidden sm:flex items-center gap-2 text-xs">
                <span className="w-2 h-2 rounded-full bg-[#00CCCD] animate-pulse"></span>
                <span className="font-bold text-slate-100">{user.email}</span>
                <span className="px-2 py-0.5 text-[9px] font-bold uppercase rounded-full bg-[#423A8E] text-white border border-indigo-400/30">
                  {roleBadgeLabel}
                </span>
              </div>
            )}
          </div>
        </header>

        <main className="flex-1 p-2">{children}</main>

        {/* Global Excel Sync Hub Modal */}
        <ExcelSyncModal
          isOpen={isExcelModalOpen}
          onClose={() => setIsExcelModalOpen(false)}
        />
      </div>
    </div>
  );
}
