"use client";

export type UserRow = {
  id: number;
  email: string;
  role: string;
  college_id: number | null;
  is_active: boolean;
  custom_role_id?: number | null;
  custom_role_name?: string | null;
  custom_role_code?: string | null;
  portal_scope?: string | null;
  department_id?: number | null;
  department_name?: string | null;
  linked_student_id?: number | null;
  full_name?: string | null;
  phone?: string | null;
  employee_code?: string | null;
  designation?: string | null;
  highest_qualification?: string | null;
  specialization?: string | null;
  experience_years?: number | null;
  date_of_joining?: string | null;
  phd_awarded?: boolean;
  net_set_qualified?: boolean;
  bed_ctet_qualified?: boolean;
};

export type TenantRoleOption = {
  id: number;
  code: string;
  display_name: string;
  portal_scope: string;
};

export function UserTable({
  users,
  onToggle,
  onReset,
  onRoleChange,
  tenantRoles = [],
  onOpenAssignModal,
  onEditDetails,
  canManage = true,
}: {
  users: UserRow[];
  onToggle: (id: number, next: boolean) => void;
  onReset: (id: number) => void;
  onRoleChange?: (id: number, newRole: string) => void;
  tenantRoles?: TenantRoleOption[];
  onOpenAssignModal?: (user: UserRow) => void;
  onEditDetails?: (user: UserRow) => void;
  canManage?: boolean;
}) {
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-sm">
        <thead>
          <tr className="border-b border-slate-200 text-left text-xs uppercase tracking-wider text-slate-500">
            <th className="py-3 px-3">Faculty / User</th>
            <th className="py-3 px-3">Phone & Dept</th>
            <th className="py-3 px-3">Qualification & Details</th>
            <th className="py-3 px-3">Role & Access</th>
            <th className="py-3 px-3">Status</th>
            <th className="py-3 px-3 text-right">Actions</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-200">
          {users.map((u) => {
            const hasQualDetails = Boolean(
              u.designation ||
                u.highest_qualification ||
                u.specialization ||
                u.experience_years != null ||
                u.date_of_joining ||
                u.phd_awarded ||
                u.net_set_qualified ||
                u.bed_ctet_qualified
            );
            return (
              <tr key={u.id} className="hover:bg-slate-50 transition-colors align-top">
                {/* Faculty / Account */}
                <td className="py-3.5 px-3 min-w-[200px]">
                  <div className="space-y-0.5">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="font-bold text-[#1e2432]">
                        {u.full_name || "Profile Name Pending"}
                      </span>
                      {u.employee_code && (
                        <span className="text-[10px] font-mono font-semibold px-1.5 py-0.5 rounded bg-slate-100 border border-slate-200 text-slate-700">
                          {u.employee_code}
                        </span>
                      )}
                    </div>
                    <div className="text-xs font-medium text-slate-600">{u.email}</div>
                  </div>
                </td>

                {/* Phone & Department */}
                <td className="py-3.5 px-3 min-w-[165px]">
                  <div className="space-y-1">
                    <div>
                      {u.phone ? (
                        <span className="text-xs font-mono font-semibold text-slate-800">
                          {u.phone}
                        </span>
                      ) : (
                        <span className="text-[11px] text-slate-400 italic">No phone</span>
                      )}
                    </div>
                    <div>
                      {u.department_name || u.department_id ? (
                        <span className="inline-block text-[10px] font-bold px-2 py-0.5 rounded-full bg-sky-50 border border-sky-200 text-sky-800">
                          {u.department_name || `Dept #${u.department_id}`}
                        </span>
                      ) : (
                        <span className="text-[10px] text-slate-400">All / Institutional</span>
                      )}
                    </div>
                  </div>
                </td>

                {/* Qualification & Academic Profile */}
                <td className="py-3.5 px-3 min-w-[230px]">
                  {hasQualDetails ? (
                    <div className="space-y-1 text-xs">
                      <div className="flex flex-wrap items-center gap-1.5">
                        {u.designation && (
                          <span className="font-semibold text-[#1e2432]">{u.designation}</span>
                        )}
                        {u.highest_qualification && (
                          <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-[#423A8E]/10 border border-[#423A8E]/25 text-[#423A8E]">
                            {u.highest_qualification}
                          </span>
                        )}
                      </div>
                      {(u.specialization || u.experience_years != null || u.date_of_joining) && (
                        <div className="text-[11px] text-slate-600 flex flex-wrap gap-x-2.5 gap-y-0.5">
                          {u.specialization && <span>Spec: {u.specialization}</span>}
                          {u.experience_years != null && <span>{u.experience_years} yrs exp</span>}
                          {u.date_of_joining && <span>Joined {u.date_of_joining}</span>}
                        </div>
                      )}
                      {(u.phd_awarded || u.net_set_qualified || u.bed_ctet_qualified) && (
                        <div className="flex flex-wrap gap-1 pt-0.5">
                          {u.phd_awarded && (
                            <span className="text-[9px] font-bold uppercase px-1.5 py-0.5 rounded bg-emerald-50 border border-emerald-200 text-emerald-700">
                              Ph.D
                            </span>
                          )}
                          {u.net_set_qualified && (
                            <span className="text-[9px] font-bold uppercase px-1.5 py-0.5 rounded bg-indigo-50 border border-indigo-200 text-indigo-700">
                              NET/SET
                            </span>
                          )}
                          {u.bed_ctet_qualified && (
                            <span className="text-[9px] font-bold uppercase px-1.5 py-0.5 rounded bg-amber-50 border border-amber-200 text-amber-800">
                              B.Ed/CTET
                            </span>
                          )}
                        </div>
                      )}
                    </div>
                  ) : (
                    <span className="text-[11px] text-slate-400 italic">
                      Qualification & details not added
                    </span>
                  )}
                </td>

                {/* Role & Custom Access */}
                <td className="py-3.5 px-3 min-w-[200px]">
                  <div className="space-y-1.5">
                    {canManage && onRoleChange ? (
                      <select
                        value={u.custom_role_id ? `custom:${u.custom_role_id}` : `base:${u.role.toLowerCase()}`}
                        onChange={(e) => onRoleChange(u.id, e.target.value)}
                        className="w-full bg-slate-50 border border-slate-300 rounded-xl px-2.5 py-1.5 text-xs font-bold text-[#423A8E] focus:outline-none focus:border-[#423A8E] cursor-pointer shadow-sm"
                      >
                        <optgroup label="System Roles">
                          <option value="base:faculty">FACULTY / STAFF</option>
                          <option value="base:hod">HOD</option>
                          <option value="base:bos">BOS</option>
                          <option value="base:module_coordinator">COORDINATOR</option>
                          <option value="base:iqac">IQAC / ADMIN</option>
                        </optgroup>
                        {tenantRoles.length > 0 && (
                          <optgroup label="Custom Dynamic Roles">
                            {tenantRoles.map((tr) => (
                              <option key={tr.id} value={`custom:${tr.id}`}>
                                {tr.display_name} ({tr.portal_scope})
                              </option>
                            ))}
                          </optgroup>
                        )}
                      </select>
                    ) : (
                      <span className="text-xs font-bold uppercase text-[#423A8E] px-2 py-0.5 rounded bg-[#423A8E]/10 border border-[#423A8E]/30">
                        {u.custom_role_name || (u.portal_scope === "STUDENT" ? "Student Portal" : u.portal_scope === "PARENT" ? "Parent Portal" : u.role)}
                      </span>
                    )}
                    <div>
                      {u.custom_role_name ? (
                        <div className="flex flex-wrap items-center gap-1">
                          <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-[#423A8E]/10 border border-[#423A8E]/30 text-[#423A8E]">
                            {u.custom_role_name}
                          </span>
                          {u.portal_scope && (
                            <span className="text-[9px] font-mono uppercase text-slate-500">
                              [{u.portal_scope}]
                            </span>
                          )}
                          {u.linked_student_id && (
                            <span className="text-[9px] font-bold px-1.5 py-0.5 rounded bg-[#198754]/10 text-[#198754]">
                              Student #{u.linked_student_id}
                            </span>
                          )}
                        </div>
                      ) : (
                        <span className="text-[10px] text-slate-500 italic">
                          Default ({u.role.toUpperCase()})
                        </span>
                      )}
                    </div>
                  </div>
                </td>

                {/* Status */}
                <td className="py-3.5 px-3 whitespace-nowrap">
                  <span
                    className={`rounded-full px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider ${
                      u.is_active
                        ? "bg-[#198754]/10 text-[#198754] border border-[#198754]/30"
                        : "bg-[#DC3545]/10 text-[#DC3545] border border-[#DC3545]/30"
                    }`}
                  >
                    {u.is_active ? "Active 🟢" : "Suspended 🔴"}
                  </span>
                </td>

                {/* Actions */}
                <td className="py-3.5 px-3 text-right whitespace-nowrap">
                  {canManage ? (
                    <div className="flex flex-wrap items-center justify-end gap-1.5">
                      {onEditDetails && (
                        <button
                          type="button"
                          className="border border-emerald-300 bg-emerald-50 hover:bg-emerald-100 rounded-xl px-2.5 py-1 text-xs font-bold text-emerald-800 transition-all"
                          onClick={() => onEditDetails(u)}
                        >
                          Edit Details
                        </button>
                      )}
                      {tenantRoles.length > 0 && onOpenAssignModal && (
                        <button
                          type="button"
                          className="border border-[#423A8E]/30 bg-[#423A8E]/10 hover:bg-[#423A8E]/15 rounded-xl px-2.5 py-1 text-xs font-bold text-[#423A8E] transition-all"
                          onClick={() => onOpenAssignModal(u)}
                        >
                          Assign Role
                        </button>
                      )}
                      <button
                        type="button"
                        className="border border-slate-300 rounded-xl px-2.5 py-1 text-xs font-bold text-slate-700 hover:bg-slate-100 transition-all"
                        onClick={() => onToggle(u.id, !u.is_active)}
                      >
                        {u.is_active ? "Suspend" : "Activate"}
                      </button>
                      <button
                        type="button"
                        className="border border-slate-300 rounded-xl px-2.5 py-1 text-xs font-bold text-slate-700 hover:bg-slate-100 transition-all"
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
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
