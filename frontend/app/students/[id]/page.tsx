"use client";

import { use, useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { api } from "@/lib/api";
import { formatStudyYearLabel, formatTermLabel } from "@/lib/academicTerms";

type CustomFieldDef = {
  key: string;
  label: string;
  type: "text" | "number" | "select" | "boolean";
  options?: string[];
  required?: boolean;
};

export default function Student360ProfilePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const studentId = Number(id);

  const [data, setData] = useState<any>(null);
  const [me, setMe] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [toast, setToast] = useState("");
  const [activeTab, setActiveTab] = useState<"profile" | "documents" | "campus">("profile");
  const [attStatusFilter, setAttStatusFilter] = useState<"ALL" | "PRESENT" | "ABSENT" | "ON_DUTY" | "LATE">("ALL");
  const [attTermFilter, setAttTermFilter] = useState<string>("");

  useEffect(() => {
    if (typeof window === "undefined") return;
    const t = new URLSearchParams(window.location.search).get("tab");
    if (t === "campus" || t === "documents" || t === "profile") {
      setActiveTab(t);
    }
  }, []);

  // Profile Form State
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [admissionNo, setAdmissionNo] = useState("");
  const [dob, setDob] = useState("");
  const [gender, setGender] = useState("");
  const [bloodGroup, setBloodGroup] = useState("");
  const [categoryQuota, setCategoryQuota] = useState("");
  const [nationality, setNationality] = useState("Indian");
  const [addressLine, setAddressLine] = useState("");
  const [city, setCity] = useState("");
  const [stateName, setStateName] = useState("");
  const [pincode, setPincode] = useState("");
  const [guardianName, setGuardianName] = useState("");
  const [guardianRelation, setGuardianRelation] = useState("Father");
  const [guardianPhone, setGuardianPhone] = useState("");
  const [guardianEmail, setGuardianEmail] = useState("");
  const [emergencyContact, setEmergencyContact] = useState("");
  const [academicStatus, setAcademicStatus] = useState("ACTIVE");
  const [sectionOrBatch, setSectionOrBatch] = useState("");
  const [extraAttributes, setExtraAttributes] = useState<Record<string, any>>({});
  const [savingProfile, setSavingProfile] = useState(false);

  // Document Upload State
  const [docType, setDocType] = useState("ID_PROOF");
  const [docTitle, setDocTitle] = useState("");
  const [docNumber, setDocNumber] = useState("");
  const [docRemarks, setDocRemarks] = useState("");
  const [externalUrl, setExternalUrl] = useState("");
  const [uploadFile, setUploadFile] = useState<File | null>(null);
  const [uploadingDoc, setUploadingDoc] = useState(false);

  const loadDossier = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [userMe, res] = await Promise.all([
        api.me().catch(() => null),
        api.getStudent360(studentId),
      ]);
      setMe(userMe);
      setData(res);

      const st = res.student || {};
      const pf = res.profile || {};
      setName(st.name || "");
      setEmail(st.email || "");
      setPhone(st.phone || "");
      setAdmissionNo(pf.admission_no || "");
      setDob(pf.date_of_birth || "");
      setGender(pf.gender || "");
      setBloodGroup(pf.blood_group || "");
      setCategoryQuota(pf.category_quota || "");
      setNationality(pf.nationality || "Indian");
      setAddressLine(pf.address_line || "");
      setCity(pf.city || "");
      setStateName(pf.state || "");
      setPincode(pf.pincode || "");
      setGuardianName(pf.guardian_name || "");
      setGuardianRelation(pf.guardian_relation || "Father");
      setGuardianPhone(pf.guardian_phone || "");
      setGuardianEmail(pf.guardian_email || "");
      setEmergencyContact(pf.emergency_contact || "");
      setAcademicStatus(pf.academic_status || "ACTIVE");
      setSectionOrBatch(pf.section_or_batch || "");
      setExtraAttributes(pf.extra_attributes || {});
    } catch (e: any) {
      setError(e?.message || "Failed to load student 360 profile");
    } finally {
      setLoading(false);
    }
  }, [studentId]);

  useEffect(() => {
    if (!Number.isNaN(studentId)) loadDossier();
  }, [loadDossier, studentId]);

  const userPerms: string[] = me?.permissions || ["*"];
  const hasPerm = (k: string) =>
    userPerms.includes("*") || userPerms.includes(k) || userPerms.includes(`${k.split(".")[0]}.*`);

  const canEditProfile = hasPerm("sis.profiles.edit");
  const canUploadDoc = hasPerm("sis.documents.upload") || canEditProfile;
  const canVerifyDoc = hasPerm("sis.documents.verify");

  async function handleSaveProfile(e: React.FormEvent) {
    e.preventDefault();
    setSavingProfile(true);
    try {
      await api.upsertStudentProfile(studentId, {
        name,
        email: email || null,
        phone: phone || null,
        admission_no: admissionNo || null,
        date_of_birth: dob || null,
        gender: gender || null,
        blood_group: bloodGroup || null,
        category_quota: categoryQuota || null,
        nationality: nationality || "Indian",
        address_line: addressLine || null,
        city: city || null,
        state: stateName || null,
        pincode: pincode || null,
        guardian_name: guardianName || null,
        guardian_relation: guardianRelation || null,
        guardian_phone: guardianPhone || null,
        guardian_email: guardianEmail || null,
        emergency_contact: emergencyContact || null,
        academic_status: academicStatus,
        section_or_batch: sectionOrBatch || null,
        extra_attributes: extraAttributes,
      });
      await loadDossier();
      setToast("✓ Student 360 profile & dynamic attributes saved!");
    } catch (e: any) {
      alert(e?.message || "Failed to save profile");
    } finally {
      setSavingProfile(false);
    }
  }

  async function handleUploadDocument(e: React.FormEvent) {
    e.preventDefault();
    if (!uploadFile && !externalUrl.trim()) {
      alert("Please select a PDF/Image file OR provide an External Document URL.");
      return;
    }
    setUploadingDoc(true);
    try {
      if (uploadFile) {
        const fd = new FormData();
        fd.append("doc_type", docType);
        fd.append("title", docTitle || docType);
        if (docNumber) fd.append("document_number", docNumber);
        if (docRemarks) fd.append("remarks", docRemarks);
        fd.append("file", uploadFile);
        await api.uploadStudentDocumentFile(studentId, fd);
      } else {
        await api.createStudentDocumentMeta(studentId, {
          doc_type: docType,
          title: docTitle || docType,
          document_number: docNumber || null,
          external_url: externalUrl.trim(),
          remarks: docRemarks || null,
        });
      }
      setDocTitle("");
      setDocNumber("");
      setDocRemarks("");
      setExternalUrl("");
      setUploadFile(null);
      await loadDossier();
      setToast("✓ Document uploaded into student vault!");
    } catch (e: any) {
      alert(e?.message || "Failed to upload document");
    } finally {
      setUploadingDoc(false);
    }
  }

  async function handleVerify(docId: number, statusVal: "VERIFIED" | "REJECTED") {
    let remarks: string | undefined;
    if (statusVal === "REJECTED") {
      const reason = window.prompt("Enter reason for rejection (e.g. Blurred scan / expired):");
      if (reason === null) return;
      remarks = reason;
    } else {
      remarks = "Verified against original record";
    }
    try {
      await api.verifyStudentDocument(docId, statusVal, remarks);
      await loadDossier();
      setToast(`Document marked ${statusVal}`);
    } catch (e: any) {
      alert(e?.message || "Failed to update verification state");
    }
  }

  async function handleDeleteDoc(docId: number) {
    if (!window.confirm("Remove this document from the vault?")) return;
    try {
      await api.deleteStudentDocument(docId);
      await loadDossier();
      setToast("Document deleted.");
    } catch (e: any) {
      alert(e?.message || "Failed to delete document");
    }
  }

  if (loading) {
    return (
      <div className="min-h-screen bg-[#f4f6fa] p-8 flex items-center justify-center text-slate-700 text-sm">
        Loading 360° Student Dossier...
      </div>
    );
  }

  if (error || !data) {
    return (
      <div className="min-h-screen bg-[#f4f6fa] p-8 text-slate-800 space-y-4">
        <div className="p-6 rounded-2xl bg-[#DC3545]/10 border border-[#DC3545]/30 text-[#DC3545] text-sm font-bold">
          {error || "Student record unavailable."}
        </div>
        <Link href="/students" className="text-xs font-bold text-[#423A8E] hover:underline">
          ← Back to Students &amp; Roster
        </Link>
      </div>
    );
  }

  const st = data.student;
  const customFields: CustomFieldDef[] = data.institution_custom_fields || [];
  const checklist = data.checklist || [];
  const docs = data.documents || [];
  const campus = data.campus_summary || {};
  const att = campus.attendance || {};
  const attCourses: any[] = att.courses || [];
  const attRecords: any[] = att.records || [];
  const attTerms: string[] = Array.from(
    new Set([
      ...attCourses.map((c: any) => String(c.term || "")),
      ...attRecords.map((r: any) => String(r.term || "")),
    ].filter(Boolean))
  );
  const filteredAttCourses = attTermFilter
    ? attCourses.filter((c: any) => c.term === attTermFilter)
    : attCourses;
  const filteredAttRecords = attRecords.filter((r: any) => {
    if (attTermFilter && r.term !== attTermFilter) return false;
    if (attStatusFilter !== "ALL" && r.status !== attStatusFilter) return false;
    return true;
  });
  const fin = campus.finance || {};

  return (
    <div className="min-h-screen bg-[#f4f6fa] text-slate-800 p-6 md:p-8 space-y-6">
      {toast && (
        <div className="fixed top-20 right-5 z-50 p-4 rounded-2xl bg-[#198754]/10 border border-[#198754]/30 text-[#198754] text-xs font-bold shadow-2xl flex items-center gap-3 backdrop-blur-md">
          <span>{toast}</span>
          <button onClick={() => setToast("")} className="font-bold">✕</button>
        </div>
      )}

      {/* Top Breadcrumb + Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-slate-200 pb-6">
        <div className="flex items-start gap-4">
          <div className="h-14 w-14 rounded-2xl bg-gradient-to-tr from-indigo-600 to-purple-600 flex items-center justify-center text-2xl font-bold shadow-lg shadow-indigo-500/30 shrink-0">
            🪪
          </div>
          <div>
            <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 mb-1">
              {hasPerm("sis.profiles.view") && (
                <>
                  <Link href="/students" className="text-[#423A8E] hover:underline font-bold">
                    ← Students Roster
                  </Link>
                  <span>•</span>
                </>
              )}
              <span className="font-mono text-[#423A8E] font-bold">{st.roll_no}</span>
              <span>•</span>
              <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-[#198754]/10 text-[#198754] border border-[#198754]/30">
                {academicStatus}
              </span>
            </div>
            <h1 className="text-2xl md:text-3xl font-extrabold text-[#1e2432]">{st.name}</h1>
            <p className="text-xs text-slate-500 mt-1">
              {st.program_name || "Academic Program"} ({st.regulation_code || "Regulation"}) • {st.department_name || "Department"}
              {sectionOrBatch ? ` • ${sectionOrBatch}` : ""}
            </p>
          </div>
        </div>
      </div>

      {/* 360 KPI Strip */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        <div className="glass-panel p-4 rounded-2xl border border-slate-200 ">
          <span className="text-[10px] font-bold uppercase text-slate-500">Attendance Standing</span>
          <p className={`text-2xl font-black mt-1 ${(att.percentage ?? 100) < (att.threshold_pct ?? 75) ? "text-[#DC3545]" : "text-[#198754]"}`}>
            {att.percentage ?? 100}%
          </p>
          <p className="text-[11px] text-slate-500">
            {att.sessions_attended || 0} / {att.sessions_total || 0} sessions • Present: {att.present_count ?? 0} | Absent: {att.absent_count ?? 0}
          </p>
        </div>

        <div className="glass-panel p-4 rounded-2xl border border-slate-200 ">
          <span className="text-[10px] font-bold uppercase text-slate-500">Fee Ledger Balance</span>
          <p className={`text-2xl font-black mt-1 ${(fin.balance ?? 0) > 0 ? "text-amber-700" : "text-[#198754]"}`}>
            ₹ {(fin.balance ?? 0).toLocaleString()}
          </p>
          <p className="text-[11px] text-slate-500">Status: {fin.status || "NO_DUES"}</p>
        </div>

        <div className="glass-panel p-4 rounded-2xl border border-slate-200 ">
          <span className="text-[10px] font-bold uppercase text-slate-500">Mandatory Docs Verified</span>
          <p className="text-2xl font-black text-[#423A8E] mt-1">
            {data.checklist_completion?.mandatory_verified ?? 0} / {data.checklist_completion?.mandatory_total ?? 0}
          </p>
          <p className="text-[11px] text-slate-500">{data.checklist_completion?.pct ?? 100}% verified</p>
        </div>

        <div className="glass-panel p-4 rounded-2xl border border-slate-200 ">
          <span className="text-[10px] font-bold uppercase text-slate-500">Courses &amp; Offers</span>
          <p className="text-2xl font-black text-[#423A8E] mt-1">{campus.enrollments_count ?? 0}</p>
          <p className="text-[11px] text-slate-500">{campus.placement_offers_count ?? 0} placement offer(s)</p>
        </div>
      </div>

      {/* Tabs */}
      <div className="flex border-b border-slate-200 space-x-2">
        <button
          onClick={() => setActiveTab("profile")}
          className={`pb-3 px-4 text-sm font-bold border-b-2 transition-colors ${
            activeTab === "profile" ? "border-[#423A8E] text-[#423A8E]" : "border-transparent text-slate-500 hover:text-[#1e2432]"
          }`}
        >
          👤 Personal, Guardian &amp; Dynamic Info
        </button>
        <button
          onClick={() => setActiveTab("documents")}
          className={`pb-3 px-4 text-sm font-bold border-b-2 transition-colors ${
            activeTab === "documents" ? "border-[#423A8E] text-[#423A8E]" : "border-transparent text-slate-500 hover:text-[#1e2432]"
          }`}
        >
          🗂️ Document Vault &amp; Checklist ({docs.length})
        </button>
        <button
          onClick={() => setActiveTab("campus")}
          className={`pb-3 px-4 text-sm font-bold border-b-2 transition-colors ${
            activeTab === "campus" ? "border-[#423A8E] text-[#423A8E]" : "border-transparent text-slate-500 hover:text-[#1e2432]"
          }`}
        >
          📊 Campus 360° Summary
        </button>
      </div>

      {/* TAB 1: PROFILE FORM */}
      {activeTab === "profile" && (
        <form onSubmit={handleSaveProfile} className="glass-panel p-6 rounded-3xl border border-slate-200 space-y-6">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div className="col-span-full border-b border-slate-200 pb-2 text-xs font-extrabold uppercase tracking-wider text-[#423A8E]">
              Basic Academic &amp; Identity Details
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Full Name</label>
              <input disabled={!canEditProfile} value={name} onChange={(e) => setName(e.target.value)} className="w-full px-3 py-2 rounded-xl bg-slate-50 border border-slate-300 text-xs text-[#1e2432] disabled:opacity-60" />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Admission No</label>
              <input disabled={!canEditProfile} placeholder="e.g. ADM-2026-001" value={admissionNo} onChange={(e) => setAdmissionNo(e.target.value)} className="w-full px-3 py-2 rounded-xl bg-slate-50 border border-slate-300 text-xs text-[#1e2432] disabled:opacity-60" />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Section / Batch Cohort</label>
              <input disabled={!canEditProfile} placeholder="e.g. Section A / 2026-2030" value={sectionOrBatch} onChange={(e) => setSectionOrBatch(e.target.value)} className="w-full px-3 py-2 rounded-xl bg-slate-50 border border-slate-300 text-xs text-[#1e2432] disabled:opacity-60" />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Email</label>
              <input disabled={!canEditProfile} type="email" value={email} onChange={(e) => setEmail(e.target.value)} className="w-full px-3 py-2 rounded-xl bg-slate-50 border border-slate-300 text-xs text-[#1e2432] disabled:opacity-60" />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Student Mobile</label>
              <input disabled={!canEditProfile} value={phone} onChange={(e) => setPhone(e.target.value)} className="w-full px-3 py-2 rounded-xl bg-slate-50 border border-slate-300 text-xs text-[#1e2432] disabled:opacity-60" />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Academic Status</label>
              <select disabled={!canEditProfile} value={academicStatus} onChange={(e) => setAcademicStatus(e.target.value)} className="w-full px-3 py-2 rounded-xl bg-slate-50 border border-slate-300 text-xs text-[#1e2432] disabled:opacity-60">
                <option value="ACTIVE">ACTIVE</option>
                <option value="PROMOTED">PROMOTED</option>
                <option value="GRADUATED">GRADUATED</option>
                <option value="ALUMNI">ALUMNI</option>
                <option value="TRANSFERRED">TRANSFERRED</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Date of Birth</label>
              <input disabled={!canEditProfile} type="date" value={dob} onChange={(e) => setDob(e.target.value)} className="w-full px-3 py-2 rounded-xl bg-slate-50 border border-slate-300 text-xs text-[#1e2432] disabled:opacity-60" />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Gender</label>
              <select disabled={!canEditProfile} value={gender} onChange={(e) => setGender(e.target.value)} className="w-full px-3 py-2 rounded-xl bg-slate-50 border border-slate-300 text-xs text-[#1e2432] disabled:opacity-60">
                <option value="">-- Select --</option>
                <option value="FEMALE">Female</option>
                <option value="MALE">Male</option>
                <option value="OTHER">Other</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Blood Group</label>
              <input disabled={!canEditProfile} placeholder="e.g. O+" value={bloodGroup} onChange={(e) => setBloodGroup(e.target.value)} className="w-full px-3 py-2 rounded-xl bg-slate-50 border border-slate-300 text-xs text-[#1e2432] disabled:opacity-60" />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Admission Quota / Category</label>
              <input disabled={!canEditProfile} placeholder="Merit / Management / RTE" value={categoryQuota} onChange={(e) => setCategoryQuota(e.target.value)} className="w-full px-3 py-2 rounded-xl bg-slate-50 border border-slate-300 text-xs text-[#1e2432] disabled:opacity-60" />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Nationality</label>
              <input disabled={!canEditProfile} value={nationality} onChange={(e) => setNationality(e.target.value)} className="w-full px-3 py-2 rounded-xl bg-slate-50 border border-slate-300 text-xs text-[#1e2432] disabled:opacity-60" />
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div className="col-span-full border-b border-slate-200 pb-2 text-xs font-extrabold uppercase tracking-wider text-[#423A8E]">
              Guardian, Emergency Contact &amp; Address
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Parent / Guardian Name</label>
              <input disabled={!canEditProfile} value={guardianName} onChange={(e) => setGuardianName(e.target.value)} className="w-full px-3 py-2 rounded-xl bg-slate-50 border border-slate-300 text-xs text-[#1e2432] disabled:opacity-60" />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Relation</label>
              <input disabled={!canEditProfile} value={guardianRelation} onChange={(e) => setGuardianRelation(e.target.value)} className="w-full px-3 py-2 rounded-xl bg-slate-50 border border-slate-300 text-xs text-[#1e2432] disabled:opacity-60" />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Guardian Phone</label>
              <input disabled={!canEditProfile} value={guardianPhone} onChange={(e) => setGuardianPhone(e.target.value)} className="w-full px-3 py-2 rounded-xl bg-slate-50 border border-slate-300 text-xs text-[#1e2432] disabled:opacity-60" />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Guardian Email</label>
              <input disabled={!canEditProfile} type="email" value={guardianEmail} onChange={(e) => setGuardianEmail(e.target.value)} className="w-full px-3 py-2 rounded-xl bg-slate-50 border border-slate-300 text-xs text-[#1e2432] disabled:opacity-60" />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Emergency Contact</label>
              <input disabled={!canEditProfile} value={emergencyContact} onChange={(e) => setEmergencyContact(e.target.value)} className="w-full px-3 py-2 rounded-xl bg-slate-50 border border-slate-300 text-xs text-[#1e2432] disabled:opacity-60" />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">City &amp; State</label>
              <div className="flex gap-2">
                <input disabled={!canEditProfile} placeholder="City" value={city} onChange={(e) => setCity(e.target.value)} className="w-1/2 px-3 py-2 rounded-xl bg-slate-50 border border-slate-300 text-xs text-[#1e2432] disabled:opacity-60" />
                <input disabled={!canEditProfile} placeholder="State" value={stateName} onChange={(e) => setStateName(e.target.value)} className="w-1/2 px-3 py-2 rounded-xl bg-slate-50 border border-slate-300 text-xs text-[#1e2432] disabled:opacity-60" />
              </div>
            </div>
            <div className="md:col-span-2">
              <label className="block text-xs font-semibold text-slate-700 mb-1">Street Address</label>
              <input disabled={!canEditProfile} value={addressLine} onChange={(e) => setAddressLine(e.target.value)} className="w-full px-3 py-2 rounded-xl bg-slate-50 border border-slate-300 text-xs text-[#1e2432] disabled:opacity-60" />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Postal / Pin Code</label>
              <input disabled={!canEditProfile} value={pincode} onChange={(e) => setPincode(e.target.value)} className="w-full px-3 py-2 rounded-xl bg-slate-50 border border-slate-300 text-xs text-[#1e2432] disabled:opacity-60" />
            </div>
          </div>

          {customFields.length > 0 && (
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div className="col-span-full border-b border-slate-200 pb-2 text-xs font-extrabold uppercase tracking-wider text-[#198754]">
                Institution-Specific Dynamic Fields
              </div>
              {customFields.map((field) => (
                <div key={field.key}>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">{field.label}</label>
                  {field.type === "boolean" ? (
                    <label className="flex items-center gap-2 text-xs text-slate-800 p-2 rounded-xl bg-slate-50 border border-slate-300">
                      <input
                        disabled={!canEditProfile}
                        type="checkbox"
                        checked={Boolean(extraAttributes[field.key])}
                        onChange={(e) =>
                          setExtraAttributes((prev) => ({ ...prev, [field.key]: e.target.checked }))
                        }
                        className="accent-emerald-500"
                      />
                      <span>Yes / Verified</span>
                    </label>
                  ) : field.type === "select" && field.options ? (
                    <select
                      disabled={!canEditProfile}
                      value={extraAttributes[field.key] || ""}
                      onChange={(e) =>
                        setExtraAttributes((prev) => ({ ...prev, [field.key]: e.target.value }))
                      }
                      className="w-full px-3 py-2 rounded-xl bg-slate-50 border border-slate-300 text-xs text-[#1e2432] disabled:opacity-60"
                    >
                      <option value="">-- Select --</option>
                      {field.options.map((opt) => (
                        <option key={opt} value={opt}>{opt}</option>
                      ))}
                    </select>
                  ) : (
                    <input
                      disabled={!canEditProfile}
                      type={field.type === "number" ? "number" : "text"}
                      step="any"
                      value={extraAttributes[field.key] ?? ""}
                      onChange={(e) =>
                        setExtraAttributes((prev) => ({ ...prev, [field.key]: e.target.value }))
                      }
                      className="w-full px-3 py-2 rounded-xl bg-slate-50 border border-slate-300 text-xs text-[#1e2432] disabled:opacity-60"
                    />
                  )}
                </div>
              ))}
            </div>
          )}

          {canEditProfile && (
            <div className="flex justify-end pt-3 border-t border-slate-200">
              <button
                type="submit"
                disabled={savingProfile}
                className="px-6 py-2.5 rounded-xl text-xs font-bold bg-[#423A8E] hover:bg-[#352e75] text-white shadow-lg disabled:opacity-50"
              >
                {savingProfile ? "Saving Dossier..." : "Save 360° Student Profile"}
              </button>
            </div>
          )}
        </form>
      )}

      {/* TAB 2: DOCUMENT VAULT */}
      {activeTab === "documents" && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* Left Checklist + Upload */}
          <div className="lg:col-span-5 space-y-6">
            <div className="glass-panel p-5 rounded-3xl border border-slate-200 space-y-3">
              <h3 className="text-sm font-bold text-[#1e2432] uppercase tracking-wider">Required Document Checklist</h3>
              {checklist.length === 0 ? (
                <p className="text-xs text-slate-500">
                  No document checklist configured yet. Staff can seed defaults on the Students Roster page.
                </p>
              ) : (
                <div className="space-y-2">
                  {checklist.map((c: any) => (
                    <div
                      key={c.doc_type}
                      className="p-3 rounded-2xl bg-slate-50 border border-slate-200 flex items-center justify-between text-xs"
                    >
                      <div>
                        <p className="font-bold text-[#1e2432]">
                          {c.label} {c.is_mandatory && <span className="text-[#DC3545]">*</span>}
                        </p>
                        <p className="text-[10px] font-mono text-slate-500">{c.doc_type}</p>
                      </div>
                      <span
                        className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                          c.status === "VERIFIED"
                            ? "bg-[#198754]/10 text-[#198754]"
                            : c.status === "PENDING"
                            ? "bg-amber-500/20 text-amber-700"
                            : c.status === "REJECTED"
                            ? "bg-[#DC3545]/10 text-[#DC3545]"
                            : "bg-slate-100 text-slate-500"
                        }`}
                      >
                        {c.status}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {canUploadDoc && (
              <form onSubmit={handleUploadDocument} className="glass-panel p-5 rounded-3xl border border-slate-200 space-y-3">
                <h3 className="text-sm font-bold text-[#1e2432] uppercase tracking-wider">Upload Certificate / Document</h3>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Document Type</label>
                  <select
                    value={docType}
                    onChange={(e) => setDocType(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl bg-slate-50 border border-slate-300 text-xs text-[#1e2432]"
                  >
                    {checklist.map((c: any) => (
                      <option key={c.doc_type} value={c.doc_type}>{c.label} ({c.doc_type})</option>
                    ))}
                    <option value="ID_PROOF">Government ID / Aadhaar</option>
                    <option value="BIRTH_CERT">Birth Certificate</option>
                    <option value="TRANSFER_CERT">Transfer Certificate (TC)</option>
                    <option value="MARKSHEET_10">10th Marksheet</option>
                    <option value="MARKSHEET_12">12th / HSC Marksheet</option>
                    <option value="OTHER">Other Supporting Document</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Document Title</label>
                  <input
                    required
                    placeholder="e.g. Original Transfer Certificate"
                    value={docTitle}
                    onChange={(e) => setDocTitle(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl bg-slate-50 border border-slate-300 text-xs text-[#1e2432]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Certificate / Reference Number</label>
                  <input
                    placeholder="Optional e.g. TC-2026-441"
                    value={docNumber}
                    onChange={(e) => setDocNumber(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl bg-slate-50 border border-slate-300 text-xs text-[#1e2432]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Attach PDF / Image (Max 5 MB)</label>
                  <input
                    type="file"
                    accept=".pdf,.png,.jpg,.jpeg,.webp,.doc,.docx"
                    onChange={(e) => setUploadFile(e.target.files?.[0] || null)}
                    className="w-full text-xs text-slate-700 file:mr-3 file:py-1.5 file:px-3 file:rounded-lg file:border-0 file:bg-[#423A8E] file:text-white file:font-bold"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Or External Drive / DigiLocker Link</label>
                  <input
                    type="url"
                    placeholder="https://..."
                    value={externalUrl}
                    onChange={(e) => setExternalUrl(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl bg-slate-50 border border-slate-300 text-xs text-[#1e2432]"
                  />
                </div>
                <button
                  type="submit"
                  disabled={uploadingDoc}
                  className="w-full py-2.5 rounded-xl text-xs font-bold bg-[#423A8E] hover:bg-[#352e75] text-white shadow-md disabled:opacity-50"
                >
                  {uploadingDoc ? "Uploading..." : "⬆️ Upload to Student Vault"}
                </button>
              </form>
            )}
          </div>

          {/* Right Uploaded Files List */}
          <div className="lg:col-span-7 glass-panel p-6 rounded-3xl border border-slate-200 space-y-4">
            <h3 className="text-sm font-bold text-[#1e2432] uppercase tracking-wider">Uploaded Documents &amp; Audit Trail</h3>
            {docs.length === 0 ? (
              <div className="p-8 text-center text-xs text-slate-500 bg-white rounded-2xl border border-slate-200">
                No documents uploaded for this student yet.
              </div>
            ) : (
              <div className="space-y-3">
                {docs.map((d: any) => (
                  <div key={d.id} className="p-4 rounded-2xl bg-slate-50 border border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div className="space-y-1">
                      <div className="flex items-center gap-2">
                        <span className="text-xs font-extrabold text-[#1e2432]">{d.title}</span>
                        <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-slate-100 text-slate-700">{d.doc_type}</span>
                        <span
                          className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
                            d.status === "VERIFIED"
                              ? "bg-[#198754]/10 text-[#198754]"
                              : d.status === "REJECTED"
                              ? "bg-[#DC3545]/10 text-[#DC3545]"
                              : "bg-amber-500/20 text-amber-700"
                          }`}
                        >
                          {d.status}
                        </span>
                      </div>
                      <p className="text-[11px] text-slate-500">
                        {d.file_name ? `File: ${d.file_name} (${Math.round((d.file_size || 0) / 1024)} KB)` : d.external_url || "Metadata"}
                        {d.document_number ? ` • Ref #${d.document_number}` : ""}
                      </p>
                      {d.remarks && <p className="text-[11px] text-slate-500 italic">Note: {d.remarks}</p>}
                    </div>

                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      {d.has_file && (
                        <button
                          onClick={() => api.downloadStudentDocument(d.id, d.file_name || "document")}
                          className="px-3 py-1.5 rounded-xl text-xs font-bold bg-slate-100 hover:bg-slate-200 text-[#423A8E]"
                        >
                          ⬇️ Download
                        </button>
                      )}
                      {d.external_url && (
                        <a
                          href={d.external_url}
                          target="_blank"
                          rel="noreferrer"
                          className="px-3 py-1.5 rounded-xl text-xs font-bold bg-slate-100 hover:bg-slate-200 text-[#423A8E]"
                        >
                          🔗 Open
                        </a>
                      )}
                      {canVerifyDoc && d.status !== "VERIFIED" && (
                        <button
                          onClick={() => handleVerify(d.id, "VERIFIED")}
                          className="px-3 py-1.5 rounded-xl text-xs font-bold bg-[#198754]/10 hover:bg-emerald-600/30 text-[#198754] border border-[#198754]/30"
                        >
                          ✓ Verify
                        </button>
                      )}
                      {canVerifyDoc && d.status !== "REJECTED" && (
                        <button
                          onClick={() => handleVerify(d.id, "REJECTED")}
                          className="px-3 py-1.5 rounded-xl text-xs font-bold bg-[#DC3545]/10 hover:bg-rose-600/30 text-[#DC3545] border border-[#DC3545]/30"
                        >
                          ✕ Reject
                        </button>
                      )}
                      <button
                        onClick={() => handleDeleteDoc(d.id)}
                        className="px-2.5 py-1.5 rounded-xl text-xs font-bold bg-slate-100 hover:bg-[#DC3545]/10 text-slate-500 hover:text-[#DC3545]"
                      >
                        🗑️
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 3: CAMPUS 360 SUMMARY */}
      {activeTab === "campus" && (
        <div className="space-y-6">
          <div className="glass-panel p-6 rounded-3xl border border-slate-200 grid grid-cols-1 md:grid-cols-3 gap-6 text-xs">
            <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200 space-y-2">
              <h4 className="font-extrabold text-[#423A8E] uppercase">⏱️ Attendance Standing</h4>
              <p className="text-slate-700">
                Attended: <strong>{att.sessions_attended || 0}</strong> / {att.sessions_total || 0} sessions (Mandatory: {att.threshold_pct ?? 75}%)
              </p>
              <p className="text-slate-700">
                Percentage: <strong className={(att.percentage ?? 100) < (att.threshold_pct ?? 75) ? "text-[#DC3545]" : "text-[#198754]"}>{att.percentage ?? 100}%</strong>
              </p>
              <div className="flex flex-wrap gap-1.5 pt-1">
                <span className="px-2 py-0.5 rounded bg-emerald-50 border border-emerald-200 text-emerald-700 font-bold">
                  Present: {att.present_count ?? 0}
                </span>
                <span className="px-2 py-0.5 rounded bg-rose-50 border border-rose-200 text-rose-700 font-bold">
                  Absent: {att.absent_count ?? 0}
                </span>
                <span className="px-2 py-0.5 rounded bg-indigo-50 border border-indigo-200 text-indigo-700 font-bold">
                  OD: {att.on_duty_count ?? 0}
                </span>
                <span className="px-2 py-0.5 rounded bg-amber-50 border border-amber-200 text-amber-800 font-bold">
                  Late: {att.late_count ?? 0}
                </span>
              </div>
            </div>
            <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200 space-y-2">
              <h4 className="font-extrabold text-[#198754] uppercase">💳 Finance &amp; Fee Ledger</h4>
              <p className="text-slate-700">Total Billed: <strong>₹ {(fin.total_due || 0).toLocaleString()}</strong></p>
              <p className="text-slate-700">Total Paid: <strong>₹ {(fin.total_paid || 0).toLocaleString()}</strong></p>
              <p className="text-amber-700 font-bold">Balance Due: ₹ {(fin.balance || 0).toLocaleString()}</p>
            </div>
            <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200 space-y-2">
              <h4 className="font-extrabold text-[#423A8E] uppercase">📚 Academics &amp; Placements</h4>
              <p className="text-slate-700">Course Enrollments: <strong>{campus.enrollments_count || 0}</strong></p>
              <p className="text-slate-700">Recorded Offers: <strong>{campus.placement_offers_count || 0}</strong></p>
              <p className="text-slate-600">
                Regulation: <strong>{st.regulation_code || "—"}</strong>{st.regulation_year ? ` (${st.regulation_year})` : ""}
              </p>
            </div>
          </div>

          {/* Course & Semester-Wise Attendance Standing */}
          <div className="glass-panel p-6 rounded-3xl border border-slate-200 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 pb-3">
              <div>
                <h4 className="text-sm font-extrabold text-[#1e2432]">📚 Course &amp; Semester Attendance Breakdown</h4>
                <p className="text-xs text-slate-500">Present, Absent, On-Duty &amp; Late counts broken down by Course, Year, Semester &amp; Term</p>
              </div>
              {attTerms.length > 0 && (
                <select
                  value={attTermFilter}
                  onChange={(e) => setAttTermFilter(e.target.value)}
                  className="px-3 py-1.5 rounded-xl bg-slate-50 border border-slate-300 text-xs font-bold text-[#1e2432]"
                >
                  <option value="">All Terms / Academic Sessions</option>
                  {attTerms.map((t) => (
                    <option key={t} value={t}>{formatTermLabel(t)}</option>
                  ))}
                </select>
              )}
            </div>

            {filteredAttCourses.length === 0 ? (
              <p className="text-xs text-slate-500 py-4 text-center">
                No course attendance sessions recorded yet for this student. Mark classes in{" "}
                <Link href="/attendance" className="text-[#423A8E] font-bold hover:underline">
                  Attendance &amp; Eligibility
                </Link>.
              </p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs text-slate-700">
                  <thead className="bg-slate-50 text-slate-500 uppercase text-[10px] tracking-wider border-b border-slate-200">
                    <tr>
                      <th className="px-3 py-2.5">Course</th>
                      <th className="px-3 py-2.5">Year &amp; Sem</th>
                      <th className="px-3 py-2.5">Term / Reg</th>
                      <th className="px-3 py-2.5">Present</th>
                      <th className="px-3 py-2.5">Absent</th>
                      <th className="px-3 py-2.5">OD</th>
                      <th className="px-3 py-2.5">Late</th>
                      <th className="px-3 py-2.5">Held</th>
                      <th className="px-3 py-2.5">Standing</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200">
                    {filteredAttCourses.map((c: any) => (
                      <tr key={`${c.course_id}-${c.term}`} className="hover:bg-slate-50">
                        <td className="px-3 py-2.5">
                          <span className="font-mono font-bold text-[#423A8E]">{c.course_code}</span>
                          <span className="ml-1.5 font-semibold text-[#1e2432]">{c.course_title}</span>
                        </td>
                        <td className="px-3 py-2.5 font-bold text-slate-700">
                          {formatStudyYearLabel(c.year_of_study)}
                          <div className="text-[10px] font-normal text-slate-500">Semester {c.semester}</div>
                        </td>
                        <td className="px-3 py-2.5">
                          <span className="inline-block px-2 py-0.5 rounded bg-sky-50 border border-sky-200 text-sky-800 font-semibold">
                            {formatTermLabel(c.term)}
                          </span>
                          {c.regulation_year && (
                            <div className="mt-0.5 text-[10px] text-slate-500">
                              Reg: {c.regulation_code ? `${c.regulation_code} (${c.regulation_year})` : c.regulation_year}
                            </div>
                          )}
                        </td>
                        <td className="px-3 py-2.5 font-mono font-bold text-emerald-700">{c.present_count}</td>
                        <td className="px-3 py-2.5 font-mono font-bold text-rose-700">{c.absent_count}</td>
                        <td className="px-3 py-2.5 font-mono font-bold text-indigo-700">{c.on_duty_count}</td>
                        <td className="px-3 py-2.5 font-mono font-bold text-amber-700">{c.late_count}</td>
                        <td className="px-3 py-2.5 font-mono">{c.sessions_total}</td>
                        <td className="px-3 py-2.5">
                          <div className="flex items-center gap-2">
                            <span className="font-black font-mono text-[#1e2432]">{c.percentage}%</span>
                            <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                              c.eligibility === "ELIGIBLE"
                                ? "bg-emerald-50 border border-emerald-200 text-emerald-700"
                                : c.eligibility === "CONDONATION_RISK"
                                ? "bg-amber-50 border border-amber-200 text-amber-800"
                                : "bg-rose-50 border border-rose-200 text-rose-700"
                            }`}>
                              {c.eligibility}
                            </span>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          {/* Detailed Date-by-Date Attendance Log (Present / Absent Register) */}
          <div className="glass-panel p-6 rounded-3xl border border-slate-200 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 pb-3">
              <div>
                <h4 className="text-sm font-extrabold text-[#1e2432]">🗓️ Session-by-Session Present &amp; Absent Register ({filteredAttRecords.length})</h4>
                <p className="text-xs text-slate-500">Complete date, lecture slot, course, semester, term, and faculty remarks log</p>
              </div>
              <div className="flex flex-wrap gap-1.5 text-[11px] font-bold">
                {(["ALL", "PRESENT", "ABSENT", "ON_DUTY", "LATE"] as const).map((statusKey) => (
                  <button
                    key={statusKey}
                    type="button"
                    onClick={() => setAttStatusFilter(statusKey)}
                    className={`px-2.5 py-1 rounded-lg border transition ${
                      attStatusFilter === statusKey
                        ? "bg-[#423A8E] text-white border-[#423A8E]"
                        : "bg-slate-50 text-slate-600 border-slate-200 hover:bg-slate-100"
                    }`}
                  >
                    {statusKey === "ALL" ? "All" : statusKey === "ON_DUTY" ? "On Duty" : statusKey}
                  </button>
                ))}
              </div>
            </div>

            {filteredAttRecords.length === 0 ? (
              <p className="text-xs text-slate-500 py-4 text-center">No matching attendance records found.</p>
            ) : (
              <div className="overflow-x-auto max-h-96 overflow-y-auto">
                <table className="w-full text-left text-xs text-slate-700">
                  <thead className="bg-slate-50 text-slate-500 uppercase text-[10px] tracking-wider border-b border-slate-200 sticky top-0">
                    <tr>
                      <th className="px-3 py-2.5">Date</th>
                      <th className="px-3 py-2.5">Period / Slot</th>
                      <th className="px-3 py-2.5">Course &amp; Topic</th>
                      <th className="px-3 py-2.5">Year / Sem / Term</th>
                      <th className="px-3 py-2.5">Status</th>
                      <th className="px-3 py-2.5">Remarks</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200">
                    {filteredAttRecords.map((rec: any) => (
                      <tr key={rec.id} className="hover:bg-slate-50">
                        <td className="px-3 py-2 font-mono font-bold text-[#1e2432] whitespace-nowrap">{rec.date}</td>
                        <td className="px-3 py-2 text-slate-600 whitespace-nowrap">{rec.slot}</td>
                        <td className="px-3 py-2">
                          <span className="font-mono font-bold text-[#423A8E]">{rec.course_code}</span>
                          <span className="ml-1 font-medium">{rec.course_title}</span>
                          {rec.topic && <div className="text-[10px] text-slate-500">Topic: {rec.topic}</div>}
                        </td>
                        <td className="px-3 py-2 whitespace-nowrap text-[11px]">
                          <div>{formatStudyYearLabel(rec.year_of_study)} • Sem {rec.semester}</div>
                          <div className="text-[10px] text-slate-500 font-semibold">{formatTermLabel(rec.term)}</div>
                        </td>
                        <td className="px-3 py-2 whitespace-nowrap">
                          <span className={`px-2.5 py-0.5 rounded-full text-[10px] font-extrabold border ${
                            rec.status === "PRESENT"
                              ? "bg-emerald-50 border-emerald-200 text-emerald-700"
                              : rec.status === "ABSENT"
                              ? "bg-rose-50 border-rose-200 text-rose-700"
                              : rec.status === "ON_DUTY"
                              ? "bg-indigo-50 border-indigo-200 text-indigo-700"
                              : "bg-amber-50 border-amber-200 text-amber-800"
                          }`}>
                            {rec.status}
                          </span>
                        </td>
                        <td className="px-3 py-2 text-slate-600">{rec.remarks || "—"}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

