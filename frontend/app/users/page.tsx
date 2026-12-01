"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { api } from "@/lib/api";
import { UserTable, type UserRow } from "@/components/UserTable";

const CREATABLE_ROLES: Record<string, string[]> = {
  iqac: ["faculty", "hod", "bos", "module_coordinator"],
  hod: ["faculty", "bos", "module_coordinator"],
  super_admin: ["iqac", "hod", "bos", "module_coordinator", "faculty"],
};

type PermissionItem = {
  key: string;
  module: string;
  label: string;
  description: string;
};

type TenantRoleItem = {
  id: number;
  code: string;
  display_name: string;
  description?: string | null;
  portal_scope: string;
  is_system: boolean;
  permissions: string[];
  assigned_users_count: number;
};

type DepartmentOption = {
  id: number;
  name: string;
  code?: string;
};

type FacultyProfileForm = {
  full_name: string;
  phone: string;
  employee_code: string;
  department_id: number | "";
  designation: string;
  highest_qualification: string;
  specialization: string;
  experience_years: string;
  date_of_joining: string;
  phd_awarded: boolean;
  net_set_qualified: boolean;
  bed_ctet_qualified: boolean;
};

const EMPTY_PROFILE_FORM: FacultyProfileForm = {
  full_name: "",
  phone: "",
  employee_code: "",
  department_id: "",
  designation: "",
  highest_qualification: "",
  specialization: "",
  experience_years: "",
  date_of_joining: "",
  phd_awarded: false,
  net_set_qualified: false,
  bed_ctet_qualified: false,
};

function profileFormToPayload(f: FacultyProfileForm) {
  const expNum = f.experience_years.trim() === "" ? null : Number(f.experience_years);
  return {
    full_name: f.full_name.trim() || null,
    phone: f.phone.trim() || null,
    employee_code: f.employee_code.trim() || null,
    department_id: f.department_id === "" ? null : Number(f.department_id),
    designation: f.designation.trim() || null,
    highest_qualification: f.highest_qualification.trim() || null,
    specialization: f.specialization.trim() || null,
    experience_years: expNum !== null && !Number.isNaN(expNum) ? expNum : null,
    date_of_joining: f.date_of_joining || null,
    phd_awarded: f.phd_awarded,
    net_set_qualified: f.net_set_qualified,
    bed_ctet_qualified: f.bed_ctet_qualified,
  };
}

