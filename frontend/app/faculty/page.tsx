"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { api } from "@/lib/api";
import { type UserRow } from "@/components/UserTable";

export default function FacultyDirectoryPage() {
  const [faculty, setFaculty] = useState<UserRow[]>([]);
  const [me, setMe] = useState<{ role?: string; institution_config?: { terminology?: Record<string, string> } } | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [search, setSearch] = useState("");
  const [deptFilter, setDeptFilter] = useState("ALL");
  const [roleFilter, setRoleFilter] = useState("ALL");

  useEffect(() => {
    let active = true;
    Promise.all([
      api.me().catch(() => null),
      api.listFacultyDirectory(1, 200),
    ])
      .then(([meData, facRows]) => {
        if (!active) return;
        setMe(meData);
        setFaculty(Array.isArray(facRows) ? facRows : []);
      })
      .catch((e: unknown) => {
        if (!active) return;
        setError(e instanceof Error ? e.message : "Failed to load faculty directory");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const terms = me?.institution_config?.terminology || {};
  const facultyLabel = terms.faculty || "Faculty";
  const deptLabel = terms.department || "Department";
  const canManageUsers = ["iqac", "hod", "super_admin"].includes((me?.role || "").toLowerCase());

  const departments = useMemo(() => {
    const names = new Set<string>();
    faculty.forEach((f) => {
      if (f.department_name) names.add(f.department_name);
    });
    return Array.from(names).sort();
  }, [faculty]);

  const filteredFaculty = useMemo(() => {
    const q = search.trim().toLowerCase();
    return faculty.filter((f) => {
      if (deptFilter !== "ALL" && (f.department_name || "Unassigned") !== deptFilter) {
        return false;
      }
      if (roleFilter !== "ALL" && (f.role || "").toLowerCase() !== roleFilter.toLowerCase()) {
        return false;
      }
      if (!q) return true;
      return (
        (f.full_name || "").toLowerCase().includes(q) ||
        f.email.toLowerCase().includes(q) ||
        (f.employee_code || "").toLowerCase().includes(q) ||
        (f.designation || "").toLowerCase().includes(q) ||
        (f.department_name || "").toLowerCase().includes(q) ||
        (f.specialization || "").toLowerCase().includes(q) ||
        (f.highest_qualification || "").toLowerCase().includes(q)
      );
    });
  }, [faculty, deptFilter, roleFilter, search]);

  const activeCount = faculty.filter((f) => f.is_active).length;
  const phdCount = faculty.filter((f) => f.phd_awarded).length;
  const hodCount = faculty.filter((f) => (f.role || "").toLowerCase() === "hod").length;

  return (
    <div className="min-h-screen bg-[#f4f6fa] text-[#1e2432] p-6 md:p-8 space-y-6">
      <div className="max-w-7xl mx-auto space-y-6">
        <header className="glass-panel p-6 rounded-3xl border border-slate-200 shadow-xl flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="flex items-center gap-4">
            <div className="h-12 w-12 rounded-2xl bg-gradient-to-tr from-[#423A8E] to-[#00CCCD] flex items-center justify-center text-2xl text-white shadow-lg shadow-[#423A8E]/25">
              👨‍🏫
            </div>
            <div>
              <h1 className="text-2xl font-extrabold text-[#1e2432] tracking-tight">
                {facultyLabel} Directory
              </h1>
              <p className="text-xs text-slate-500 mt-0.5">
                Dedicated roster of teaching {facultyLabel.toLowerCase()} with {deptLabel.toLowerCase()}s, designations, qualifications, and contact details.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <Link
              href="/timetable"
              className="px-4 py-2 rounded-xl text-xs font-bold bg-slate-100 hover:bg-slate-200 text-slate-800 border border-slate-300 transition-colors"
            >
              🗓️ View in Timetable
            </Link>
            {canManageUsers && (
              <Link
                href="/users"
                className="px-4 py-2 rounded-xl text-xs font-bold bg-[#423A8E] hover:bg-[#352e75] text-white shadow-md transition-colors"
              >
                + Add / Manage Roles
              </Link>
            )}
          </div>
        </header>

        {/* Summary KPI Strip */}
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
          <div className="glass-panel p-4 rounded-2xl border border-slate-200">
            <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500">Total {facultyLabel}</p>
            <p className="text-2xl font-extrabold text-[#1e2432] mt-1">{faculty.length}</p>
          </div>
          <div className="glass-panel p-4 rounded-2xl border border-slate-200">
            <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500">Active Teaching</p>
            <p className="text-2xl font-extrabold text-[#198754] mt-1">{activeCount}</p>
          </div>
          <div className="glass-panel p-4 rounded-2xl border border-slate-200">
            <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500">HODs &amp; Leads</p>
            <p className="text-2xl font-extrabold text-[#423A8E] mt-1">{hodCount}</p>
          </div>
          <div className="glass-panel p-4 rounded-2xl border border-slate-200">
            <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500">Ph.D. Holders</p>
            <p className="text-2xl font-extrabold text-[#0D6EFD] mt-1">{phdCount}</p>
          </div>
        </div>

        {/* Filter Toolbar */}
        <div className="glass-panel p-4 rounded-2xl border border-slate-200 flex flex-col md:flex-row md:items-center justify-between gap-3">
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={`Search ${facultyLabel.toLowerCase()} by name, employee ID, email, qualification, or specialization...`}
            className="flex-1 px-3.5 py-2 rounded-xl bg-slate-50 border border-slate-300 text-xs text-[#1e2432] focus:outline-none focus:border-[#423A8E]"
          />

          <div className="flex flex-wrap items-center gap-2">
            <select
              value={deptFilter}
              onChange={(e) => setDeptFilter(e.target.value)}
              aria-label={`Filter by ${deptLabel}`}
              className="px-3 py-2 rounded-xl bg-slate-50 border border-slate-300 text-xs font-bold text-[#1e2432]"
            >
              <option value="ALL">All {deptLabel}s</option>
              {departments.map((d) => (
                <option key={d} value={d}>
                  {d}
                </option>
              ))}
              <option value="Unassigned">Unassigned {deptLabel}</option>
            </select>

            <select
              value={roleFilter}
              onChange={(e) => setRoleFilter(e.target.value)}
              aria-label="Filter by Academic Role"
              className="px-3 py-2 rounded-xl bg-slate-50 border border-slate-300 text-xs font-bold text-[#1e2432]"
            >
              <option value="ALL">All Academic Roles</option>
              <option value="faculty">Faculty</option>
              <option value="hod">HOD</option>
              <option value="bos">BoS</option>
            </select>
          </div>
        </div>

        {error && (
          <div className="p-4 rounded-2xl bg-[#DC3545]/10 border border-[#DC3545]/30 text-[#DC3545] text-xs font-bold">
            {error}
          </div>
        )}

        {loading ? (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {[1, 2, 3].map((i) => (
              <div key={i} className="h-44 glass-panel rounded-3xl animate-pulse" />
            ))}
          </div>
        ) : filteredFaculty.length === 0 ? (
          <div className="glass-panel p-8 rounded-3xl border border-slate-200 text-center space-y-2">
            <p className="text-sm font-bold text-[#1e2432]">No matching {facultyLabel.toLowerCase()} found</p>
            <p className="text-xs text-slate-500">
              Adjust your search filters or provision {facultyLabel.toLowerCase()} accounts under Faculty, Roles &amp; Access.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {filteredFaculty.map((f) => {
              const displayName = f.full_name || f.email.split("@")[0].replace(/[._-]+/g, " ");
              return (
                <div
                  key={f.id}
                  className="glass-panel p-5 rounded-3xl border border-slate-200 flex flex-col justify-between space-y-3 hover:border-[#423A8E]/40 transition-colors"
                >
                  <div className="space-y-2">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <h2 className="text-base font-extrabold text-[#1e2432] leading-snug">
                          {displayName}
                        </h2>
                        <p className="text-xs font-semibold text-[#423A8E]">
                          {f.designation || (f.role === "hod" ? "Head of Department" : `${facultyLabel} Member`)}
                        </p>
                      </div>
                      <span
                        className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase border ${
                          f.is_active
                            ? "bg-[#198754]/10 text-[#198754] border-[#198754]/30"
                            : "bg-slate-200 text-slate-600 border-slate-300"
                        }`}
                      >
                        {f.is_active ? "Active" : "Inactive"}
                      </span>
                    </div>

                    <div className="flex flex-wrap gap-1.5 text-[10px] font-bold">
                      <span className="px-2 py-0.5 rounded-md bg-[#423A8E]/10 text-[#423A8E] uppercase">
                        {f.custom_role_name || f.role}
                      </span>
                      {f.employee_code && (
                        <span className="px-2 py-0.5 rounded-md bg-slate-100 text-slate-700 font-mono border border-slate-200">
                          {f.employee_code}
                        </span>
                      )}
                      {f.department_name && (
                        <span className="px-2 py-0.5 rounded-md bg-indigo-50 text-indigo-700 border border-indigo-200">
                          {f.department_name}
                        </span>
                      )}
                    </div>

                    <div className="text-xs text-slate-600 space-y-1 pt-1">
                      <p className="truncate">✉️ {f.email}</p>
                      {f.phone && <p>📞 {f.phone}</p>}
                      {f.highest_qualification && (
                        <p>
                          🎓 {f.highest_qualification}
                          {f.specialization ? ` — ${f.specialization}` : ""}
                        </p>
                      )}
                      {f.experience_years != null && (
                        <p>⏱️ {f.experience_years} yrs experience</p>
                      )}
                    </div>
                  </div>

                  {(f.phd_awarded || f.net_set_qualified || f.bed_ctet_qualified) && (
                    <div className="flex flex-wrap gap-1.5 pt-2 border-t border-slate-200 text-[10px] font-bold">
                      {f.phd_awarded && (
                        <span className="px-2 py-0.5 rounded-full bg-blue-50 text-blue-700 border border-blue-200">
                          Ph.D. Awarded
                        </span>
                      )}
                      {f.net_set_qualified && (
                        <span className="px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200">
                          NET/SET
                        </span>
                      )}
                      {f.bed_ctet_qualified && (
                        <span className="px-2 py-0.5 rounded-full bg-amber-50 text-amber-700 border border-amber-200">
                          B.Ed/CTET
                        </span>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
