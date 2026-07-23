"use client";

export type UserRow = {
  id: number;
  email: string;
  role: string;
  college_id: number | null;
  is_active: boolean;
};

export function UserTable({
  users,
  onToggle,
  onReset,
  onRoleChange,
  canManage = true,
}: {
  users: UserRow[];
  onToggle: (id: number, next: boolean) => void;
  onReset: (id: number) => void;
  onRoleChange?: (id: number, newRole: string) => void;
  canManage?: boolean;
}) {
  return (
    <table className="w-full text-sm">
      <thead>
        <tr className="border-b border-slate-800 text-left text-slate-400">
          <th className="py-3 px-3">Email</th>
          <th className="py-3 px-3">Role Management</th>
          <th className="py-3 px-3">Status</th>
          <th className="py-3 px-3 text-right">Actions</th>
        </tr>
      </thead>
      <tbody className="divide-y divide-slate-800/60">
        {users.map((u) => (
          <tr key={u.id} className="hover:bg-slate-800/20 transition-colors">
            <td className="py-3.5 px-3 font-semibold text-slate-200">{u.email}</td>
            <td className="py-3.5 px-3">
              {canManage && onRoleChange ? (
                <select
                  value={u.role.toLowerCase()}
                  onChange={(e) => onRoleChange(u.id, e.target.value)}
                  className="bg-slate-900 border border-slate-800 rounded-xl px-2.5 py-1 text-xs font-bold text-purple-300 uppercase focus:outline-none focus:border-purple-500 cursor-pointer"
                >
                  <option value="iqac">IQAC</option>
                  <option value="hod">HOD</option>
                  <option value="faculty">FACULTY</option>
                </select>
              ) : (
                <span className="text-xs font-bold uppercase text-purple-400 px-2 py-0.5 rounded bg-purple-500/10 border border-purple-500/20">
                  {u.role}
                </span>
              )}
            </td>
            <td className="py-3.5 px-3">
              <span
                className={`rounded-full px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider ${
                  u.is_active
                    ? "bg-emerald-500/15 text-emerald-400 border border-emerald-500/30"
                    : "bg-rose-500/15 text-rose-400 border border-rose-500/30"
                }`}
              >
                {u.is_active ? "Active 🟢" : "Suspended 🔴"}
              </span>
            </td>
            <td className="py-3.5 px-3 text-right">
              {canManage ? (
                <div className="flex items-center justify-end gap-2">
                  <button
                    type="button"
                    className="border border-slate-700 rounded-xl px-3 py-1 text-xs font-bold text-slate-300 hover:bg-slate-800 transition-all"
                    onClick={() => onToggle(u.id, !u.is_active)}
                  >
                    {u.is_active ? "Suspend" : "Activate"}
                  </button>
                  <button
                    type="button"
                    className="border border-slate-700 rounded-xl px-3 py-1 text-xs font-bold text-slate-300 hover:bg-slate-800 transition-all"
                    onClick={() => onReset(u.id)}
                  >
                    Reset Password
                  </button>
                </div>
              ) : (
                <span className="text-slate-500 text-xs">—</span>
              )}
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}