function FacultyProfileFields({
  form,
  onChange,
  departments,
}: {
  form: FacultyProfileForm;
  onChange: (next: FacultyProfileForm) => void;
  departments: DepartmentOption[];
}) {
  return (
    <div className="space-y-3 pt-2 border-t border-slate-200">
      <p className="text-[11px] font-bold uppercase tracking-wider text-[#423A8E]">
        Faculty Contact, Qualification & NAAC Profile Details
      </p>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <div>
          <label className="block text-xs font-semibold text-slate-700 mb-1">Full Name</label>
          <input
            placeholder="e.g. Dr. Meera Nair"
            value={form.full_name}
            onChange={(e) => onChange({ ...form, full_name: e.target.value })}
            className="w-full px-3 py-2 rounded-xl bg-slate-50 border border-slate-300 text-xs text-[#1e2432] focus:outline-none focus:border-[#423A8E]"
          />
        </div>
        <div>
          <label className="block text-xs font-semibold text-slate-700 mb-1">Phone Number</label>
          <input
            placeholder="e.g. +91 9876543210"
            value={form.phone}
            onChange={(e) => onChange({ ...form, phone: e.target.value })}
            className="w-full px-3 py-2 rounded-xl bg-slate-50 border border-slate-300 text-xs text-[#1e2432] focus:outline-none focus:border-[#423A8E]"
          />
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <div>
          <label className="block text-xs font-semibold text-slate-700 mb-1">Faculty / Emp Code</label>
          <input
            placeholder="e.g. FAC-101"
            value={form.employee_code}
            onChange={(e) => onChange({ ...form, employee_code: e.target.value })}
            className="w-full px-3 py-2 rounded-xl bg-slate-50 border border-slate-300 text-xs font-mono text-[#1e2432] focus:outline-none focus:border-[#423A8E]"
          />
        </div>
        <div>
          <label className="block text-xs font-semibold text-slate-700 mb-1">Department</label>
          <select
            value={form.department_id}
            onChange={(e) =>
              onChange({ ...form, department_id: e.target.value ? Number(e.target.value) : "" })
            }
            className="w-full px-3 py-2 rounded-xl bg-slate-50 border border-slate-300 text-xs text-[#1e2432]"
          >
            <option value="">All / Institutional</option>
            {departments.map((d) => (
              <option key={d.id} value={d.id}>
                {d.name} {d.code ? `(${d.code})` : ""}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label className="block text-xs font-semibold text-slate-700 mb-1">Designation</label>
          <input
            placeholder="e.g. Associate Professor"
            value={form.designation}
            onChange={(e) => onChange({ ...form, designation: e.target.value })}
            className="w-full px-3 py-2 rounded-xl bg-slate-50 border border-slate-300 text-xs text-[#1e2432] focus:outline-none focus:border-[#423A8E]"
          />
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <div>
          <label className="block text-xs font-semibold text-slate-700 mb-1">Highest Qualification</label>
          <input
            placeholder="e.g. Ph.D (CSE) / M.Tech / M.Sc / B.Ed"
            value={form.highest_qualification}
            onChange={(e) => onChange({ ...form, highest_qualification: e.target.value })}
            className="w-full px-3 py-2 rounded-xl bg-slate-50 border border-slate-300 text-xs text-[#1e2432] focus:outline-none focus:border-[#423A8E]"
          />
        </div>
        <div>
          <label className="block text-xs font-semibold text-slate-700 mb-1">Area of Specialization</label>
          <input
            placeholder="e.g. Artificial Intelligence & ML"
            value={form.specialization}
            onChange={(e) => onChange({ ...form, specialization: e.target.value })}
            className="w-full px-3 py-2 rounded-xl bg-slate-50 border border-slate-300 text-xs text-[#1e2432] focus:outline-none focus:border-[#423A8E]"
          />
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <div>
          <label className="block text-xs font-semibold text-slate-700 mb-1">Experience (Years)</label>
          <input
            type="number"
            min="0"
            step="0.5"
            placeholder="e.g. 8.5"
            value={form.experience_years}
            onChange={(e) => onChange({ ...form, experience_years: e.target.value })}
            className="w-full px-3 py-2 rounded-xl bg-slate-50 border border-slate-300 text-xs text-[#1e2432] focus:outline-none focus:border-[#423A8E]"
          />
        </div>
        <div>
          <label className="block text-xs font-semibold text-slate-700 mb-1">Date of Joining</label>
          <input
            type="date"
            value={form.date_of_joining}
            onChange={(e) => onChange({ ...form, date_of_joining: e.target.value })}
            className="w-full px-3 py-2 rounded-xl bg-slate-50 border border-slate-300 text-xs text-[#1e2432] focus:outline-none focus:border-[#423A8E]"
          />
        </div>
      </div>

      <div className="flex flex-wrap gap-4 pt-1">
        <label className="flex items-center gap-2 text-xs font-semibold text-slate-700 cursor-pointer">
          <input
            type="checkbox"
            checked={form.phd_awarded}
            onChange={(e) => onChange({ ...form, phd_awarded: e.target.checked })}
            className="accent-emerald-600"
          />
          Ph.D Awarded
        </label>
        <label className="flex items-center gap-2 text-xs font-semibold text-slate-700 cursor-pointer">
          <input
            type="checkbox"
            checked={form.net_set_qualified}
            onChange={(e) => onChange({ ...form, net_set_qualified: e.target.checked })}
            className="accent-indigo-600"
          />
          NET / SET Qualified
        </label>
        <label className="flex items-center gap-2 text-xs font-semibold text-slate-700 cursor-pointer">
          <input
            type="checkbox"
            checked={form.bed_ctet_qualified}
            onChange={(e) => onChange({ ...form, bed_ctet_qualified: e.target.checked })}
            className="accent-amber-600"
          />
          B.Ed / CTET Qualified
        </label>
      </div>
    </div>
  );
}

export default function UsersPage() {
  const [activeTab, setActiveTab] = useState<"users" | "roles">("users");
  const [users, setUsers] = useState<UserRow[]>([]);
  const [callerRole, setCallerRole] = useState<string | null>(null);
  const [institutionType, setInstitutionType] = useState<string>("ENGINEERING_TECH");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [toast, setToast] = useState("");
  const [page, setPage] = useState(1);

  // Dynamic RBAC States
  const [tenantRoles, setTenantRoles] = useState<TenantRoleItem[]>([]);
  const [permCatalog, setPermCatalog] = useState<PermissionItem[]>([]);
  const [students, setStudents] = useState<any[]>([]);
  const [departments, setDepartments] = useState<DepartmentOption[]>([]);
  const [searchQuery, setSearchQuery] = useState("");
  const [deptFilter, setDeptFilter] = useState<number | "">("");
  const [selectedRoleId, setSelectedRoleId] = useState<number | null>(null);
  const [editingPerms, setEditingPerms] = useState<string[]>([]);
  const [savingPerms, setSavingPerms] = useState(false);
  const [seedingRoles, setSeedingRoles] = useState(false);

  // Modal State: Create User
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [newRole, setNewRole] = useState("faculty");
  const [newCustomRoleId, setNewCustomRoleId] = useState<number | "">("");
  const [newLinkedStudentId, setNewLinkedStudentId] = useState<number | "">("");
  const [createProfile, setCreateProfile] = useState<FacultyProfileForm>(EMPTY_PROFILE_FORM);
  const [syncToHr, setSyncToHr] = useState(true);
  const [busy, setBusy] = useState(false);

  // Modal State: Edit Faculty / Staff Profile Details
  const [editTargetUser, setEditTargetUser] = useState<UserRow | null>(null);
  const [editProfile, setEditProfile] = useState<FacultyProfileForm>(EMPTY_PROFILE_FORM);
  const [savingEdit, setSavingEdit] = useState(false);

  // Modal State: Assign Dynamic Role to Existing User
  const [assignTargetUser, setAssignTargetUser] = useState<UserRow | null>(null);
  const [assignCustomRoleId, setAssignCustomRoleId] = useState<number | "">("");
  const [assignLinkedStudentId, setAssignLinkedStudentId] = useState<number | "">("");
  const [assigningBusy, setAssigningBusy] = useState(false);

  // Modal State: Create Custom Role
  const [isCreateRoleModalOpen, setIsCreateRoleModalOpen] = useState(false);
  const [roleCode, setRoleCode] = useState("");
  const [roleDisplayName, setRoleDisplayName] = useState("");
  const [roleDesc, setRoleDesc] = useState("");
  const [roleScope, setRoleScope] = useState("CUSTOM_STAFF");
  const [roleCreatePerms, setRoleCreatePerms] = useState<string[]>(["sis.profiles.view"]);
  const [creatingRole, setCreatingRole] = useState(false);

  const loadAll = useCallback(async () => {
    setLoading(true);
    try {
      const [uRes, meRes, rolesRes, permsRes, stuRes, deptRes] = await Promise.all([
        api.listUsers(page, 50).catch(() => []),
        api.me(),
        api.listTenantRoles().catch(() => []),
        api.listPermissionsCatalog().catch(() => []),
        api.listStudents().catch(() => []),
        api.listDepartments(1, 100).catch(() => []),
      ]);
      setUsers(Array.isArray(uRes) ? uRes : []);
      const roleLower = meRes.role.toLowerCase();
      setCallerRole(roleLower);
      setNewRole((CREATABLE_ROLES[roleLower] ?? [])[0] ?? "faculty");
      if (meRes.institution_config?.institution_type) {
        setInstitutionType(meRes.institution_config.institution_type);
      }
      const rList = Array.isArray(rolesRes) ? rolesRes : [];
      setTenantRoles(rList);
      if (rList.length > 0 && !selectedRoleId) {
        setSelectedRoleId(rList[0].id);
        setEditingPerms(rList[0].permissions || []);
      }
      setPermCatalog(Array.isArray(permsRes) ? permsRes : []);
      setStudents(Array.isArray(stuRes) ? stuRes : []);
      const dList = Array.isArray(deptRes) ? deptRes : deptRes?.items ?? [];
      setDepartments(Array.isArray(dList) ? dList : []);
    } catch (e) {
      setError(String(e));
    } finally {
      setLoading(false);
    }
  }, [page]);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  const filteredUsers = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return users.filter((u) => {
      if (deptFilter !== "" && u.department_id !== Number(deptFilter)) {
        return false;
      }
      if (!q) return true;
      return [
        u.full_name,
        u.email,
        u.phone,
        u.employee_code,
        u.designation,
        u.highest_qualification,
        u.specialization,
        u.department_name,
      ]
        .filter(Boolean)
        .some((v) => String(v).toLowerCase().includes(q));
    });
  }, [users, searchQuery, deptFilter]);

  const duplicateEmailUser = useMemo(() => {
    const target = email.trim().toLowerCase();
    if (!target) return null;
    return users.find((u) => u.email.trim().toLowerCase() === target) || null;
  }, [email, users]);

  const activeRoleObj = useMemo(
    () => tenantRoles.find((r) => r.id === selectedRoleId) || null,
    [tenantRoles, selectedRoleId]
  );

  const permsByModule = useMemo(() => {
    const groups: Record<string, PermissionItem[]> = {};
    permCatalog.forEach((p) => {
      if (!groups[p.module]) groups[p.module] = [];
      groups[p.module].push(p);
    });
    return groups;
  }, [permCatalog]);

  const selectedCreateCustomRole = useMemo(
    () => tenantRoles.find((r) => r.id === Number(newCustomRoleId)) || null,
    [tenantRoles, newCustomRoleId]
  );

  const selectedAssignCustomRole = useMemo(
    () => tenantRoles.find((r) => r.id === Number(assignCustomRoleId)) || null,
    [tenantRoles, assignCustomRoleId]
  );

  async function onToggle(id: number, next: boolean) {
    setError(null);
    try {
      await api.patchUser(id, { is_active: next });
      await loadAll();
      setToast(`User status updated to ${next ? "Active" : "Suspended"}`);
    } catch (e) {
      setError(String(e));
    }
  }

  async function onRoleChange(id: number, newRoleVal: string) {
    setError(null);
    try {
      if (newRoleVal.startsWith("custom:")) {
        const trId = Number(newRoleVal.split(":")[1]);
        const tr = tenantRoles.find((r) => r.id === trId);
        const targetBaseRole = tr?.portal_scope === "ADMIN" ? "iqac" : "faculty";
        await api.patchUser(id, { role: targetBaseRole });
        await api.assignDynamicUserRole(id, {
          tenant_role_id: trId,
          linked_student_id: null,
        });
        setToast(`Assigned custom role "${tr?.display_name}"!`);
      } else {
        const baseRole = newRoleVal.startsWith("base:") ? newRoleVal.split(":")[1] : newRoleVal;
        await api.patchUser(id, { role: baseRole });
        await api.assignDynamicUserRole(id, {
          tenant_role_id: null,
          linked_student_id: null,
        });
        setToast(`Base system role updated to ${baseRole.toUpperCase()}!`);
      }
      await loadAll();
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
      await loadAll();
      setToast("User password updated successfully!");
    } catch (e) {
      setError(String(e));
    }
  }

  async function createUser(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    const isPortalStuParent =
      selectedCreateCustomRole?.portal_scope === "STUDENT" ||
      selectedCreateCustomRole?.portal_scope === "PARENT";
    try {
      await api.createUser({
        email,
        password,
        role: newRole,
        custom_role_id: newCustomRoleId === "" ? null : Number(newCustomRoleId),
        linked_student_id: newLinkedStudentId === "" ? null : Number(newLinkedStudentId),
        sync_to_hr: isPortalStuParent ? false : syncToHr,
        ...profileFormToPayload(createProfile),
      });
      setEmail("");
      setPassword("");
      setNewCustomRoleId("");
      setNewLinkedStudentId("");
      setCreateProfile(EMPTY_PROFILE_FORM);
      setSyncToHr(true);
      setIsModalOpen(false);
      await loadAll();
      setToast(`User ${email} created successfully!`);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  }

  function openEditProfileModal(u: UserRow) {
    setError(null);
    setEditTargetUser(u);
    setEditProfile({
      full_name: u.full_name || "",
      phone: u.phone || "",
      employee_code: u.employee_code || "",
      department_id: u.department_id ?? "",
      designation: u.designation || "",
      highest_qualification: u.highest_qualification || "",
      specialization: u.specialization || "",
      experience_years: u.experience_years != null ? String(u.experience_years) : "",
      date_of_joining: u.date_of_joining || "",
      phd_awarded: Boolean(u.phd_awarded),
      net_set_qualified: Boolean(u.net_set_qualified),
      bed_ctet_qualified: Boolean(u.bed_ctet_qualified),
    });
  }

  async function handleEditProfileSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!editTargetUser) return;
    setSavingEdit(true);
    setError(null);
    try {
      await api.patchUser(editTargetUser.id, profileFormToPayload(editProfile));
      setEditTargetUser(null);
      await loadAll();
      setToast(`Profile updated for ${editProfile.full_name || editTargetUser.email}`);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setSavingEdit(false);
    }
  }

  async function handleAssignRoleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!assignTargetUser) return;
    setAssigningBusy(true);
    setError(null);
    try {
      await api.assignDynamicUserRole(assignTargetUser.id, {
        tenant_role_id: assignCustomRoleId === "" ? null : Number(assignCustomRoleId),
        linked_student_id: assignLinkedStudentId === "" ? null : Number(assignLinkedStudentId),
      });
      setAssignTargetUser(null);
      await loadAll();
      setToast("Dynamic role assignment updated!");
    } catch (e) {
      setError(String(e));
    } finally {
      setAssigningBusy(false);
    }
  }

  async function handleSeedRolePresets() {
    setSeedingRoles(true);
    setError(null);
    try {
      const res = await api.seedTenantRolePresets(institutionType);
      await loadAll();
      setToast(`Seeded ${res.seeded_count} recommended roles for ${institutionType}!`);
    } catch (e) {
      setError(String(e));
    } finally {
      setSeedingRoles(false);
    }
  }

  async function handleSaveRolePermissions() {
    if (!activeRoleObj) return;
    setSavingPerms(true);
    setError(null);
    try {
      await api.updateTenantRole(activeRoleObj.id, { permissions: editingPerms });
      await loadAll();
      setToast(`Permissions updated for "${activeRoleObj.display_name}"!`);
      window.dispatchEvent(new Event("user_updated"));
    } catch (e) {
      setError(String(e));
    } finally {
      setSavingPerms(false);
    }
  }

  async function handleDeleteRole(role: TenantRoleItem) {
    if (!window.confirm(`Delete custom role "${role.display_name}"?`)) return;
    setError(null);
    try {
      await api.deleteTenantRole(role.id);
      if (selectedRoleId === role.id) setSelectedRoleId(null);
      await loadAll();
      setToast(`Deleted role "${role.display_name}"`);
    } catch (e) {
      setError(String(e));
    }
  }

  async function handleCreateCustomRole(e: React.FormEvent) {
    e.preventDefault();
    setCreatingRole(true);
    setError(null);
    try {
      const created = await api.createTenantRole({
        code: roleCode,
        display_name: roleDisplayName,
        description: roleDesc || undefined,
        portal_scope: roleScope,
        permissions: roleCreatePerms,
      });
      setRoleCode("");
      setRoleDisplayName("");
      setRoleDesc("");
      setIsCreateRoleModalOpen(false);
      await loadAll();
      setSelectedRoleId(created.id);
      setEditingPerms(created.permissions || []);
      setToast(`Created dynamic role "${created.display_name}"!`);
    } catch (e) {
      setError(String(e));
    } finally {
      setCreatingRole(false);
    }
  }

  const togglePermInList = (list: string[], key: string) =>
    list.includes(key) ? list.filter((p) => p !== key) : [...list, key];

  const roleOptions = callerRole ? CREATABLE_ROLES[callerRole] ?? [] : [];
  const canManageAdmin = callerRole === "iqac" || callerRole === "super_admin";

  return (
    <div className="min-h-screen bg-[#f4f6fa] text-slate-800 p-6 md:p-10 relative overflow-hidden space-y-8">
      <div className="glow-effect top-10 left-1/3 !bg-[radial-gradient(circle,rgba(168,85,247,0.18)_0%,rgba(0,0,0,0)_70%)]"></div>

      <div className="max-w-7xl mx-auto space-y-6 relative z-10">
        {toast && (
          <div className="fixed top-20 right-5 z-[9999] p-4 rounded-2xl bg-[#198754]/10 border border-[#198754]/30 text-[#198754] text-xs font-bold shadow-2xl flex items-center gap-3 backdrop-blur-md">
            <span className="w-2 h-2 rounded-full bg-emerald-400 animate-ping"></span>
            <span>{toast}</span>
            <button onClick={() => setToast("")} className="text-[#198754] hover:text-[#1e2432] font-bold ml-2">✕</button>
          </div>
        )}

        {/* Header */}
        <header className="flex flex-col md:flex-row md:items-center justify-between gap-4 glass-panel p-6 rounded-3xl border border-slate-200 shadow-2xl">
          <div className="flex items-center gap-4">
            <div className="h-12 w-12 rounded-2xl bg-gradient-to-tr from-purple-600 via-indigo-600 to-blue-600 flex items-center justify-center font-bold text-2xl text-white shadow-lg shadow-purple-600/30">
              👥
            </div>
            <div>
              <div className="flex items-center gap-2.5">
                <h1 className="text-2xl font-extrabold text-[#1e2432] tracking-tight">Users, Dynamic Roles &amp; RBAC</h1>
                <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider bg-[#423A8E]/10 border border-[#423A8E]/30 text-[#423A8E]">
                  {institutionType === "SCHOOL_K12" ? "SCHOOL RBAC" : "INSTITUTION RBAC"}
                </span>
              </div>
              <p className="text-xs text-slate-500 mt-0.5">
                Manage staff/teacher/student logins and configure custom per-module role permissions dynamically
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            {canManageAdmin && (
              <button
                onClick={handleSeedRolePresets}
                disabled={seedingRoles}
                className="px-4 py-2.5 rounded-xl text-xs font-bold bg-[#198754]/10 text-[#198754] border border-[#198754]/30 hover:bg-emerald-600/30 transition-all disabled:opacity-50"
              >
                {seedingRoles ? "Seeding..." : "🌱 Seed Recommended Roles"}
              </button>
            )}
            {roleOptions.length > 0 && (
              <button
                onClick={() => {
                  setError(null);
                  setIsModalOpen(true);
                }}
                className="px-4 py-2.5 rounded-xl text-xs font-bold bg-[#423A8E] hover:bg-[#352e75] text-white shadow-md shadow-purple-600/30 transition-all shrink-0 flex items-center gap-1.5"
              >
                + Provision User Account
              </button>
            )}
          </div>
        </header>

        {/* Tab Bar */}
        <div className="flex border-b border-slate-200 space-x-2">
          <button
            onClick={() => setActiveTab("users")}
            className={`pb-3 px-4 text-sm font-bold border-b-2 transition-colors flex items-center gap-2 ${
              activeTab === "users" ? "border-[#423A8E] text-[#423A8E]" : "border-transparent text-slate-500 hover:text-[#1e2432]"
            }`}
          >
            <span>👤</span> User Accounts ({users.length})
          </button>
          <button
            onClick={() => setActiveTab("roles")}
            className={`pb-3 px-4 text-sm font-bold border-b-2 transition-colors flex items-center gap-2 ${
              activeTab === "roles" ? "border-[#423A8E] text-[#423A8E]" : "border-transparent text-slate-500 hover:text-[#1e2432]"
            }`}
          >
            <span>🛡️</span> Dynamic Role Builder &amp; Permissions ({tenantRoles.length})
          </button>
        </div>

        {error && (
          <div className="p-4 rounded-2xl bg-[#DC3545]/10 border border-[#DC3545]/30 text-[#DC3545] text-xs font-bold">
            {error}
          </div>
        )}

        {/* TAB 1: USERS */}
        {activeTab === "users" && (
          <div className="glass-panel p-6 rounded-3xl border border-slate-200 space-y-4">
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 border-b border-slate-200 pb-3">
              <h2 className="text-sm font-bold text-[#1e2432] uppercase tracking-wider flex items-center gap-2">
                <span>👤</span> Faculty & Institutional Directory ({filteredUsers.length}
                {filteredUsers.length !== users.length ? ` of ${users.length}` : ""})
              </h2>
              <div className="flex flex-wrap items-center gap-2 text-xs font-bold">
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search name, phone, qualification, email..."
                  className="px-3 py-1.5 rounded-xl bg-slate-50 border border-slate-300 text-xs font-medium text-[#1e2432] w-60 focus:outline-none focus:border-[#423A8E]"
                />
                {departments.length > 0 && (
                  <select
                    value={deptFilter}
                    onChange={(e) => setDeptFilter(e.target.value ? Number(e.target.value) : "")}
                    className="px-3 py-1.5 rounded-xl bg-slate-50 border border-slate-300 text-xs font-semibold text-slate-700"
                  >
                    <option value="">All Departments</option>
                    {departments.map((d) => (
                      <option key={d.id} value={d.id}>
                        {d.name}
                      </option>
                    ))}
                  </select>
                )}
                <button
                  disabled={page <= 1}
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                  className="px-3 py-1 rounded-xl bg-slate-50 border border-slate-200 hover:bg-slate-100 disabled:opacity-40"
                >
                  ◀ Prev
                </button>
                <span className="px-2.5 py-1 rounded-xl bg-[#423A8E]/10 text-[#423A8E] border border-[#423A8E]/30">
                  Page {page}
                </span>
                <button
                  disabled={users.length < 50}
                  onClick={() => setPage((p) => p + 1)}
                  className="px-3 py-1 rounded-xl bg-slate-50 border border-slate-200 hover:bg-slate-100 disabled:opacity-40"
                >
                  Next ▶
                </button>
              </div>
            </div>

            {loading ? (
              <div className="h-40 glass-card rounded-2xl animate-pulse"></div>
            ) : filteredUsers.length === 0 ? (
              <div className="p-8 text-center text-xs text-slate-500">No faculty or user records matched.</div>
            ) : (
              <UserTable
                users={filteredUsers}
                onToggle={onToggle}
                onReset={onReset}
                onRoleChange={onRoleChange}
                tenantRoles={tenantRoles}
                onEditDetails={openEditProfileModal}
                onOpenAssignModal={(u) => {
                  setAssignTargetUser(u);
                  setAssignCustomRoleId(u.custom_role_id || "");
                  setAssignLinkedStudentId(u.linked_student_id || "");
                }}
                canManage={canManageAdmin}
              />
            )}
          </div>
        )}

        {/* TAB 2: DYNAMIC ROLE BUILDER */}
        {activeTab === "roles" && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            {/* Left Role List */}
            <div className="lg:col-span-4 glass-panel p-5 rounded-3xl border border-slate-200 space-y-4">
              <div className="flex items-center justify-between border-b border-slate-200 pb-3">
                <h2 className="text-xs font-bold uppercase tracking-wider text-slate-700">Dynamic Roles</h2>
                {canManageAdmin && (
                  <button
                    onClick={() => setIsCreateRoleModalOpen(true)}
                    className="px-3 py-1.5 rounded-xl text-xs font-bold bg-[#423A8E] hover:bg-[#352e75] text-white"
                  >
                    + Custom Role
                  </button>
                )}
              </div>

              {tenantRoles.length === 0 ? (
                <div className="p-6 text-center space-y-3 bg-slate-50 rounded-2xl border border-slate-200">
                  <p className="text-xs text-slate-500">No custom roles configured yet.</p>
                  {canManageAdmin && (
                    <button
                      onClick={handleSeedRolePresets}
                      className="px-3 py-2 rounded-xl text-xs font-bold bg-[#198754] hover:bg-[#157347] text-white"
                    >
                      🌱 Seed Recommended Roles
                    </button>
                  )}
                </div>
              ) : (
                <div className="space-y-2 max-h-[540px] overflow-y-auto pr-1">
                  {tenantRoles.map((r) => (
                    <button
                      key={r.id}
                      onClick={() => {
                        setSelectedRoleId(r.id);
                        setEditingPerms(r.permissions || []);
                      }}
                      className={`w-full text-left p-3.5 rounded-2xl border transition-all ${
                        selectedRoleId === r.id
                          ? "bg-[#423A8E]/10 border-[#423A8E] text-[#1e2432]"
                          : "bg-slate-50 border-slate-200 hover:border-slate-300 text-slate-700"
                      }`}
                    >
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-extrabold">{r.display_name}</span>
                        <span className="text-[9px] font-mono uppercase px-2 py-0.5 rounded bg-slate-100 text-slate-700">
                          {r.portal_scope}
                        </span>
                      </div>
                      <p className="text-[11px] text-slate-500 mt-1 line-clamp-2">{r.description || r.code}</p>
                      <div className="flex items-center justify-between mt-2 text-[10px] text-slate-500 font-semibold">
                        <span>{r.permissions?.includes("*") ? "All Permissions" : `${r.permissions?.length || 0} permissions`}</span>
                        <span>{r.assigned_users_count} user(s)</span>
                      </div>
                    </button>
                  ))}
                </div>
              )}
            </div>

            {/* Right Permission Matrix Editor */}
            <div className="lg:col-span-8 glass-panel p-6 rounded-3xl border border-slate-200 space-y-5">
              {!activeRoleObj ? (
                <div className="h-64 flex items-center justify-center text-xs text-slate-500">
                  Select a dynamic role on the left (or seed presets) to inspect and customize permissions.
                </div>
              ) : (
                <>
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-200 pb-4">
                    <div>
                      <h3 className="text-lg font-extrabold text-[#1e2432] flex items-center gap-2">
                        <span>{activeRoleObj.display_name}</span>
                        <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-[#423A8E]/10 text-[#423A8E]">
                          {activeRoleObj.code}
                        </span>
                      </h3>
                      <p className="text-xs text-slate-500 mt-0.5">{activeRoleObj.description || "Custom institutional role"}</p>
                    </div>
                    {canManageAdmin && (
                      <div className="flex items-center gap-2">
                        {!activeRoleObj.is_system && (
                          <button
                            onClick={() => handleDeleteRole(activeRoleObj)}
                            className="px-3 py-2 rounded-xl text-xs font-bold bg-[#DC3545]/10 text-[#DC3545] border border-[#DC3545]/30 hover:bg-rose-500/25"
                          >
                            Delete
                          </button>
                        )}
                        <button
                          onClick={handleSaveRolePermissions}
                          disabled={savingPerms}
                          className="px-4 py-2 rounded-xl text-xs font-bold bg-[#423A8E] hover:bg-[#352e75] text-white shadow-md disabled:opacity-50"
                        >
                          {savingPerms ? "Saving..." : "Save Role Permissions"}
                        </button>
                      </div>
                    )}
                  </div>

                  {editingPerms.includes("*") ? (
                    <div className="p-5 rounded-2xl bg-[#198754]/10 border border-[#198754]/30 text-xs text-[#198754] flex items-center justify-between">
                      <div>
                        <p className="font-bold">Full Institution Superuser Access (`*`)</p>
                        <p className="text-[11px] text-[#198754]/80 mt-0.5">
                          This admin role bypasses individual permission locks across all modules in your institution.
                        </p>
                      </div>
                      {canManageAdmin && (
                        <button
                          onClick={() => setEditingPerms([])}
                          className="px-3 py-1.5 rounded-xl bg-slate-50 border border-slate-300 text-xs font-bold text-slate-800"
                        >
                          Switch to Granular
                        </button>
                      )}
                    </div>
                  ) : (
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4 max-h-[500px] overflow-y-auto pr-1">
                      {Object.entries(permsByModule).map(([modName, items]) => (
                        <div key={modName} className="p-4 rounded-2xl bg-slate-50 border border-slate-200 space-y-2.5">
                          <h4 className="text-[11px] font-extrabold uppercase tracking-wider text-[#423A8E] border-b border-slate-200 pb-1.5">
                            {modName.replace("_", " ")} Module
                          </h4>
                          <div className="space-y-2">
                            {items.map((perm) => (
                              <label key={perm.key} className="flex items-start gap-2.5 cursor-pointer text-xs">
                                <input
                                  type="checkbox"
                                  disabled={!canManageAdmin}
                                  checked={editingPerms.includes(perm.key)}
                                  onChange={() => setEditingPerms((prev) => togglePermInList(prev, perm.key))}
                                  className="mt-0.5 accent-purple-500 cursor-pointer"
                                />
                                <div>
                                  <p className="font-semibold text-slate-800">{perm.label}</p>
                                  <p className="text-[10px] text-slate-500">{perm.description}</p>
                                </div>
                              </label>
                            ))}
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </>
              )}
            </div>
          </div>
        )}

        {/* Modal: Create User */}
        {isModalOpen && (
          <div className="fixed inset-0 bg-slate-900/40 backdrop-blur-sm z-50 flex items-center justify-center p-4">
            <div className="glass-panel max-w-2xl w-full p-6 rounded-3xl border border-slate-200 shadow-2xl space-y-5 max-h-[90vh] overflow-y-auto">
              <div className="flex items-center justify-between border-b border-slate-200 pb-3">
                <h3 className="text-base font-bold text-[#1e2432]">Provision New Faculty / User Account</h3>
                <button
                  onClick={() => {
                    setError(null);
                    setIsModalOpen(false);
                  }}
                  className="text-slate-500 hover:text-[#1e2432] font-bold"
                >
                  ✕
                </button>
              </div>

              {error && (
                <div className="p-3 rounded-xl bg-[#DC3545]/10 border border-[#DC3545]/30 text-[#DC3545] text-xs font-bold">
                  {error}
                </div>
              )}

              <form onSubmit={createUser} className="space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1.5">User Email</label>
                    <input
                      type="email"
                      required
                      placeholder="e.g. meera.cse@college.edu"
                      value={email}
                      onChange={(e) => {
                        setEmail(e.target.value);
                        if (error) setError(null);
                      }}
                      className="w-full px-4 py-2.5 rounded-xl bg-slate-50 border border-slate-300 text-xs text-[#1e2432] focus:outline-none focus:border-[#423A8E]"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1.5">Password</label>
                    <input
                      type="password"
                      required
                      placeholder="••••••••"
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      className="w-full px-4 py-2.5 rounded-xl bg-slate-50 border border-slate-300 text-xs text-[#1e2432] focus:outline-none focus:border-[#423A8E]"
                    />
                  </div>
                </div>


                {duplicateEmailUser && (
                  <div className="p-3 rounded-xl bg-amber-50 border border-amber-300 text-amber-900 text-xs flex flex-wrap items-center justify-between gap-2">
                    <span>
                      <strong>{duplicateEmailUser.email}</strong> already exists in this directory. Use{" "}
                      <strong>Edit Details</strong> instead of creating a duplicate login.
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        setIsModalOpen(false);
                        openEditProfileModal(duplicateEmailUser);
                      }}
                      className="px-3 py-1 rounded-lg bg-amber-600 hover:bg-amber-700 text-white font-bold text-[11px]"
                    >
                      Edit Existing Profile →
                    </button>
                  </div>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                      Assigned Role (System &amp; Custom)
                    </label>
                    <select
                      value={newCustomRoleId ? `custom:${newCustomRoleId}` : `base:${newRole}`}
                      onChange={(e) => {
                        const val = e.target.value;
                        if (val.startsWith("custom:")) {
                          const trId = Number(val.split(":")[1]);
                          const tr = tenantRoles.find((r) => r.id === trId);
                          setNewCustomRoleId(trId);
                          if (tr?.portal_scope === "ADMIN") setNewRole("iqac");
                          else setNewRole("faculty");
                        } else {
                          setNewCustomRoleId("");
                          const base = val.startsWith("base:") ? val.split(":")[1] : val;
                          setNewRole(base);
                        }
                      }}
                      className="w-full px-3 py-2.5 rounded-xl bg-slate-50 border border-slate-300 text-xs text-[#1e2432] font-semibold"
                    >
                      <optgroup label="Standard System Roles">
                        {roleOptions.map((r) => (
                          <option key={r} value={`base:${r}`}>
                            {r.toUpperCase()}
                          </option>
                        ))}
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
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                      Role Scope &amp; Access Tier
                    </label>
                    <div className="px-3 py-2 rounded-xl bg-slate-50 border border-slate-300 text-xs flex items-center justify-between min-h-[42px]">
                      <span className="font-semibold text-slate-700">
                        {selectedCreateCustomRole
                          ? `${selectedCreateCustomRole.display_name} [${selectedCreateCustomRole.portal_scope}]`
                          : `Standard ${newRole.toUpperCase()} Permissions`}
                      </span>
                      {selectedCreateCustomRole && (
                        <button
                          type="button"
                          onClick={() => {
                            setNewCustomRoleId("");
                            setNewRole((roleOptions[0] || "faculty"));
                          }}
                          className="text-[10px] text-purple-700 hover:underline font-bold ml-2"
                        >
                          Clear Custom
                        </button>
                      )}
                    </div>
                  </div>
                </div>

                {(selectedCreateCustomRole?.portal_scope === "STUDENT" || selectedCreateCustomRole?.portal_scope === "PARENT") && (
                  <div>
                    <label className="block text-xs font-semibold text-[#198754] mb-1.5">Link Student Record (Required for Portal)</label>
                    <select
                      required
                      value={newLinkedStudentId}
                      onChange={(e) => {
                        const sid = e.target.value ? Number(e.target.value) : "";
                        setNewLinkedStudentId(sid);
                        if (sid !== "") {
                          const matchedStu = students.find((st) => st.id === sid);
                          if (matchedStu) {
                            if (!email && matchedStu.email && selectedCreateCustomRole?.portal_scope === "STUDENT") {
                              setEmail(matchedStu.email);
                            }
                            if (!createProfile.full_name && matchedStu.name) {
                              setCreateProfile((prev) => ({
                                ...prev,
                                full_name: matchedStu.name,
                                phone: prev.phone || matchedStu.phone || "",
                              }));
                            }
                          }
                        }
                      }}
                      className="w-full px-3 py-2.5 rounded-xl bg-slate-50 border border-[#198754]/30 text-xs text-[#1e2432]"
                    >
                      <option value="">-- Choose Student --</option>
                      {students.map((st) => (
                        <option key={st.id} value={st.id}>{st.roll_no} — {st.name}</option>
                      ))}
                    </select>
                  </div>
                )}

                {selectedCreateCustomRole?.portal_scope !== "STUDENT" &&
                  selectedCreateCustomRole?.portal_scope !== "PARENT" && (
                    <>
                      <FacultyProfileFields
                        form={createProfile}
                        onChange={setCreateProfile}
                        departments={departments}
                      />

                      <label className="flex items-center gap-2 p-3 rounded-xl bg-indigo-50/70 border border-indigo-200 text-xs font-semibold text-indigo-900 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={syncToHr}
                          onChange={(e) => setSyncToHr(e.target.checked)}
                          className="accent-[#423A8E]"
                        />
                        Also add to Staff, HR &amp; Payroll Roster (enables Leave &amp; Monthly Salary Setup in HR)
                      </label>
                    </>
                  )}

                <div className="flex justify-end gap-3 pt-2">
                  <button
                    type="button"
                    onClick={() => {
                      setError(null);
                      setIsModalOpen(false);
                    }}
                    className="px-4 py-2 rounded-xl text-xs font-semibold bg-slate-100 text-slate-700 hover:bg-slate-200"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={busy}
                    className="px-5 py-2 rounded-xl text-xs font-semibold bg-[#423A8E] text-white hover:bg-[#352e75] shadow-md disabled:opacity-50"
                  >
                    {busy ? "Creating..." : "Create Account"}
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}

        {/* Modal: Edit Faculty / Staff Profile Details */}
        {editTargetUser && (
          <div className="fixed inset-0 bg-slate-900/40 backdrop-blur-sm z-50 flex items-center justify-center p-4">
            <div className="glass-panel max-w-2xl w-full p-6 rounded-3xl border border-slate-200 shadow-2xl space-y-5 max-h-[90vh] overflow-y-auto">
              <div className="flex items-center justify-between border-b border-slate-200 pb-3">
                <div>
                  <h3 className="text-base font-bold text-[#1e2432]">Edit Faculty & Staff Profile</h3>
                  <p className="text-xs text-slate-500">{editTargetUser.email}</p>
                </div>
                <button
                  onClick={() => {
                    setError(null);
                    setEditTargetUser(null);
                  }}
                  className="text-slate-500 hover:text-[#1e2432] font-bold"
                >
                  ✕
                </button>
              </div>
              {error && (
                <div className="p-3 rounded-xl bg-[#DC3545]/10 border border-[#DC3545]/30 text-[#DC3545] text-xs font-bold">
                  {error}
                </div>
              )}
              <form onSubmit={handleEditProfileSubmit} className="space-y-4">
                <FacultyProfileFields
                  form={editProfile}
                  onChange={setEditProfile}
                  departments={departments}
                />
                <div className="flex justify-end gap-3 pt-2">
                  <button
                    type="button"
                    onClick={() => {
                      setError(null);
                      setEditTargetUser(null);
                    }}
                    className="px-4 py-2 rounded-xl text-xs font-semibold bg-slate-100 text-slate-700 hover:bg-slate-200"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={savingEdit}
                    className="px-5 py-2 rounded-xl text-xs font-semibold bg-emerald-600 hover:bg-emerald-700 text-white shadow-md disabled:opacity-50"
                  >
                    {savingEdit ? "Saving..." : "Save Faculty Profile"}
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}

        {/* Modal: Assign Custom Role to User */}
        {assignTargetUser && (
          <div className="fixed inset-0 bg-slate-900/40 backdrop-blur-sm z-50 flex items-center justify-center p-4">
            <div className="glass-panel max-w-md w-full p-6 rounded-3xl border border-slate-200 shadow-2xl space-y-5">
              <div className="flex items-center justify-between border-b border-slate-200 pb-3">
                <h3 className="text-base font-bold text-[#1e2432]">Assign Dynamic Role: {assignTargetUser.email}</h3>
                <button
                  onClick={() => {
                    setError(null);
                    setAssignTargetUser(null);
                  }}
                  className="text-slate-500 hover:text-[#1e2432] font-bold"
                >
                  ✕
                </button>
              </div>
              {error && (
                <div className="p-3 rounded-xl bg-[#DC3545]/10 border border-[#DC3545]/30 text-[#DC3545] text-xs font-bold">
                  {error}
                </div>
              )}
              <form onSubmit={handleAssignRoleSubmit} className="space-y-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1.5">Dynamic Role</label>
                  <select
                    value={assignCustomRoleId}
                    onChange={(e) => setAssignCustomRoleId(e.target.value ? Number(e.target.value) : "")}
                    className="w-full px-4 py-2.5 rounded-xl bg-slate-50 border border-slate-300 text-xs text-[#1e2432]"
                  >
                    <option value="">-- Clear Custom Role (Use Base System Role) --</option>
                    {tenantRoles.map((tr) => (
                      <option key={tr.id} value={tr.id}>{tr.display_name} ({tr.portal_scope})</option>
                    ))}
                  </select>
                </div>

                {(selectedAssignCustomRole?.portal_scope === "STUDENT" || selectedAssignCustomRole?.portal_scope === "PARENT") && (
                  <div>
                    <label className="block text-xs font-semibold text-[#198754] mb-1.5">Linked Student</label>
                    <select
                      required
                      value={assignLinkedStudentId}
                      onChange={(e) => setAssignLinkedStudentId(e.target.value ? Number(e.target.value) : "")}
                      className="w-full px-4 py-2.5 rounded-xl bg-slate-50 border border-[#198754]/30 text-xs text-[#1e2432]"
                    >
                      <option value="">-- Select Student --</option>
                      {students.map((st) => (
                        <option key={st.id} value={st.id}>{st.roll_no} — {st.name}</option>
                      ))}
                    </select>
                  </div>
                )}

                <div className="flex justify-end gap-3 pt-2">
                  <button
                    type="button"
                    onClick={() => setAssignTargetUser(null)}
                    className="px-4 py-2 rounded-xl text-xs font-semibold bg-slate-100 text-slate-700"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={assigningBusy}
                    className="px-5 py-2 rounded-xl text-xs font-semibold bg-[#423A8E] hover:bg-[#352e75] text-white"
                  >
                    {assigningBusy ? "Saving..." : "Apply Dynamic Role"}
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}

        {/* Modal: Create Custom Role */}
        {isCreateRoleModalOpen && (
          <div className="fixed inset-0 bg-slate-900/40 backdrop-blur-sm z-50 flex items-center justify-center p-4">
            <div className="glass-panel max-w-2xl w-full p-6 rounded-3xl border border-slate-200 shadow-2xl space-y-5 max-h-[90vh] overflow-y-auto">
              <div className="flex items-center justify-between border-b border-slate-200 pb-3">
                <h3 className="text-base font-bold text-[#1e2432]">Create Custom Dynamic Role</h3>
                <button
                  onClick={() => {
                    setError(null);
                    setIsCreateRoleModalOpen(false);
                  }}
                  className="text-slate-500 hover:text-[#1e2432] font-bold"
                >
                  ✕
                </button>
              </div>
              {error && (
                <div className="p-3 rounded-xl bg-[#DC3545]/10 border border-[#DC3545]/30 text-[#DC3545] text-xs font-bold">
                  {error}
                </div>
              )}
              <form onSubmit={handleCreateCustomRole} className="space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">Role Code</label>
                    <input
                      required
                      placeholder="e.g. TRANSPORT_MGR"
                      value={roleCode}
                      onChange={(e) => setRoleCode(e.target.value)}
                      className="w-full px-3 py-2 rounded-xl bg-slate-50 border border-slate-300 text-xs text-[#1e2432] font-mono uppercase"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">Display Name</label>
                    <input
                      required
                      placeholder="e.g. Bus Transport In-Charge"
                      value={roleDisplayName}
                      onChange={(e) => setRoleDisplayName(e.target.value)}
                      className="w-full px-3 py-2 rounded-xl bg-slate-50 border border-slate-300 text-xs text-[#1e2432]"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">Portal Scope</label>
                    <select
                      value={roleScope}
                      onChange={(e) => setRoleScope(e.target.value)}
                      className="w-full px-3 py-2 rounded-xl bg-slate-50 border border-slate-300 text-xs text-[#1e2432]"
                    >
                      <option value="CUSTOM_STAFF">CUSTOM_STAFF (Dedicated ERP Role)</option>
                      <option value="FACULTY">FACULTY / TEACHER (Academic + LMS)</option>
                      <option value="ADMIN">ADMIN (Principal / IQAC)</option>
                      <option value="STUDENT">STUDENT (Self Portal)</option>
                      <option value="PARENT">PARENT (Guardian Portal)</option>
                    </select>
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Description</label>
                  <input
                    placeholder="Short responsibility summary"
                    value={roleDesc}
                    onChange={(e) => setRoleDesc(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl bg-slate-50 border border-slate-300 text-xs text-[#1e2432]"
                  />
                </div>

                <div className="space-y-2">
                  <p className="text-xs font-bold text-slate-700">Initial Module Permissions</p>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 max-h-56 overflow-y-auto p-2 rounded-2xl bg-white border border-slate-200">
                    {permCatalog.map((p) => (
                      <label key={p.key} className="flex items-start gap-2 text-xs p-1.5 rounded-lg hover:bg-slate-50 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={roleCreatePerms.includes(p.key)}
                          onChange={() => setRoleCreatePerms((prev) => togglePermInList(prev, p.key))}
                          className="mt-0.5 accent-indigo-500"
                        />
                        <span className="text-slate-800 text-[11px]">{p.label}</span>
                      </label>
                    ))}
                  </div>
                </div>

                <div className="flex justify-end gap-3 pt-2">
                  <button
                    type="button"
                    onClick={() => setIsCreateRoleModalOpen(false)}
                    className="px-4 py-2 rounded-xl text-xs font-semibold bg-slate-100 text-slate-700"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={creatingRole}
                    className="px-5 py-2 rounded-xl text-xs font-semibold bg-[#423A8E] hover:bg-[#352e75] text-white"
                  >
                    {creatingRole ? "Creating..." : "Create Role"}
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
