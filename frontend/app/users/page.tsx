"use client";
import { useCallback, useEffect, useState } from "react";
import { api } from "@/lib/api";

export type UserRow = {
  id: number;
  email: string;
  role: string;
  college_id: number | null;
  is_active: boolean;
};

const CREATABLE_ROLES: Record<string, string[]> = {
  iqac: ["hod", "faculty"],
  hod: ["faculty"],
};

export function UserTable({
  users,
  onToggle,
  onReset,
  canManage = true,
}: {
  users: UserRow[];
  onToggle: (id: number, next: boolean) => void;
  onReset: (id: number) => void;
  canManage?: boolean;
}) {
  return (
    <table className="w-full text-sm">
      <thead>
        <tr className="border-b text-left">
          <th className="py-2">Email</th>
          <th className="py-2">Role</th>
          <th className="py-2">Status</th>
          <th className="py-2">Actions</th>
        </tr>
      </thead>
      <tbody>
        {users.map((u) => (
          <tr key={u.id} className="border-b">
            <td className="py-2">{u.email}</td>
            <td className="py-2">{u.role}</td>
            <td className="py-2">
              <span
                className={`rounded px-2 py-1 text-xs uppercase ${
                  u.is_active ? "bg-green-100 text-green-800" : "bg-gray-100 text-gray-600"
                }`}
              >
                {u.is_active ? "Active" : "Inactive"}
              </span>
            </td>
            <td className="py-2">
              {canManage ? (
                <div className="flex gap-2">
                  <button
                    type="button"
                    className="border rounded px-2 py-1 text-xs"
                    onClick={() => onToggle(u.id, !u.is_active)}
                  >
                    {u.is_active ? "Deactivate" : "Activate"}
                  </button>
                  <button
                    type="button"
                    className="border rounded px-2 py-1 text-xs"
                    onClick={() => onReset(u.id)}
                  >
                    Reset password
                  </button>
                </div>
              ) : null}
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

export default function UsersPage() {
  const [users, setUsers] = useState<UserRow[]>([]);
  const [callerRole, setCallerRole] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [newRole, setNewRole] = useState("faculty");
  const [busy, setBusy] = useState(false);

  const fetchAll = useCallback(
    (): Promise<[UserRow[], { role: string }]> => Promise.all([api.listUsers(), api.me()]),
    [],
  );

  useEffect(() => {
    let active = true;
    fetchAll()
      .then(([u, me]) => {
        if (!active) return;
        setUsers(u);
        setCallerRole(me.role);
        setNewRole((CREATABLE_ROLES[me.role] ?? [])[0] ?? "faculty");
      })
      .catch((e) => { if (active) setError(String(e)); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [fetchAll]);

  const reload = useCallback(async () => {
    setUsers(await api.listUsers());
  }, []);

  async function onToggle(id: number, next: boolean) {
    setError(null);
    try {
      await api.patchUser(id, { is_active: next });
      await reload();
    } catch (e) {
      setError(String(e));
    }
  }

  async function onReset(id: number) {
    const newPassword = window.prompt("New password for this user:");
    if (!newPassword) return;
    setError(null);
    try {
      await api.patchUser(id, { password: newPassword });
      await reload();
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
      await reload();
    } catch (e) {
      setError(String(e));
    } finally {
      setBusy(false);
    }
  }

  const roleOptions = callerRole ? CREATABLE_ROLES[callerRole] ?? [] : [];

  return (
    <main className="mx-auto mt-12 max-w-2xl p-8">
      <h1 className="mb-4 text-xl font-semibold">Users & Access</h1>
      {error ? <p className="mb-4 text-red-600">Error: {error}</p> : null}
      {loading ? (
        <p className="text-muted-foreground">Loading…</p>
      ) : users.length === 0 ? (
        <p className="text-muted-foreground">No users yet.</p>
      ) : (
        <UserTable
          users={users}
          onToggle={onToggle}
          onReset={onReset}
          canManage={callerRole === "iqac"}
        />
      )}

      {roleOptions.length > 0 ? (
        <form onSubmit={createUser} className="mt-8 flex max-w-sm flex-col gap-2">
          <h2 className="text-lg font-semibold">Add user</h2>
          <label htmlFor="new-email">Email</label>
          <input
            id="new-email"
            className="border rounded p-2"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
          />
          <label htmlFor="new-password">Password</label>
          <input
            id="new-password"
            type="password"
            className="border rounded p-2"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
          />
          <label htmlFor="new-role">Role</label>
          <select
            id="new-role"
            className="border rounded p-2"
            value={newRole}
            onChange={(e) => setNewRole(e.target.value)}
          >
            {roleOptions.map((r) => (
              <option key={r} value={r}>{r}</option>
            ))}
          </select>
          <button type="submit" className="border rounded px-3 py-2" disabled={busy}>
            {busy ? "Creating…" : "Create user"}
          </button>
        </form>
      ) : null}
    </main>
  );
}
