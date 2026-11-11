"use client";

import { useCallback, useEffect, useState } from "react";
import { api } from "@/lib/api";

const MONTH_OPTIONS = [
  { v: 1, l: "January" }, { v: 2, l: "February" }, { v: 3, l: "March" },
  { v: 4, l: "April" }, { v: 5, l: "May" }, { v: 6, l: "June" },
  { v: 7, l: "July" }, { v: 8, l: "August" }, { v: 9, l: "September" },
  { v: 10, l: "October" }, { v: 11, l: "November" }, { v: 12, l: "December" },
];

export default function HrPayrollPage() {
  const [me, setMe] = useState<any>(null);
  const [activeTab, setActiveTab] = useState<"employees" | "leaves" | "payroll" | "myportal">("employees");
  const [loading, setLoading] = useState(true);
  const [toast, setToast] = useState("");
  const [error, setError] = useState<string | null>(null);

  // Core HR state
  const [analytics, setAnalytics] = useState<any>(null);
  const [employees, setEmployees] = useState<any[]>([]);
  const [empSearch, setEmpSearch] = useState("");
  const [empCadre, setEmpCadre] = useState("");
  const [departments, setDepartments] = useState<any[]>([]);
  const [usersList, setUsersList] = useState<any[]>([]);

  // Leave state
  const [leaveTypes, setLeaveTypes] = useState<any[]>([]);
  const [leaveApps, setLeaveApps] = useState<any[]>([]);
  const [leaveStatusFilter, setLeaveStatusFilter] = useState("PENDING");
  const [myProfile, setMyProfile] = useState<any>(null);
  const [myLeaves, setMyLeaves] = useState<any>(null);
  const [myPayslips, setMyPayslips] = useState<any[]>([]);

  // Payroll state
  const [salaryComponents, setSalaryComponents] = useState<any[]>([]);
  const [payrollRuns, setPayrollRuns] = useState<any[]>([]);
  const [selectedRun, setSelectedRun] = useState<any>(null);
  const [runPayslips, setRunPayslips] = useState<any[]>([]);
  const [runMonth, setRunMonth] = useState<number>(new Date().getMonth() + 1);
  const [runYear, setRunYear] = useState<number>(new Date().getFullYear());
  const [runningPayroll, setRunningPayroll] = useState(false);
  const [syncingUsers, setSyncingUsers] = useState(false);

  // Printable Payslip Modal
  const [activePayslip, setActivePayslip] = useState<any>(null);

  // Add/Edit Staff Modal
  const [isEmpModalOpen, setIsEmpModalOpen] = useState(false);
  const [editingEmpId, setEditingEmpId] = useState<number | null>(null);
  const [eCode, setECode] = useState("");
  const [eName, setEName] = useState("");
  const [eEmail, setEEmail] = useState("");
  const [ePhone, setEPhone] = useState("");
  const [eUserId, setEUserId] = useState<number | "">("");
  const [eDeptId, setEDeptId] = useState<number | "">("");
  const [eDesignation, setEDesignation] = useState("Assistant Professor");
  const [eCadre, setECadre] = useState("TEACHING");
  const [eEmpType, setEEmpType] = useState("PERMANENT");
  const [eDoj, setEDoj] = useState("");
  const [eQual, setEQual] = useState("");
  const [eSpec, setESpec] = useState("");
  const [eExp, setEExp] = useState(0);
  const [eBed, setEBed] = useState(false);
  const [eClassTch, setEClassTch] = useState(false);
  const [eNet, setENet] = useState(false);
  const [ePhd, setEPhd] = useState(false);
  const [ePayScale, setEPayScale] = useState("");
  const [ePan, setEPan] = useState("");
  const [eUan, setEUan] = useState("");
  const [eBankName, setEBankName] = useState("");
  const [eBankAcc, setEBankAcc] = useState("");
  const [eIfsc, setEIfsc] = useState("");
  const [savingEmp, setSavingEmp] = useState(false);

  // Salary Structure Modal
  const [salaryEmp, setSalaryEmp] = useState<any>(null);
  const [sGrade, setSGrade] = useState("");
  const [sBasic, setSBasic] = useState(35000);
  const [sComps, setSComps] = useState<any[]>([]);
  const [savingSalary, setSavingSalary] = useState(false);

  // Self-Service Leave Apply Form
  const [applyTypeId, setApplyTypeId] = useState<number | "">("");
  const [applyStart, setApplyStart] = useState(new Date().toISOString().slice(0, 10));
  const [applyEnd, setApplyEnd] = useState(new Date().toISOString().slice(0, 10));
  const [applyDays, setApplyDays] = useState<string>("");
  const [applyReason, setApplyReason] = useState("");
  const [submittingLeave, setSubmittingLeave] = useState(false);

  // Add Leave Type / Salary Component inline forms
  const [newLtCode, setNewLtCode] = useState("");
  const [newLtName, setNewLtName] = useState("");
  const [newLtQuota, setNewLtQuota] = useState(10);
  const [newLtPaid, setNewLtPaid] = useState(true);
  const [newCompCode, setNewCompCode] = useState("");
  const [newCompName, setNewCompName] = useState("");
  const [newCompType, setNewCompType] = useState("EARNING");
  const [newCompMode, setNewCompMode] = useState("FIXED");
  const [newCompVal, setNewCompVal] = useState(1000);

  const loadAll = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const userMe = await api.me();
      setMe(userMe);

      const perms: string[] = userMe.permissions || ["*"];
      const hasP = (k: string) =>
        perms.includes("*") || perms.includes(k) || perms.includes(`${k.split(".")[0]}.*`);

      const canManageStaff = hasP("hr.staff.manage");
      const canApproveLeave = hasP("hr.leave.approve");
      const canRunPayroll = hasP("hr.payroll.run");

      if (!canManageStaff && !canApproveLeave && !canRunPayroll) {
        setActiveTab("myportal");
      }

      const [anaRes, ltRes, myProfRes, myLvRes, myPayRes] = await Promise.all([
        api.getHrAnalytics().catch(() => null),
        api.listHrLeaveTypes().catch(() => []),
        api.getMyHrProfile().catch(() => null),
        api.getMyHrLeaves().catch(() => null),
        api.getMyHrPayslips().catch(() => []),
      ]);

      setAnalytics(anaRes);
      const lts = Array.isArray(ltRes) ? ltRes : [];
      setLeaveTypes(lts);
      if (!applyTypeId && lts.length > 0) setApplyTypeId(lts[0].id);
      setMyProfile(myProfRes);
      setMyLeaves(myLvRes);
      setMyPayslips(Array.isArray(myPayRes) ? myPayRes : []);

      if (canManageStaff || canApproveLeave || canRunPayroll) {
        const [empRes, appRes, deptRes] = await Promise.all([
          api.listHrEmployees(empSearch || undefined, empCadre || undefined).catch(() => []),
          api.listHrLeaveApplications(leaveStatusFilter).catch(() => []),
          api.listDepartments(1, 100).catch(() => ({ items: [] })),
        ]);
        setEmployees(Array.isArray(empRes) ? empRes : []);
        setLeaveApps(Array.isArray(appRes) ? appRes : []);
        setDepartments(Array.isArray(deptRes?.items) ? deptRes.items : Array.isArray(deptRes) ? deptRes : []);
      }

      if (canManageStaff) {
        const usrRes = await api.listUsers(1, 100).catch(() => ({ items: [] }));
        setUsersList(Array.isArray(usrRes?.items) ? usrRes.items : Array.isArray(usrRes) ? usrRes : []);
      }

      if (canRunPayroll || canManageStaff) {
        const [compRes, runRes] = await Promise.all([
          api.listHrSalaryComponents().catch(() => []),
          api.listHrPayrollRuns().catch(() => []),
        ]);
        setSalaryComponents(Array.isArray(compRes) ? compRes : []);
        const runs = Array.isArray(runRes) ? runRes : [];
        setPayrollRuns(runs);
        if (runs.length > 0) {
          const targetRun = runs[0];
          setSelectedRun(targetRun);
          const slips = await api.listHrRunPayslips(targetRun.id).catch(() => []);
          setRunPayslips(Array.isArray(slips) ? slips : []);
        }
      }
    } catch (err: any) {
      setError(err?.message || "Failed to load HR & Payroll workspace");
    } finally {
      setLoading(false);
    }
  }, [empSearch, empCadre, leaveStatusFilter, applyTypeId]);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  const perms: string[] = me?.permissions || ["*"];
  const hasPerm = (k: string) =>
    perms.includes("*") || perms.includes(k) || perms.includes(`${k.split(".")[0]}.*`);

  const canManageStaff = hasPerm("hr.staff.manage");
  const canApproveLeave = hasPerm("hr.leave.approve");
  const canRunPayroll = hasPerm("hr.payroll.run");
  const isSchoolMode = me?.institution_config?.institution_type === "SCHOOL_K12";

  const openAddEmployeeModal = () => {
    setEditingEmpId(null);
    setECode(`EMP-${String(employees.length + 1).padStart(3, "0")}`);
    setEName("");
    setEEmail("");
    setEPhone("");
    setEUserId("");
    setEDeptId("");
    setEDesignation(isSchoolMode ? "PGT Teacher" : "Assistant Professor");
    setECadre("TEACHING");
    setEEmpType("PERMANENT");
    setEDoj(new Date().toISOString().slice(0, 10));
    setEQual(isSchoolMode ? "M.Sc, B.Ed" : "Ph.D / M.Tech");
    setESpec("");
    setEExp(0);
    setEBed(isSchoolMode);
    setEClassTch(false);
    setENet(false);
    setEPhd(false);
    setEPayScale(isSchoolMode ? "PRT/PGT Scale" : "7th CPC Level 10");
    setEPan("");
    setEUan("");
    setEBankName("");
    setEBankAcc("");
    setEIfsc("");
    setIsEmpModalOpen(true);
  };

  const openEditEmployeeModal = (emp: any) => {
    setEditingEmpId(emp.id);
    setECode(emp.employee_code || "");
    setEName(emp.full_name || "");
    setEEmail(emp.email || "");
    setEPhone(emp.phone || "");
    setEUserId(emp.user_id || "");
    setEDeptId(emp.department_id || "");
    setEDesignation(emp.designation || "");
    setECadre(emp.cadre_type || "TEACHING");
    setEEmpType(emp.employment_type || "PERMANENT");
    setEDoj(emp.date_of_joining || "");
    setEQual(emp.highest_qualification || "");
    setESpec(emp.specialization || "");
    setEExp(emp.experience_years || 0);
    setEBed(!!emp.bed_ctet_qualified);
    setEClassTch(!!emp.is_class_teacher);
    setENet(!!emp.net_set_qualified);
    setEPhd(!!emp.phd_awarded);
    setEPayScale(emp.pay_scale_code || "");
    setEPan(emp.pan_number || "");
    setEUan(emp.uan_pf_number || "");
    setEBankName(emp.bank_name || "");
    setEBankAcc(emp.bank_account_no || "");
    setEIfsc(emp.ifsc_code || "");
    setIsEmpModalOpen(true);
  };

  const handleSaveEmployee = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingEmp(true);
    try {
      const payload = {
        employee_code: eCode,
        full_name: eName,
        email: eEmail || null,
        phone: ePhone || null,
        user_id: eUserId ? Number(eUserId) : null,
        department_id: eDeptId ? Number(eDeptId) : null,
        designation: eDesignation,
        cadre_type: eCadre,
        employment_type: eEmpType,
        date_of_joining: eDoj || null,
        highest_qualification: eQual || null,
        specialization: eSpec || null,
        experience_years: Number(eExp) || 0,
        bed_ctet_qualified: eBed,
        is_class_teacher: eClassTch,
        net_set_qualified: eNet,
        phd_awarded: ePhd,
        pay_scale_code: ePayScale || null,
        pan_number: ePan || null,
        uan_pf_number: eUan || null,
        bank_name: eBankName || null,
        bank_account_no: eBankAcc || null,
        ifsc_code: eIfsc || null,
        is_active: true,
      };
      if (editingEmpId) {
        await api.updateHrEmployee(editingEmpId, payload);
        setToast(`✓ Updated staff profile ${eCode}`);
      } else {
        await api.createHrEmployee(payload);
        setToast(`✓ Added staff member ${eName} (${eCode})`);
      }
      setIsEmpModalOpen(false);
      await loadAll();
    } catch (err: any) {
      alert(err?.message || "Failed to save employee");
    } finally {
      setSavingEmp(false);
    }
  };

  const openSalaryModal = (emp: any) => {
    setSalaryEmp(emp);
    const existing = emp.salary_structure;
    setSGrade(existing?.pay_grade || emp.pay_scale_code || "");
    setSBasic(existing?.basic_pay || 35000);
    if (existing?.components && existing.components.length > 0) {
      setSComps(existing.components);
    } else {
      setSComps(
        salaryComponents.map((c: any) => ({
          code: c.code,
          name: c.name,
          type: c.component_type,
          calc_mode: c.calc_mode,
          value: c.default_value,
        }))
      );
    }
  };

  const previewSalaryTotals = () => {
    let gross = Number(sBasic) || 0;
    let ded = 0;
    for (const c of sComps) {
      const val = Number(c.value) || 0;
      const amt = c.calc_mode === "PCT_OF_BASIC" ? (Number(sBasic) * val) / 100 : val;
      if (c.type === "DEDUCTION") ded += amt;
      else gross += amt;
    }
    return {
      gross: Math.round(gross),
      ded: Math.round(ded),
      net: Math.max(0, Math.round(gross - ded)),
    };
  };

  const handleSaveSalaryStructure = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!salaryEmp) return;
    setSavingSalary(true);
    try {
      await api.upsertEmployeeSalaryStructure(salaryEmp.id, {
        pay_grade: sGrade || null,
        basic_pay: Number(sBasic),
        components: sComps.map((c) => ({
          code: c.code,
          name: c.name,
          type: c.type,
          calc_mode: c.calc_mode,
          value: Number(c.value) || 0,
        })),
      });
      setToast(`✓ Saved salary structure for ${salaryEmp.full_name}`);
      setSalaryEmp(null);
      await loadAll();
    } catch (err: any) {
      alert(err?.message || "Failed to save salary structure");
    } finally {
      setSavingSalary(false);
    }
  };

  const handleApplyLeave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!applyTypeId) return;
    setSubmittingLeave(true);
    try {
      await api.applyHrLeave({
        leave_type_id: Number(applyTypeId),
        start_date: applyStart,
        end_date: applyEnd,
        total_days: applyDays ? Number(applyDays) : undefined,
        reason: applyReason,
      });
      setToast("✓ Leave application submitted for approval");
      setApplyReason("");
      setApplyDays("");
      await loadAll();
    } catch (err: any) {
      alert(err?.message || "Failed to apply for leave");
    } finally {
      setSubmittingLeave(false);
    }
  };

  const handleSyncUsers = async () => {
    setSyncingUsers(true);
    setError(null);
    try {
      const res = await api.syncHrFromUsers();
      setToast(
        `✓ Synced ${res.created_count} new faculty/staff profiles (${res.linked_count} linked) into HR & Payroll`
      );
      await loadAll();
    } catch (err: any) {
      setError(err?.message || "Failed to sync faculty & staff from Users");
    } finally {
      setSyncingUsers(false);
    }
  };

  const handleRunPayroll = async () => {
    setRunningPayroll(true);
    setError(null);
    try {
      const res = await api.executeHrPayroll({ month: runMonth, year: runYear });
      setToast(`✓ Generated payroll draft for ${res.pay_period_label} (${res.total_employees} staff)`);
      await loadAll();
    } catch (err: any) {
      setError(err?.message || "Failed to run payroll");
    } finally {
      setRunningPayroll(false);
    }
  };

  const openPayslipModal = async (payslipId: number) => {
    try {
      const details = await api.getHrPayslipDetails(payslipId);
      setActivePayslip(details);
    } catch (err: any) {
      alert(err?.message || "Unable to load payslip");
    }
  };

  if (loading && !me) {
    return (
      <div className="p-8 text-slate-700 animate-pulse text-sm font-medium">
        Loading HR, Leave &amp; Payroll Hub...
      </div>
    );
  }

  const salPreview = previewSalaryTotals();

  return (
    <div className="p-6 md:p-8 max-w-7xl mx-auto space-y-6">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4 border-b border-slate-200 pb-6 print:hidden">
        <div>
          <span className="px-2.5 py-1 rounded-full text-[10px] font-extrabold tracking-widest uppercase bg-[#423A8E]/10 text-[#423A8E] border border-[#423A8E]/30">
            {isSchoolMode ? "SCHOOL HR & STAFF PAYROLL" : "CAMPUS HR, FACULTY & PAYROLL"}
          </span>
          <h1 className="text-2xl md:text-3xl font-extrabold text-[#1e2432] mt-2 flex items-center gap-2">
            <span>👔</span> HR, Staff Profiles, Leave &amp; Payroll
          </h1>
          <p className="text-xs text-slate-500 mt-1 max-w-2xl">
            {isSchoolMode
              ? "Track B.Ed/CTET teacher qualifications, Class Teacher allowances, Vacation/Casual leave ledgers, and monthly payslips."
              : "Track AICTE/UGC Ph.D/NET cadres, Earned & On-Duty leave workflows, automated LOP salary structures, and monthly PDF payslips."}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {(canManageStaff || canRunPayroll) && (
            <button
              onClick={handleSyncUsers}
              disabled={syncingUsers}
              className="px-3.5 py-2 rounded-xl text-xs font-bold bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-300 disabled:opacity-50"
            >
              {syncingUsers
                ? "Syncing..."
                : `🔄 Sync Faculty from Users${
                    (analytics?.unsynced_staff_users_count ?? 0) > 0
                      ? ` (${analytics.unsynced_staff_users_count})`
                      : ""
                  }`}
            </button>
          )}
          {canManageStaff && (
            <>
              <button
                onClick={async () => {
                  try {
                    const r = await api.seedHrDefaults();
                    setToast(`✓ Synced presets (${r.created_leave_types} leave types, ${r.created_salary_components} salary components)`);
                    await loadAll();
                  } catch (e: any) {
                    alert(e?.message || "Seed failed");
                  }
                }}
                className="px-3.5 py-2 rounded-xl text-xs font-bold bg-slate-100 hover:bg-slate-200 text-slate-800 border border-slate-300"
              >
                ⚙️ Sync {isSchoolMode ? "School" : "College"} Presets
              </button>
              <button
                onClick={openAddEmployeeModal}
                className="px-4 py-2.5 rounded-xl text-xs font-bold bg-[#423A8E] hover:bg-[#352e75] text-white shadow-lg shadow-indigo-600/20"
              >
                + Add Staff Member
              </button>
            </>
          )}
        </div>
      </div>

      {/* KPI Strip */}
      {analytics?.scope === "ORG" ? (
        <div className="grid grid-cols-2 md:grid-cols-6 gap-3 print:hidden">
          <div className="glass-panel p-4 rounded-2xl border border-slate-200 ">
            <span className="text-[10px] font-bold uppercase text-slate-500">Active Staff</span>
            <p className="text-xl font-black text-[#1e2432] mt-1">{analytics.active_staff ?? 0}</p>
          </div>
          <div className="glass-panel p-4 rounded-2xl border border-slate-200 ">
            <span className="text-[10px] font-bold uppercase text-slate-500">Teaching Cadre</span>
            <p className="text-xl font-black text-[#423A8E] mt-1">{analytics.teaching_staff ?? 0}</p>
          </div>
          <div className="glass-panel p-4 rounded-2xl border border-slate-200 ">
            <span className="text-[10px] font-bold uppercase text-slate-500">
              {isSchoolMode ? "B.Ed / CTET" : "Ph.D Holders"}
            </span>
            <p className="text-xl font-black text-[#198754] mt-1">
              {isSchoolMode ? analytics.bed_ctet_count ?? 0 : analytics.phd_count ?? 0}
            </p>
          </div>
          <div className="glass-panel p-4 rounded-2xl border border-slate-200 ">
            <span className="text-[10px] font-bold uppercase text-slate-500">Pending Leaves</span>
            <p className="text-xl font-black text-amber-700 mt-1">{analytics.pending_leaves ?? 0}</p>
          </div>
          <div className="glass-panel p-4 rounded-2xl border border-slate-200 ">
            <span className="text-[10px] font-bold uppercase text-slate-500">Pay Configured</span>
            <p className="text-xl font-black text-[#423A8E] mt-1">{analytics.salary_configured_count ?? 0}</p>
          </div>
          <div className="glass-panel p-4 rounded-2xl border border-slate-200 ">
            <span className="text-[10px] font-bold uppercase text-slate-500">Last Net Payout</span>
            <p className="text-lg font-black text-[#008e90] mt-1">
              ₹ {Number(analytics.latest_payroll?.total_net || 0).toLocaleString("en-IN")}
            </p>
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-2 md:grid-cols-3 gap-3 print:hidden">
          <div className="glass-panel p-4 rounded-2xl border border-slate-200 ">
            <span className="text-[10px] font-bold uppercase text-slate-500">Employee ID</span>
            <p className="text-lg font-black text-[#1e2432] mt-1">{analytics?.employee_code || "Unlinked"}</p>
          </div>
          <div className="glass-panel p-4 rounded-2xl border border-slate-200 ">
            <span className="text-[10px] font-bold uppercase text-slate-500">Available Leave Days</span>
            <p className="text-xl font-black text-[#198754] mt-1">{analytics?.total_available_leaves ?? 0}</p>
          </div>
          <div className="glass-panel p-4 rounded-2xl border border-slate-200 ">
            <span className="text-[10px] font-bold uppercase text-slate-500">Latest Net Salary</span>
            <p className="text-xl font-black text-[#423A8E] mt-1">
              {analytics?.latest_net_pay != null ? `₹ ${Number(analytics.latest_net_pay).toLocaleString("en-IN")}` : "—"}
            </p>
          </div>
        </div>
      )}

      {/* Tabs */}
      <div className="flex border-b border-slate-200 space-x-2 overflow-x-auto print:hidden">
        {canManageStaff && (
          <button
            onClick={() => setActiveTab("employees")}
            className={`pb-3 px-4 text-sm font-bold border-b-2 whitespace-nowrap ${
              activeTab === "employees" ? "border-[#423A8E] text-[#423A8E]" : "border-transparent text-slate-500 hover:text-[#1e2432]"
            }`}
          >
            👥 Staff Directory ({employees.length})
          </button>
        )}
        {(canManageStaff || canApproveLeave) && (
          <button
            onClick={() => setActiveTab("leaves")}
            className={`pb-3 px-4 text-sm font-bold border-b-2 whitespace-nowrap ${
              activeTab === "leaves" ? "border-[#423A8E] text-[#423A8E]" : "border-transparent text-slate-500 hover:text-[#1e2432]"
            }`}
          >
            🗓️ Leave Requests &amp; Policies ({leaveApps.length})
          </button>
        )}
        {(canRunPayroll || canManageStaff) && (
          <button
            onClick={() => setActiveTab("payroll")}
            className={`pb-3 px-4 text-sm font-bold border-b-2 whitespace-nowrap ${
              activeTab === "payroll" ? "border-[#423A8E] text-[#423A8E]" : "border-transparent text-slate-500 hover:text-[#1e2432]"
            }`}
          >
            💰 Salary Templates &amp; Payroll Runner
          </button>
        )}
        <button
          onClick={() => setActiveTab("myportal")}
          className={`pb-3 px-4 text-sm font-bold border-b-2 whitespace-nowrap ${
            activeTab === "myportal" ? "border-[#423A8E] text-[#423A8E]" : "border-transparent text-slate-500 hover:text-[#1e2432]"
          }`}
        >
          🙋 My Leave &amp; Payslips ({myPayslips.length})
        </button>
      </div>

      {toast && (
        <div className="p-3 rounded-2xl bg-[#198754]/10 border border-[#198754]/30 text-[#198754] text-xs font-bold flex justify-between items-center print:hidden">
          <span>{toast}</span>
          <button onClick={() => setToast("")} className="text-[#198754] hover:text-[#1e2432]">✕</button>
        </div>
      )}
      {error && (
        <div className="p-4 rounded-2xl bg-[#DC3545]/10 border border-[#DC3545]/30 text-[#DC3545] text-xs font-bold print:hidden">
          {error}
        </div>
      )}

      {/* TAB 1: STAFF DIRECTORY */}
      {activeTab === "employees" && canManageStaff && (
        <div className="space-y-4 print:hidden">
          {(analytics?.unsynced_staff_users_count ?? 0) > 0 && (
            <div className="p-4 rounded-2xl bg-indigo-50 border border-indigo-200 flex flex-wrap items-center justify-between gap-3">
              <div className="text-xs text-indigo-950">
                <p className="font-bold">
                  👥 {analytics.unsynced_staff_users_count} Faculty / Staff user login(s) in{" "}
                  <span className="font-mono">Faculty, Roles &amp; Access</span> are not yet added to HR &amp; Payroll.
                </p>
                <p className="text-indigo-800 mt-0.5">
                  Import them in one click to manage their Leave Balances, Salary Setup, and Monthly Payslips.
                </p>
              </div>
              <button
                onClick={handleSyncUsers}
                disabled={syncingUsers}
                className="px-4 py-2 rounded-xl text-xs font-extrabold bg-[#423A8E] hover:bg-[#352e75] text-white shadow-sm disabled:opacity-50"
              >
                {syncingUsers ? "Syncing..." : `🔄 Import ${analytics.unsynced_staff_users_count} Faculty & Staff Now`}
              </button>
            </div>
          )}

          <div className="glass-panel p-4 rounded-2xl border border-slate-200 flex flex-wrap gap-3 items-center">
            <input
              placeholder="Search employee name, code, designation, or email..."
              value={empSearch}
              onChange={(e) => setEmpSearch(e.target.value)}
              className="flex-1 min-w-[220px] px-4 py-2 rounded-xl bg-slate-50 border border-slate-300 text-xs text-[#1e2432]"
            />
            <select
              value={empCadre}
              onChange={(e) => setEmpCadre(e.target.value)}
              className="px-3 py-2 rounded-xl bg-slate-50 border border-slate-300 text-xs text-[#1e2432] font-bold"
            >
              <option value="">All Cadres</option>
              <option value="TEACHING">Teaching</option>
              <option value="NON_TEACHING">Non-Teaching</option>
              <option value="ADMIN">Administration</option>
              <option value="SUPPORT">Support</option>
            </select>
          </div>

          {employees.length === 0 ? (
            <div className="glass-panel p-10 rounded-3xl border border-slate-200 text-center space-y-2">
              <p className="text-sm font-bold text-slate-700">No staff profiles created yet.</p>
              <p className="text-xs text-slate-500">Click &ldquo;+ Add Staff Member&rdquo; above to build your School/College staff roster.</p>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {employees.map((emp) => (
                <div key={emp.id} className="glass-panel p-5 rounded-3xl border border-slate-200 space-y-3">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="flex flex-wrap items-center gap-1.5 mb-1">
                        <span className="text-[10px] font-mono font-bold px-2 py-0.5 rounded bg-[#423A8E]/10 text-[#423A8E]">
                          {emp.employee_code}
                        </span>
                        <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-slate-100 text-slate-700">
                          {emp.cadre_type}
                        </span>
                        {emp.phd_awarded && (
                          <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-[#198754]/10 text-[#198754]">Ph.D</span>
                        )}
                        {emp.net_set_qualified && (
                          <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-[#00CCCD]/15 text-[#008e90]">NET/SET</span>
                        )}
                        {emp.bed_ctet_qualified && (
                          <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-[#198754]/10 text-[#198754]">B.Ed/CTET</span>
                        )}
                        {emp.is_class_teacher && (
                          <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-amber-500/20 text-amber-700">Class Teacher</span>
                        )}
                      </div>
                      <h4 className="text-base font-extrabold text-[#1e2432]">{emp.full_name}</h4>
                      <p className="text-xs text-slate-500">
                        {emp.designation} {emp.department_name ? `• ${emp.department_name}` : ""}
                      </p>
                      {emp.highest_qualification && (
                        <p className="text-[11px] text-slate-500 mt-0.5">Qual: {emp.highest_qualification} ({emp.experience_years} yrs exp)</p>
                      )}
                    </div>

                    <div className="text-right shrink-0">
                      {emp.salary_structure ? (
                        <div className="px-3 py-1.5 rounded-xl bg-[#198754]/10 border border-[#198754]/30">
                          <span className="text-[10px] text-[#198754] font-bold block">Net Pay / Mo</span>
                          <span className="text-sm font-black text-[#1e2432]">
                            ₹ {Number(emp.salary_structure.net_monthly).toLocaleString("en-IN")}
                          </span>
                        </div>
                      ) : (
                        <span className="text-[10px] font-bold px-2.5 py-1 rounded-xl bg-amber-500/10 text-amber-700 border border-amber-500/30">
                          No Salary Setup
                        </span>
                      )}
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-200 text-xs">
                    <div className="text-slate-500 text-[11px]">
                      {emp.email || "No email"} {emp.user_id ? "• 🔗 Portal Linked" : "• No login link"}
                    </div>
                    <div className="flex items-center gap-2">
                      {(canRunPayroll || canManageStaff) && (
                        <button
                          onClick={() => openSalaryModal(emp)}
                          className="px-3 py-1 rounded-xl bg-[#423A8E]/10 text-[#423A8E] hover:bg-[#423A8E]/20 font-bold"
                        >
                          💰 Salary Setup
                        </button>
                      )}
                      <button
                        onClick={() => openEditEmployeeModal(emp)}
                        className="px-3 py-1 rounded-xl bg-slate-100 text-slate-800 hover:bg-slate-200 font-bold"
                      >
                        ✏️ Edit
                      </button>
                      <button
                        onClick={async () => {
                          if (!confirm(`Delete staff record ${emp.full_name}?`)) return;
                          await api.deleteHrEmployee(emp.id);
                          await loadAll();
                        }}
                        className="px-2.5 py-1 rounded-xl bg-[#DC3545]/10 text-[#DC3545] hover:bg-[#DC3545]/10 font-bold"
                      >
                        🗑
                      </button>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* TAB 2: LEAVE POLICIES & APPROVALS */}
      {activeTab === "leaves" && (canManageStaff || canApproveLeave) && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 print:hidden">
          <div className="lg:col-span-8 glass-panel p-5 rounded-3xl border border-slate-200 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-base font-extrabold text-[#1e2432]">Staff Leave Applications</h3>
              <select
                value={leaveStatusFilter}
                onChange={(e) => setLeaveStatusFilter(e.target.value)}
                className="px-3 py-1.5 rounded-xl bg-slate-50 border border-slate-300 text-xs text-[#1e2432] font-bold"
              >
                <option value="PENDING">Pending Approvals</option>
                <option value="APPROVED">Approved</option>
                <option value="REJECTED">Rejected</option>
                <option value="ALL">All Requests</option>
              </select>
            </div>

            {leaveApps.length === 0 ? (
              <p className="text-xs text-slate-500 py-8 text-center">No leave applications match this filter.</p>
            ) : (
              <div className="space-y-3">
                {leaveApps.map((app) => (
                  <div key={app.id} className="p-4 rounded-2xl bg-slate-50 border border-slate-200 flex flex-col md:flex-row md:items-center justify-between gap-3">
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="text-xs font-mono font-bold text-[#423A8E]">{app.employee_code}</span>
                        <span className="text-sm font-extrabold text-[#1e2432]">{app.employee_name}</span>
                        <span className={`text-[10px] font-bold px-2 py-0.5 rounded ${app.is_paid ? "bg-[#198754]/10 text-[#198754]" : "bg-[#DC3545]/10 text-[#DC3545]"}`}>
                          {app.leave_code} ({app.total_days}d){!app.is_paid ? " • UNPAID" : ""}
                        </span>
                      </div>
                      <p className="text-xs text-slate-500 mt-1">
                        {app.start_date} ➔ {app.end_date} • Reason: <span className="text-slate-800">{app.reason}</span>
                      </p>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      {app.status === "PENDING" && canApproveLeave ? (
                        <>
                          <button
                            onClick={async () => {
                              try {
                                await api.reviewHrLeave(app.id, { decision: "APPROVED", remarks: "Approved" });
                                setToast(`✓ Approved ${app.employee_name}'s ${app.leave_code} request`);
                                await loadAll();
                              } catch (err: any) {
                                alert(err?.message || "Approval failed");
                              }
                            }}
                            className="px-3 py-1.5 rounded-xl bg-[#198754] hover:bg-[#157347] text-white text-xs font-bold"
                          >
                            ✓ Approve
                          </button>
                          <button
                            onClick={async () => {
                              const rem = prompt("Rejection remarks (optional):", "Workload conflict") ?? undefined;
                              await api.reviewHrLeave(app.id, { decision: "REJECTED", remarks: rem });
                              setToast("Leave request rejected");
                              await loadAll();
                            }}
                            className="px-3 py-1.5 rounded-xl bg-[#DC3545]/10 hover:bg-rose-600/40 text-[#DC3545] text-xs font-bold"
                          >
                            ✕ Reject
                          </button>
                        </>
                      ) : (
                        <span className={`px-3 py-1 rounded-xl text-[11px] font-black ${
                          app.status === "APPROVED" ? "bg-[#198754]/10 text-[#198754]" :
                          app.status === "REJECTED" ? "bg-[#DC3545]/10 text-[#DC3545]" : "bg-amber-500/20 text-amber-700"
                        }`}>
                          {app.status}
                        </span>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="lg:col-span-4 glass-panel p-5 rounded-3xl border border-slate-200 space-y-4 h-fit">
            <h3 className="text-base font-extrabold text-[#1e2432]">Configured Leave Types</h3>
            <div className="space-y-2">
              {leaveTypes.map((lt) => (
                <div key={lt.id} className="p-3 rounded-xl bg-slate-50 border border-slate-200 flex items-center justify-between text-xs">
                  <div>
                    <span className="font-mono font-bold text-[#423A8E]">{lt.code}</span>{" "}
                    <span className="font-bold text-[#1e2432]">{lt.name}</span>
                    <p className="text-[11px] text-slate-500">
                      Quota: {lt.annual_quota}d/yr • {lt.is_paid ? "Paid" : "Unpaid (LOP)"} • {lt.applicable_to}
                    </p>
                  </div>
                  {canManageStaff && (
                    <button
                      onClick={async () => { await api.deleteHrLeaveType(lt.id); await loadAll(); }}
                      className="text-[#DC3545] hover:text-[#DC3545] font-bold"
                    >
                      ✕
                    </button>
                  )}
                </div>
              ))}
            </div>

            {canManageStaff && (
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  try {
                    await api.createHrLeaveType({
                      code: newLtCode,
                      name: newLtName,
                      annual_quota: Number(newLtQuota),
                      is_paid: newLtPaid,
                    });
                    setNewLtCode("");
                    setNewLtName("");
                    await loadAll();
                  } catch (err: any) {
                    alert(err?.message || "Failed to add leave type");
                  }
                }}
                className="pt-3 border-t border-slate-200 space-y-2 text-xs"
              >
                <p className="font-bold text-slate-700">+ Add Custom Leave Type</p>
                <div className="grid grid-cols-3 gap-2">
                  <input required placeholder="Code (e.g. SL)" value={newLtCode} onChange={(e) => setNewLtCode(e.target.value)} className="px-2.5 py-2 rounded-xl bg-slate-50 border border-slate-300 text-[#1e2432]" />
                  <input required placeholder="Leave Name" value={newLtName} onChange={(e) => setNewLtName(e.target.value)} className="col-span-2 px-2.5 py-2 rounded-xl bg-slate-50 border border-slate-300 text-[#1e2432]" />
                </div>
                <div className="flex items-center gap-3">
                  <input type="number" step="0.5" min={0} value={newLtQuota} onChange={(e) => setNewLtQuota(Number(e.target.value))} className="w-24 px-2.5 py-2 rounded-xl bg-slate-50 border border-slate-300 text-[#1e2432]" />
                  <label className="flex items-center gap-1.5 text-slate-700">
                    <input type="checkbox" checked={newLtPaid} onChange={(e) => setNewLtPaid(e.target.checked)} /> Paid Leave
                  </label>
                  <button type="submit" className="ml-auto px-3 py-2 rounded-xl bg-[#423A8E] text-white font-bold">Add</button>
                </div>
              </form>
            )}
          </div>
        </div>
      )}

      {/* TAB 3: SALARY TEMPLATES & PAYROLL RUNNER */}
      {activeTab === "payroll" && (canRunPayroll || canManageStaff) && (
        <div className="space-y-6 print:hidden">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            {/* Run Monthly Payroll & Past Batches */}
            <div className="lg:col-span-5 glass-panel p-5 rounded-3xl border border-slate-200 space-y-4">
              <h3 className="text-base font-extrabold text-[#1e2432]">🚀 Run Monthly Payroll Batch</h3>
              <p className="text-xs text-slate-500">
                Computes itemized earnings, deductions &amp; automatic Loss-of-Pay (LOP) from approved unpaid leaves.
              </p>

              {/* Payroll Readiness Check */}
              <div className="p-3.5 rounded-2xl bg-slate-50 border border-slate-200 space-y-2 text-xs">
                <div className="flex items-center justify-between">
                  <span className="text-slate-600 font-semibold">Staff in HR Roster:</span>
                  <span className="font-extrabold text-[#1e2432]">{employees.length}</span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-slate-600 font-semibold">Staff with Salary Setup:</span>
                  <span className={`font-extrabold ${employees.filter((e) => e.salary_structure).length > 0 ? "text-[#198754]" : "text-amber-700"}`}>
                    {employees.filter((e) => e.salary_structure).length} / {employees.length}
                  </span>
                </div>

                {(analytics?.unsynced_staff_users_count ?? 0) > 0 && (
                  <div className="pt-2 border-t border-slate-200 flex flex-wrap items-center justify-between gap-2 text-indigo-900">
                    <span className="text-[11px]">
                      <strong>{analytics.unsynced_staff_users_count}</strong> Faculty/Staff login(s) in Roles &amp; Access not yet imported into HR.
                    </span>
                    <button
                      type="button"
                      onClick={handleSyncUsers}
                      disabled={syncingUsers}
                      className="px-3 py-1.5 rounded-lg bg-[#423A8E] hover:bg-[#352e75] text-white font-bold text-[11px] disabled:opacity-50"
                    >
                      {syncingUsers ? "Syncing..." : "🔄 Import Faculty into HR"}
                    </button>
                  </div>
                )}

                {employees.length > 0 && employees.filter((e) => e.salary_structure).length === 0 && (
                  <div className="pt-2 border-t border-slate-200 flex flex-wrap items-center justify-between gap-2 text-amber-800">
                    <span className="text-[11px]">
                      Click <strong>💰 Salary Setup</strong> for staff in the Staff Directory before generating payroll.
                    </span>
                    {canManageStaff && (
                      <button
                        type="button"
                        onClick={() => setActiveTab("employees")}
                        className="px-3 py-1.5 rounded-lg bg-amber-600 hover:bg-amber-700 text-white font-bold text-[11px]"
                      >
                        Go to Staff Directory →
                      </button>
                    )}
                  </div>
                )}
              </div>
              <div className="grid grid-cols-2 gap-3 text-xs">
                <select value={runMonth} onChange={(e) => setRunMonth(Number(e.target.value))} className="px-3 py-2.5 rounded-xl bg-slate-50 border border-slate-300 text-[#1e2432] font-bold">
                  {MONTH_OPTIONS.map((m) => (
                    <option key={m.v} value={m.v}>{m.l}</option>
                  ))}
                </select>
                <input type="number" min={2020} max={2040} value={runYear} onChange={(e) => setRunYear(Number(e.target.value))} className="px-3 py-2.5 rounded-xl bg-slate-50 border border-slate-300 text-[#1e2432] font-bold" />
              </div>
              {canRunPayroll && (
                <button
                  disabled={runningPayroll}
                  onClick={handleRunPayroll}
                  className="w-full py-2.5 rounded-xl bg-[#423A8E] hover:bg-[#352e75] text-white text-xs font-extrabold shadow-lg shadow-indigo-600/20"
                >
                  {runningPayroll ? "Computing Payslips..." : "⚙️ Generate Monthly Payroll Draft"}
                </button>
              )}

              <div className="pt-4 border-t border-slate-200 space-y-2">
                <p className="text-xs font-bold text-slate-700">Payroll Batches History</p>
                {payrollRuns.length === 0 ? (
                  <p className="text-xs text-slate-500">No payroll runs yet. Configure staff salaries first, then generate.</p>
                ) : (
                  payrollRuns.map((run) => (
                    <div
                      key={run.id}
                      onClick={async () => {
                        setSelectedRun(run);
                        setRunPayslips(await api.listHrRunPayslips(run.id));
                      }}
                      className={`p-3 rounded-2xl border cursor-pointer flex items-center justify-between text-xs ${
                        selectedRun?.id === run.id
                          ? "bg-[#423A8E]/10 border-[#423A8E]"
                          : "bg-slate-50 border-slate-200 hover:border-slate-300"
                      }`}
                    >
                      <div>
                        <p className="font-extrabold text-[#1e2432]">{run.pay_period_label}</p>
                        <p className="text-[11px] text-slate-500">
                          {run.total_employees} Staff • Net: ₹ {Number(run.total_net).toLocaleString("en-IN")}
                        </p>
                      </div>
                      <span className={`px-2 py-0.5 rounded font-black text-[10px] ${
                        run.status === "PAID" ? "bg-[#198754]/10 text-[#198754]" : "bg-amber-500/20 text-amber-700"
                      }`}>
                        {run.status}
                      </span>
                    </div>
                  ))
                )}
              </div>
            </div>

            {/* Selected Run Payslips Register */}
            <div className="lg:col-span-7 glass-panel p-5 rounded-3xl border border-slate-200 space-y-4">
              {selectedRun ? (
                <>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <h3 className="text-base font-extrabold text-[#1e2432]">{selectedRun.pay_period_label} Payslips</h3>
                      <p className="text-xs text-slate-500">
                        Gross: ₹ {Number(selectedRun.total_gross).toLocaleString("en-IN")} • Deductions: ₹ {Number(selectedRun.total_deductions).toLocaleString("en-IN")} • Net: ₹ {Number(selectedRun.total_net).toLocaleString("en-IN")}
                      </p>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      {canRunPayroll && selectedRun.status === "DRAFT" && (
                        <button
                          onClick={async () => {
                            await api.finalizeHrPayrollRun(selectedRun.id, { mark_paid: true, payment_ref_prefix: "NEFT" });
                            setToast(`✓ Finalized & Marked ${selectedRun.pay_period_label} as PAID`);
                            await loadAll();
                          }}
                          className="px-3 py-1.5 rounded-xl bg-[#198754] hover:bg-[#157347] text-white text-xs font-bold"
                        >
                          ✓ Finalize &amp; Mark Paid
                        </button>
                      )}
                      {canRunPayroll && (
                        <button
                          onClick={() => api.downloadPayrollExcel(selectedRun.id, selectedRun.month, selectedRun.year)}
                          className="px-3 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-[#008e90] text-xs font-bold border border-slate-300"
                        >
                          📊 Bank Register (.xlsx)
                        </button>
                      )}
                    </div>
                  </div>

                  <div className="space-y-2 max-h-[420px] overflow-y-auto pr-1">
                    {runPayslips.map((s) => (
                      <div key={s.id} className="p-3.5 rounded-2xl bg-slate-50 border border-slate-200 flex flex-wrap items-center justify-between gap-3 text-xs">
                        <div>
                          <p className="font-extrabold text-[#1e2432]">{s.employee_name} <span className="font-mono text-[#423A8E]">({s.employee_code})</span></p>
                          <p className="text-[11px] text-slate-500">
                            {s.payslip_no} • Paid {s.paid_days}/{s.working_days}d {s.lop_days > 0 ? `(LOP ${s.lop_days}d)` : ""}
                          </p>
                        </div>
                        <div className="flex items-center gap-3">
                          <div className="text-right">
                            <span className="text-[10px] text-slate-500 block">Net Salary</span>
                            <span className="font-black text-[#198754] text-sm">₹ {Number(s.net_pay).toLocaleString("en-IN")}</span>
                          </div>
                          <button
                            onClick={() => openPayslipModal(s.id)}
                            className="px-3 py-1.5 rounded-xl bg-[#423A8E]/10 text-[#423A8E] hover:bg-[#423A8E]/20 font-bold"
                          >
                            🖨️ View / Print
                          </button>
                          <button
                            onClick={() => api.downloadHrPayslipPdf(s.id, s.payslip_no)}
                            className="px-2.5 py-1.5 rounded-xl bg-slate-100 text-slate-800 hover:bg-slate-200 font-bold"
                          >
                            ⬇ PDF
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                </>
              ) : (
                <div className="py-16 text-center text-xs text-slate-500">
                  Select or generate a monthly payroll run to inspect employee payslips.
                </div>
              )}
            </div>
          </div>

          {/* Salary Components Catalog */}
          <div className="glass-panel p-5 rounded-3xl border border-slate-200 space-y-4">
            <h3 className="text-sm font-extrabold text-[#1e2432]">Tenant Salary Components (Earnings &amp; Deductions)</h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-2.5">
              {salaryComponents.map((c) => (
                <div key={c.id} className="p-3 rounded-xl bg-slate-50 border border-slate-200 flex items-center justify-between text-xs">
                  <div>
                    <span className={`text-[10px] font-bold px-1.5 py-0.5 rounded mr-1.5 ${c.component_type === "DEDUCTION" ? "bg-[#DC3545]/10 text-[#DC3545]" : "bg-[#198754]/10 text-[#198754]"}`}>
                      {c.component_type}
                    </span>
                    <span className="font-bold text-[#1e2432]">{c.name}</span>
                    <p className="text-[11px] text-slate-500 mt-0.5">
                      {c.code} • {c.calc_mode === "PCT_OF_BASIC" ? `${c.default_value}% of Basic` : `₹ ${c.default_value} Fixed`}
                    </p>
                  </div>
                  <button onClick={async () => { await api.deleteHrSalaryComponent(c.id); await loadAll(); }} className="text-[#DC3545] font-bold">✕</button>
                </div>
              ))}
            </div>
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                await api.createHrSalaryComponent({
                  code: newCompCode,
                  name: newCompName,
                  component_type: newCompType,
                  calc_mode: newCompMode,
                  default_value: Number(newCompVal),
                });
                setNewCompCode("");
                setNewCompName("");
                await loadAll();
              }}
              className="flex flex-wrap gap-2 pt-2 border-t border-slate-200 text-xs"
            >
              <input required placeholder="Code (e.g. TA)" value={newCompCode} onChange={(e) => setNewCompCode(e.target.value)} className="w-28 px-3 py-2 rounded-xl bg-slate-50 border border-slate-300 text-[#1e2432]" />
              <input required placeholder="Component Name" value={newCompName} onChange={(e) => setNewCompName(e.target.value)} className="flex-1 min-w-[160px] px-3 py-2 rounded-xl bg-slate-50 border border-slate-300 text-[#1e2432]" />
              <select value={newCompType} onChange={(e) => setNewCompType(e.target.value)} className="px-3 py-2 rounded-xl bg-slate-50 border border-slate-300 text-[#1e2432]">
                <option value="EARNING">EARNING</option>
                <option value="DEDUCTION">DEDUCTION</option>
              </select>
              <select value={newCompMode} onChange={(e) => setNewCompMode(e.target.value)} className="px-3 py-2 rounded-xl bg-slate-50 border border-slate-300 text-[#1e2432]">
                <option value="FIXED">Fixed ₹</option>
                <option value="PCT_OF_BASIC">% of Basic</option>
              </select>
              <input type="number" min={0} step="0.5" value={newCompVal} onChange={(e) => setNewCompVal(Number(e.target.value))} className="w-24 px-3 py-2 rounded-xl bg-slate-50 border border-slate-300 text-[#1e2432]" />
              <button type="submit" className="px-4 py-2 rounded-xl bg-[#423A8E] text-white font-bold">+ Add Component</button>
            </form>
          </div>
        </div>
      )}

      {/* TAB 4: MY LEAVE & PAYSLIPS (SELF-SERVICE) */}
      {activeTab === "myportal" && (
        <div className="space-y-6 print:hidden">
          {!myProfile?.linked ? (
            <div className="glass-panel p-8 rounded-3xl border border-slate-200 text-center space-y-2">
              <p className="text-base font-bold text-[#1e2432]">Staff Profile Not Yet Linked</p>
              <p className="text-xs text-slate-500">
                Ask your HR Manager or Principal/IQAC admin to create or link an Employee Profile to your login email ({me?.email}) in the Staff Directory.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
              {/* Left: Leave Balance + Apply Form */}
              <div className="lg:col-span-5 space-y-4">
                <div className="glass-panel p-5 rounded-3xl border border-slate-200 space-y-3">
                  <h3 className="text-sm font-extrabold text-[#1e2432]">My Leave Balance Ledger</h3>
                  <div className="grid grid-cols-2 gap-2.5">
                    {(myLeaves?.balances || []).map((b: any) => (
                      <div key={b.leave_type_id} className="p-3 rounded-2xl bg-slate-50 border border-slate-200">
                        <span className="text-[10px] font-mono font-bold text-[#423A8E]">{b.code}</span>
                        <p className="text-xs font-bold text-slate-800 truncate">{b.name}</p>
                        <p className="text-lg font-black text-[#198754] mt-1">
                          {b.is_paid ? `${b.remaining_days} / ${b.allocated_days} d` : `Used: ${b.used_days} d`}
                        </p>
                      </div>
                    ))}
                  </div>
                </div>

                <form onSubmit={handleApplyLeave} className="glass-panel p-5 rounded-3xl border border-slate-200 space-y-3 text-xs">
                  <h3 className="text-sm font-extrabold text-[#1e2432]">Apply for Leave</h3>
                  <select value={applyTypeId} onChange={(e) => setApplyTypeId(Number(e.target.value))} className="w-full px-3 py-2.5 rounded-xl bg-slate-50 border border-slate-300 text-[#1e2432] font-bold">
                    {leaveTypes.map((lt) => (
                      <option key={lt.id} value={lt.id}>{lt.code} — {lt.name} ({lt.is_paid ? "Paid" : "Unpaid"})</option>
                    ))}
                  </select>
                  <div className="grid grid-cols-3 gap-2">
                    <div>
                      <label className="text-[10px] text-slate-500">Start Date</label>
                      <input required type="date" value={applyStart} onChange={(e) => setApplyStart(e.target.value)} className="w-full mt-1 px-2.5 py-2 rounded-xl bg-slate-50 border border-slate-300 text-[#1e2432]" />
                    </div>
                    <div>
                      <label className="text-[10px] text-slate-500">End Date</label>
                      <input required type="date" value={applyEnd} onChange={(e) => setApplyEnd(e.target.value)} className="w-full mt-1 px-2.5 py-2 rounded-xl bg-slate-50 border border-slate-300 text-[#1e2432]" />
                    </div>
                    <div>
                      <label className="text-[10px] text-slate-500">Days (optional)</label>
                      <input type="number" step="0.5" min="0.5" placeholder="Auto" value={applyDays} onChange={(e) => setApplyDays(e.target.value)} className="w-full mt-1 px-2.5 py-2 rounded-xl bg-slate-50 border border-slate-300 text-[#1e2432]" />
                    </div>
                  </div>
                  <textarea required rows={2} placeholder="Reason for leave..." value={applyReason} onChange={(e) => setApplyReason(e.target.value)} className="w-full px-3 py-2 rounded-xl bg-slate-50 border border-slate-300 text-[#1e2432]" />
                  <button type="submit" disabled={submittingLeave} className="w-full py-2.5 rounded-xl bg-[#423A8E] hover:bg-[#352e75] text-white font-extrabold">
                    {submittingLeave ? "Submitting..." : "Submit Leave Request"}
                  </button>
                </form>
              </div>

              {/* Right: My Applications + My Payslips */}
              <div className="lg:col-span-7 space-y-6">
                <div className="glass-panel p-5 rounded-3xl border border-slate-200 space-y-3">
                  <h3 className="text-sm font-extrabold text-[#1e2432]">My Monthly Payslips</h3>
                  {myPayslips.length === 0 ? (
                    <p className="text-xs text-slate-500 py-4">No monthly payslips generated for you yet.</p>
                  ) : (
                    <div className="space-y-2">
                      {myPayslips.map((s) => (
                        <div key={s.id} className="p-3.5 rounded-2xl bg-slate-50 border border-slate-200 flex flex-wrap items-center justify-between gap-2 text-xs">
                          <div>
                            <p className="font-extrabold text-[#1e2432]">{MONTH_OPTIONS.find((m) => m.v === s.month)?.l} {s.year} <span className="font-mono text-[#423A8E]">({s.payslip_no})</span></p>
                            <p className="text-[11px] text-slate-500">Net Payable: <strong className="text-[#198754]">₹ {Number(s.net_pay).toLocaleString("en-IN")}</strong> • {s.payment_status}</p>
                          </div>
                          <div className="flex items-center gap-2">
                            <button onClick={() => openPayslipModal(s.id)} className="px-3 py-1.5 rounded-xl bg-[#423A8E]/10 text-[#423A8E] font-bold">🖨️ View / Print</button>
                            <button onClick={() => api.downloadHrPayslipPdf(s.id, s.payslip_no)} className="px-3 py-1.5 rounded-xl bg-slate-100 text-[#1e2432] font-bold">⬇ PDF</button>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                <div className="glass-panel p-5 rounded-3xl border border-slate-200 space-y-3">
                  <h3 className="text-sm font-extrabold text-[#1e2432]">My Leave Applications History</h3>
                  {(myLeaves?.applications || []).length === 0 ? (
                    <p className="text-xs text-slate-500 py-4">No leave requests submitted yet.</p>
                  ) : (
                    <div className="space-y-2">
                      {(myLeaves?.applications || []).map((a: any) => (
                        <div key={a.id} className="p-3 rounded-2xl bg-slate-50 border border-slate-200 flex items-center justify-between text-xs">
                          <div>
                            <p className="font-bold text-[#1e2432]">{a.leave_code} ({a.total_days}d) • {a.start_date} to {a.end_date}</p>
                            <p className="text-[11px] text-slate-500">{a.reason} {a.reviewer_remarks ? `• Note: ${a.reviewer_remarks}` : ""}</p>
                          </div>
                          <div className="flex items-center gap-2">
                            <span className={`px-2.5 py-0.5 rounded font-black text-[10px] ${
                              a.status === "APPROVED" ? "bg-[#198754]/10 text-[#198754]" :
                              a.status === "REJECTED" ? "bg-[#DC3545]/10 text-[#DC3545]" : "bg-amber-500/20 text-amber-700"
                            }`}>
                              {a.status}
                            </span>
                            {a.status === "PENDING" && (
                              <button onClick={async () => { await api.cancelHrLeave(a.id); await loadAll(); }} className="text-[#DC3545] font-bold">Cancel</button>
                            )}
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      {/* MODAL: ADD / EDIT STAFF MEMBER */}
      {isEmpModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-50 flex items-center justify-center p-4 overflow-y-auto print:hidden">
          <form onSubmit={handleSaveEmployee} className="bg-white border border-slate-200 rounded-3xl max-w-2xl w-full p-6 space-y-4 my-8">
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-extrabold text-[#1e2432]">{editingEmpId ? "Edit Staff Profile" : "Add Staff Member"}</h3>
              <button type="button" onClick={() => setIsEmpModalOpen(false)} className="text-slate-500 hover:text-[#1e2432] text-lg">✕</button>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-xs">
              <div>
                <label className="text-slate-500">Employee Code *</label>
                <input required value={eCode} onChange={(e) => setECode(e.target.value)} className="w-full mt-1 px-3 py-2 rounded-xl bg-slate-50 border border-slate-300 text-[#1e2432] font-mono" />
              </div>
              <div className="md:col-span-2">
                <label className="text-slate-500">Full Name *</label>
                <input required value={eName} onChange={(e) => setEName(e.target.value)} className="w-full mt-1 px-3 py-2 rounded-xl bg-slate-50 border border-slate-300 text-[#1e2432]" />
              </div>
              <div>
                <label className="text-slate-500">Designation *</label>
                <input required value={eDesignation} onChange={(e) => setEDesignation(e.target.value)} className="w-full mt-1 px-3 py-2 rounded-xl bg-slate-50 border border-slate-300 text-[#1e2432]" />
              </div>
              <div>
                <label className="text-slate-500">Cadre</label>
                <select value={eCadre} onChange={(e) => setECadre(e.target.value)} className="w-full mt-1 px-3 py-2 rounded-xl bg-slate-50 border border-slate-300 text-[#1e2432]">
                  <option value="TEACHING">Teaching</option>
                  <option value="NON_TEACHING">Non-Teaching</option>
                  <option value="ADMIN">Administration</option>
                  <option value="SUPPORT">Support</option>
                </select>
              </div>
              <div>
                <label className="text-slate-500">Department / Wing</label>
                <select value={eDeptId} onChange={(e) => setEDeptId(e.target.value ? Number(e.target.value) : "")} className="w-full mt-1 px-3 py-2 rounded-xl bg-slate-50 border border-slate-300 text-[#1e2432]">
                  <option value="">General / Unassigned</option>
                  {departments.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
                </select>
              </div>
              <div>
                <label className="text-slate-500">Email</label>
                <input type="email" value={eEmail} onChange={(e) => setEEmail(e.target.value)} className="w-full mt-1 px-3 py-2 rounded-xl bg-slate-50 border border-slate-300 text-[#1e2432]" />
              </div>
              <div>
                <label className="text-slate-500">Link Login Account</label>
                <select value={eUserId} onChange={(e) => setEUserId(e.target.value ? Number(e.target.value) : "")} className="w-full mt-1 px-3 py-2 rounded-xl bg-slate-50 border border-slate-300 text-[#1e2432]">
                  <option value="">Auto-match by Email / None</option>
                  {usersList.map((u) => <option key={u.id} value={u.id}>{u.email} ({u.role})</option>)}
                </select>
              </div>
              <div>
                <label className="text-slate-500">Joining Date</label>
                <input type="date" value={eDoj} onChange={(e) => setEDoj(e.target.value)} className="w-full mt-1 px-3 py-2 rounded-xl bg-slate-50 border border-slate-300 text-[#1e2432]" />
              </div>
              <div className="md:col-span-2">
                <label className="text-slate-500">Highest Qualification</label>
                <input value={eQual} onChange={(e) => setEQual(e.target.value)} placeholder={isSchoolMode ? "M.Sc, B.Ed, CTET" : "Ph.D, M.Tech"} className="w-full mt-1 px-3 py-2 rounded-xl bg-slate-50 border border-slate-300 text-[#1e2432]" />
              </div>
              <div>
                <label className="text-slate-500">Experience (Yrs)</label>
                <input type="number" min={0} step="0.5" value={eExp} onChange={(e) => setEExp(Number(e.target.value))} className="w-full mt-1 px-3 py-2 rounded-xl bg-slate-50 border border-slate-300 text-[#1e2432]" />
              </div>
              <div className="md:col-span-3 flex flex-wrap gap-4 py-1 text-slate-700">
                {isSchoolMode ? (
                  <>
                    <label className="flex items-center gap-1.5"><input type="checkbox" checked={eBed} onChange={(e) => setEBed(e.target.checked)} /> B.Ed / CTET Qualified</label>
                    <label className="flex items-center gap-1.5"><input type="checkbox" checked={eClassTch} onChange={(e) => setEClassTch(e.target.checked)} /> Assigned Class Teacher</label>
                  </>
                ) : (
                  <>
                    <label className="flex items-center gap-1.5"><input type="checkbox" checked={ePhd} onChange={(e) => setEPhd(e.target.checked)} /> Ph.D Awarded</label>
                    <label className="flex items-center gap-1.5"><input type="checkbox" checked={eNet} onChange={(e) => setENet(e.target.checked)} /> NET / SET Qualified</label>
                  </>
                )}
              </div>
              <div>
                <label className="text-slate-500">PAN Number</label>
                <input value={ePan} onChange={(e) => setEPan(e.target.value)} className="w-full mt-1 px-3 py-2 rounded-xl bg-slate-50 border border-slate-300 text-[#1e2432] font-mono" />
              </div>
              <div>
                <label className="text-slate-500">UAN / PF No</label>
                <input value={eUan} onChange={(e) => setEUan(e.target.value)} className="w-full mt-1 px-3 py-2 rounded-xl bg-slate-50 border border-slate-300 text-[#1e2432] font-mono" />
              </div>
              <div>
                <label className="text-slate-500">Pay Scale Code</label>
                <input value={ePayScale} onChange={(e) => setEPayScale(e.target.value)} className="w-full mt-1 px-3 py-2 rounded-xl bg-slate-50 border border-slate-300 text-[#1e2432]" />
              </div>
              <div>
                <label className="text-slate-500">Bank Name</label>
                <input value={eBankName} onChange={(e) => setEBankName(e.target.value)} className="w-full mt-1 px-3 py-2 rounded-xl bg-slate-50 border border-slate-300 text-[#1e2432]" />
              </div>
              <div>
                <label className="text-slate-500">Bank Account No</label>
                <input value={eBankAcc} onChange={(e) => setEBankAcc(e.target.value)} className="w-full mt-1 px-3 py-2 rounded-xl bg-slate-50 border border-slate-300 text-[#1e2432] font-mono" />
              </div>
              <div>
                <label className="text-slate-500">IFSC Code</label>
                <input value={eIfsc} onChange={(e) => setEIfsc(e.target.value)} className="w-full mt-1 px-3 py-2 rounded-xl bg-slate-50 border border-slate-300 text-[#1e2432] font-mono" />
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-3 border-t border-slate-200">
              <button type="button" onClick={() => setIsEmpModalOpen(false)} className="px-4 py-2 rounded-xl text-xs font-bold text-slate-700 bg-slate-100">Cancel</button>
              <button type="submit" disabled={savingEmp} className="px-5 py-2 rounded-xl text-xs font-bold bg-[#423A8E] text-white">
                {savingEmp ? "Saving..." : "Save Staff Profile"}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* MODAL: EMPLOYEE SALARY STRUCTURE BUILDER */}
      {salaryEmp && (
        <div className="fixed inset-0 z-50 bg-slate-50 flex items-center justify-center p-4 overflow-y-auto print:hidden">
          <form onSubmit={handleSaveSalaryStructure} className="bg-white border border-slate-200 rounded-3xl max-w-xl w-full p-6 space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-lg font-extrabold text-[#1e2432]">Configure Salary Structure</h3>
                <p className="text-xs text-slate-500">{salaryEmp.full_name} ({salaryEmp.employee_code})</p>
              </div>
              <button type="button" onClick={() => setSalaryEmp(null)} className="text-slate-500 hover:text-[#1e2432] text-lg">✕</button>
            </div>

            <div className="grid grid-cols-2 gap-3 text-xs">
              <div>
                <label className="text-slate-500">Monthly Basic Pay (₹) *</label>
                <input required type="number" min={1000} value={sBasic} onChange={(e) => setSBasic(Number(e.target.value))} className="w-full mt-1 px-3 py-2 rounded-xl bg-slate-50 border border-slate-300 text-[#1e2432] font-bold" />
              </div>
              <div>
                <label className="text-slate-500">Pay Grade / Scale</label>
                <input value={sGrade} onChange={(e) => setSGrade(e.target.value)} className="w-full mt-1 px-3 py-2 rounded-xl bg-slate-50 border border-slate-300 text-[#1e2432]" />
              </div>
            </div>

            <div className="space-y-2 max-h-60 overflow-y-auto pr-1 text-xs">
              {sComps.map((c, idx) => (
                <div key={c.code} className="flex items-center gap-2 p-2.5 rounded-xl bg-slate-50 border border-slate-200">
                  <span className={`px-1.5 py-0.5 rounded text-[10px] font-bold ${c.type === "DEDUCTION" ? "bg-[#DC3545]/10 text-[#DC3545]" : "bg-[#198754]/10 text-[#198754]"}`}>
                    {c.type}
                  </span>
                  <span className="flex-1 font-bold text-[#1e2432]">{c.name} ({c.code})</span>
                  <select
                    value={c.calc_mode}
                    onChange={(e) => {
                      const next = [...sComps];
                      next[idx] = { ...next[idx], calc_mode: e.target.value };
                      setSComps(next);
                    }}
                    className="px-2 py-1 rounded bg-white border border-slate-300 text-slate-800"
                  >
                    <option value="PCT_OF_BASIC">% Basic</option>
                    <option value="FIXED">Fixed ₹</option>
                  </select>
                  <input
                    type="number"
                    min={0}
                    step="0.5"
                    value={c.value}
                    onChange={(e) => {
                      const next = [...sComps];
                      next[idx] = { ...next[idx], value: Number(e.target.value) };
                      setSComps(next);
                    }}
                    className="w-24 px-2 py-1 rounded bg-white border border-slate-300 text-[#1e2432] font-bold text-right"
                  />
                </div>
              ))}
            </div>

            <div className="p-3 rounded-2xl bg-slate-50 border border-slate-200 grid grid-cols-3 text-center text-xs">
              <div><span className="text-slate-500 block">Gross</span><strong className="text-[#1e2432]">₹ {salPreview.gross.toLocaleString("en-IN")}</strong></div>
              <div><span className="text-slate-500 block">Deductions</span><strong className="text-[#DC3545]">₹ {salPreview.ded.toLocaleString("en-IN")}</strong></div>
              <div><span className="text-slate-500 block">Net Monthly</span><strong className="text-[#198754] text-sm">₹ {salPreview.net.toLocaleString("en-IN")}</strong></div>
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setSalaryEmp(null)} className="px-4 py-2 rounded-xl text-xs font-bold text-slate-700 bg-slate-100">Cancel</button>
              <button type="submit" disabled={savingSalary} className="px-5 py-2 rounded-xl text-xs font-bold bg-[#423A8E] text-white">
                {savingSalary ? "Saving..." : "Save Compensation"}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* BRANDED PRINTABLE OFFICIAL PAYSLIP MODAL */}
      {activePayslip && (
        <div className="fixed inset-0 z-50 bg-slate-50 flex items-center justify-center p-4 overflow-y-auto print:static print:bg-white print:p-0">
          <div className="bg-white text-slate-900 rounded-2xl max-w-2xl w-full p-8 shadow-2xl space-y-5 print:shadow-none print:rounded-none">
            <div className="text-center border-b-2 border-slate-900 pb-4">
              {activePayslip.college?.logo_url && (
                <img src={activePayslip.college.logo_url} alt="Logo" className="h-12 mx-auto mb-2 object-contain" />
              )}
              <h2 className="text-xl font-black uppercase tracking-wider">{activePayslip.college?.name}</h2>
              <p className="text-xs font-bold text-slate-600 mt-1">
                HUMAN RESOURCES &amp; PAYROLL • SALARY PAYSLIP — {MONTH_OPTIONS.find((m) => m.v === activePayslip.month)?.l?.toUpperCase()} {activePayslip.year}
              </p>
            </div>

            <div className="grid grid-cols-2 gap-2 text-xs bg-slate-50 p-4 rounded-xl border border-slate-200">
              <div><span className="text-slate-500">Payslip No:</span> <strong className="font-mono">{activePayslip.payslip_no}</strong></div>
              <div><span className="text-slate-500">Status:</span> <strong>{activePayslip.payment_status}</strong></div>
              <div><span className="text-slate-500">Emp Code:</span> <strong className="font-mono">{activePayslip.employee_code}</strong></div>
              <div><span className="text-slate-500">Name:</span> <strong>{activePayslip.employee_name}</strong></div>
              <div><span className="text-slate-500">Designation:</span> <span>{activePayslip.designation}</span></div>
              <div><span className="text-slate-500">Department:</span> <span>{activePayslip.department_name || "General"}</span></div>
              <div><span className="text-slate-500">PAN / UAN:</span> <span>{activePayslip.employee_meta?.pan_number || "—"} / {activePayslip.employee_meta?.uan_pf_number || "—"}</span></div>
              <div><span className="text-slate-500">Paid / LOP Days:</span> <strong>{activePayslip.paid_days} / {activePayslip.working_days}</strong> (LOP: {activePayslip.lop_days}d)</div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
              <table className="w-full border border-slate-200 rounded-lg overflow-hidden">
                <thead className="bg-slate-100">
                  <tr><th className="p-2 text-left">Earnings</th><th className="p-2 text-right">Amount</th></tr>
                </thead>
                <tbody>
                  {(activePayslip.earnings || []).map((row: any, i: number) => (
                    <tr key={i} className="border-t border-slate-200">
                      <td className="p-2">{row.name} ({row.code})</td>
                      <td className="p-2 text-right font-mono">₹ {Number(row.amount).toLocaleString("en-IN")}</td>
                    </tr>
                  ))}
                  <tr className="border-t-2 border-slate-300 bg-slate-50 font-bold">
                    <td className="p-2">Gross Earnings</td>
                    <td className="p-2 text-right font-mono">₹ {Number(activePayslip.gross_earnings).toLocaleString("en-IN")}</td>
                  </tr>
                </tbody>
              </table>

              <table className="w-full border border-slate-200 rounded-lg overflow-hidden">
                <thead className="bg-slate-100">
                  <tr><th className="p-2 text-left">Deductions</th><th className="p-2 text-right">Amount</th></tr>
                </thead>
                <tbody>
                  {(activePayslip.deductions || []).length === 0 ? (
                    <tr className="border-t border-slate-200"><td className="p-2 text-slate-500" colSpan={2}>None</td></tr>
                  ) : (
                    (activePayslip.deductions || []).map((row: any, i: number) => (
                      <tr key={i} className="border-t border-slate-200">
                        <td className="p-2">{row.name} ({row.code})</td>
                        <td className="p-2 text-right font-mono">₹ {Number(row.amount).toLocaleString("en-IN")}</td>
                      </tr>
                    ))
                  )}
                  <tr className="border-t-2 border-slate-300 bg-slate-50 font-bold">
                    <td className="p-2">Total Deductions</td>
                    <td className="p-2 text-right font-mono">₹ {Number(activePayslip.total_deductions).toLocaleString("en-IN")}</td>
                  </tr>
                </tbody>
              </table>
            </div>

            <div className="p-4 rounded-xl bg-indigo-50 border border-indigo-200 flex items-center justify-between">
              <div>
                <p className="text-xs font-bold text-indigo-900">NET SALARY PAYABLE</p>
                {activePayslip.payment_ref && (
                  <p className="text-[11px] text-indigo-700 font-mono">Ref: {activePayslip.payment_ref} • {activePayslip.employee_meta?.bank_name || ""}</p>
                )}
              </div>
              <p className="text-2xl font-black text-indigo-950 font-mono">
                ₹ {Number(activePayslip.net_pay).toLocaleString("en-IN")}
              </p>
            </div>

            <div className="flex justify-end gap-2 pt-2 print:hidden">
              <button onClick={() => api.downloadHrPayslipPdf(activePayslip.id, activePayslip.payslip_no)} className="px-4 py-2 rounded-xl bg-slate-100 text-[#1e2432] text-xs font-bold">
                ⬇ Download PDF
              </button>
              <button onClick={() => window.print()} className="px-4 py-2 rounded-xl bg-[#423A8E] text-white text-xs font-bold">
                🖨️ Print Payslip
              </button>
              <button onClick={() => setActivePayslip(null)} className="px-4 py-2 rounded-xl bg-slate-200 text-slate-800 text-xs font-bold">
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
