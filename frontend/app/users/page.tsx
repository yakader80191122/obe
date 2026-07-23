"use client";

import { useCallback, useEffect, useState } from "react";
import { api } from "@/lib/api";
import { UserTable, type UserRow } from "@/components/UserTable";

const CREATABLE_ROLES: Record<string, string[]> = {
  iqac: ["hod", "faculty"],
  hod: ["faculty"],
  super_admin: ["iqac", "hod", "faculty"],
};

export default function UsersPage() {
  const [users, setUsers] = useState<UserRow[]>([]);
  const [callerRole, setCallerRole] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [toast, setToast] = useState("");
  const [page, setPage] = useState(1);

  // Modal State
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [newRole, setNewRole] = useState("faculty");
  const [busy, setBusy] = useState(false);

  const fetchAll = useCallback(
    (): Promise<[UserRow[], { role: string }]> =>
      Promise.all([
        fetch(`${process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:8000"}/users?page=${page}&limit=50`, { credentials: "include" })
          .then((res) => (res.ok ? res.json() : []))
          .catch(() => []),
        api.me(),
      ]),
    [page]
  );

  useEffect(() => {
    let active = true;
    fetchAll()
      .then(([u, me]) => {
        if (!active) return;
        setUsers(u);
        const roleLower = me.role.toLowerCase();
        setCallerRole(roleLower);
        setNewRole((CREATABLE_ROLES[roleLower] ?? [])[0] ?? "faculty");
      })
      .catch((e) => {
        if (active) setError(String(e));
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [fetchAll, page]);

  const reload = useCallback(async () => {
    const res = await fetch(`${process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:8000"}/users?page=${page}&limit=50`, { credentials: "include" });
    if (res.ok) {
      setUsers(await res.json());
    }
  }, [page]);

  async function onToggle(id: number, next: boolean) {
    setError(null);
    try {
      await api.patchUser(id, { is_active: next });
      await reload();
      setToast(`User status updated to ${next ? "Active" : "Suspended"}`);
    } catch (e) {
      setError(String(e));
    }
  }

  async function onRoleChange(id: number, newRoleVal: string) {
    setError(null);
    try {
      await api.patchUser(id, { role: newRoleVal });
      await reload();
      setToast(`User role updated to ${newRoleVal.toUpperCase()}!`);
    } catch (e) {
      setError(String(e));
    }
  }

  async function onReset(id: number) {
    const newPassword = window.prompt("Enter new password for this user:");
    if (!newPassword) return;
    setError(null);
    try {
      await api.patchUser(id, { password: newPassword });
      await reload();
      setToast("User password updated successfully!");
    } catch (e) {
      setError(String(e));
    }
  }

  async function createUser(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await api.createUser({ email, password, role: newRole });
      setEmail("");
      setPassword("");
      setIsModalOpen(false);
      await reload();
      setToast(`User ${email} created successfully as ${newRole.toUpperCase()}!`);
    } catch (e) {
      setError(String(e));
    } finally {
      setBusy(false);
    }
  }

  const roleOptions = callerRole ? CREATABLE_ROLES[callerRole] ?? [] : [];

  return (
    <div className="min-h-screen bg-[#090d16] text-slate-100 p-6 md:p-10 relative overflow-hidden space-y-8">
      {/* Ambient Glow */}
      <div className="glow-effect top-10 left-1/3 !bg-[radial-gradient(circle,rgba(168,85,247,0.18)_0%,rgba(0,0,0,0)_70%)]"></div>

      <div className="max-w-6xl mx-auto space-y-6 relative z-10">
        {/* Toast */}
        {toast && (
          <div className="fixed top-20 right-5 z-[9999] animate-bounce p-4 rounded-2xl bg-emerald-500/20 border border-emerald-500/40 text-emerald-300 text-xs font-bold shadow-2xl flex items-center gap-3 backdrop-blur-md">
            <span className="w-2 h-2 rounded-full bg-emerald-400 animate-ping"></span>
            <span>{toast}</span>
            <button onClick={() => setToast("")} className="text-emerald-400 hover:text-white font-bold ml-2">
              ✕
            </button>
          </div>
        )}

        {/* Header */}
        <header className="flex flex-col md:flex-row md:items-center justify-between gap-4 glass-panel p-6 rounded-3xl border border-slate-800 shadow-2xl">
          <div className="flex items-center gap-4">
            <div className="h-12 w-12 rounded-2xl bg-gradient-to-tr from-purple-600 via-indigo-600 to-blue-600 flex items-center justify-center font-bold text-2xl text-white shadow-lg shadow-purple-600/30">
              👥
            </div>
            <div>
              <div className="flex items-center gap-2.5">
                <h1 className="text-2xl font-extrabold text-white tracking-tight">Faculty Users & Role Control</h1>
                <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider bg-purple-500/15 border border-purple-500/30 text-purple-300">
                  {callerRole ? callerRole.toUpperCase() : "IQAC"} CONTROL
                </span>
              </div>
              <p className="text-xs text-slate-400 mt-0.5">
                Provision Accounts, Server-Side Paginated Users, Dynamic Role Upgrades, and Password Resets
              </p>
            </div>
          </div>

          {roleOptions.length > 0 && (
            <button
              onClick={() => setIsModalOpen(true)}
              className="px-4 py-2.5 rounded-xl text-xs font-bold bg-purple-600 hover:bg-purple-500 text-white shadow-md shadow-purple-600/30 transition-all shrink-0 flex items-center gap-1.5"
            >
              + Provision User Account
            </button>
          )}
        </header>

        {error && (
          <div className="p-4 rounded-2xl bg-rose-500/10 border border-rose-500/30 text-rose-300 text-xs font-bold">
            {error}
          </div>
        )}

        {/* User Table Container */}
        <div className="glass-panel p-6 rounded-3xl border border-slate-800 space-y-4">
          <div className="flex items-center justify-between border-b border-slate-800 pb-3">
            <h2 className="text-sm font-bold text-white uppercase tracking-wider flex items-center gap-2">
              <span>👤</span> Server-Side Paginated Users ({users.length})
            </h2>

            {/* Pagination Controls */}
            <div className="flex items-center gap-2 text-xs font-bold">
              <button
                disabled={page <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                className="px-3 py-1 rounded-xl bg-slate-900 border border-slate-800 hover:bg-slate-800 disabled:opacity-40"
              >
                ◀ Prev
              </button>
              <span className="px-2.5 py-1 rounded-xl bg-purple-500/15 text-purple-300 border border-purple-500/30">
                Page {page}
              </span>
              <button
                disabled={users.length < 50}
                onClick={() => setPage((p) => p + 1)}
                className="px-3 py-1 rounded-xl bg-slate-900 border border-slate-800 hover:bg-slate-800 disabled:opacity-40"
              >
                Next ▶
              </button>
            </div>
          </div>

          {loading ? (
            <div className="h-40 glass-card rounded-2xl animate-pulse"></div>
          ) : users.length === 0 ? (
            <div className="p-8 text-center text-xs text-slate-400">No users found.</div>
          ) : (
            <UserTable
              users={users}
              onToggle={onToggle}
              onReset={onReset}
              onRoleChange={onRoleChange}
              canManage={callerRole === "iqac" || callerRole === "super_admin"}
            />
          )}
        </div>

        {/* Modal: Create User */}
        {isModalOpen && (
          <div className="fixed inset-0 bg-black/70 backdrop-blur-sm z-50 flex items-center justify-center p-4">
            <div className="glass-panel max-w-md w-full p-6 rounded-3xl border border-slate-800 shadow-2xl space-y-6">
              <div className="flex items-center justify-between border-b border-slate-800 pb-3">
                <h3 className="text-base font-bold text-white">Provision New User Account</h3>
                <button onClick={() => setIsModalOpen(false)} className="text-slate-400 hover:text-white font-bold">
                  ✕
                </button>
              </div>

              <form onSubmit={createUser} className="space-y-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-300 mb-1.5">User Email</label>
                  <input
                    type="email"
                    required
                    placeholder="e.g. hod.cs@cresent.edu"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    className="w-full px-4 py-2.5 rounded-xl bg-slate-900 border border-slate-700 text-xs text-white focus:outline-none focus:border-purple-500"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-300 mb-1.5">Password</label>
                  <input
                    type="password"
                    required
                    placeholder="••••••••"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    className="w-full px-4 py-2.5 rounded-xl bg-slate-900 border border-slate-700 text-xs text-white focus:outline-none focus:border-purple-500"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-300 mb-1.5">Role Assignment</label>
                  <select
                    value={newRole}
                    onChange={(e) => setNewRole(e.target.value)}
                    className="w-full px-4 py-2.5 rounded-xl bg-slate-900 border border-slate-700 text-xs text-white uppercase font-semibold focus:outline-none focus:border-purple-500"
                  >
                    {roleOptions.map((r) => (
                      <option key={r} value={r}>
                        {r.toUpperCase()}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="flex justify-end gap-3 pt-2">
                  <button
                    type="button"
                    onClick={() => setIsModalOpen(false)}
                    className="px-4 py-2 rounded-xl text-xs font-semibold bg-slate-800 text-slate-300 hover:bg-slate-700"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={busy}
                    className="px-5 py-2 rounded-xl text-xs font-semibold bg-purple-600 text-white hover:bg-purple-500 shadow-md shadow-purple-600/30 disabled:opacity-50"
                  >
                    {busy ? "Creating Account..." : "Create Account"}
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
