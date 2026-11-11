"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { api } from "@/lib/api";

export default function WelfarePage() {
  const [me, setMe] = useState<any>(null);
  const [activeTab, setActiveTab] = useState<"mentoring" | "committee" | "portal">("mentoring");
  const tabInitRef = useRef(false);

  const [loading, setLoading] = useState(true);
  const [toast, setToast] = useState("");
  const [error, setError] = useState<string | null>(null);

  const [analytics, setAnalytics] = useState<any>(null);
  const [mentors, setMentors] = useState<any[]>([]);
  const [students, setStudents] = useState<any[]>([]);
  const [assignments, setAssignments] = useState<any[]>([]);
  const [sessions, setSessions] = useState<any[]>([]);

  const [categories, setCategories] = useState<any[]>([]);
  const [tickets, setTickets] = useState<any[]>([]);
  const [statusFilter, setStatusFilter] = useState("ALL");
  const [selectedTicket, setSelectedTicket] = useState<any>(null);
  const selectedTicketIdRef = useRef<number | null>(null);
  const [myWelfare, setMyWelfare] = useState<any>(null);

  // Bulk Pair Form
  const [pairMentorId, setPairMentorId] = useState<number | "">("");
  const [pairStudentIds, setPairStudentIds] = useState<number[]>([]);
  const [pairNotes, setPairNotes] = useState("");

  // Session Log Form
  const [sessStudentId, setSessStudentId] = useState<number | "">("");
  const [sessType, setSessType] = useState("ONE_ON_ONE");
  const [sessTopics, setSessTopics] = useState("");
  const [sessPlan, setSessPlan] = useState("");
  const [sessParentAttended, setSessParentAttended] = useState(false);
  const [sessRiskFlag, setSessRiskFlag] = useState(false);
  const [sessFollowUp, setSessFollowUp] = useState("");

  // Ticket Submission Form
  const [tkCatId, setTkCatId] = useState<number | "">("");
  const [tkPriority, setTkPriority] = useState("MEDIUM");
  const [tkAnonymous, setTkAnonymous] = useState(false);
  const [tkSubject, setTkSubject] = useState("");
  const [tkDesc, setTkDesc] = useState("");

  // Committee Comment / Resolution Form
  const [replyText, setReplyText] = useState("");
  const [replyInternal, setReplyInternal] = useState(false);
  const [resSummary, setResSummary] = useState("");

  // Custom Category Form
  const [catCode, setCatCode] = useState("");
  const [catName, setCatName] = useState("");
  const [catCell, setCatCell] = useState("");
  const [catSla, setCatSla] = useState(72);

  const loadAll = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const userMe = await api.me();
      setMe(userMe);

      const perms: string[] = userMe.permissions || ["*"];
      const hasP = (k: string) =>
        perms.includes("*") || perms.includes(k) || perms.includes(`${k.split(".")[0]}.*`);

      const canMentor = hasP("welfare.mentoring.manage") || hasP("welfare.mentoring.view_assigned");
      const canResolve = hasP("welfare.grievance.resolve");

      if (!tabInitRef.current) {
        tabInitRef.current = true;
        if (canMentor) setActiveTab("mentoring");
        else if (canResolve) setActiveTab("committee");
        else setActiveTab("portal");
      }

      const [anaRes, catRes, myRes] = await Promise.all([
        api.getWelfareAnalytics().catch(() => null),
        api.listGrievanceCategories().catch(() => []),
        api.getMyWelfarePortal().catch(() => null),
      ]);
      setAnalytics(anaRes);
      const cList = Array.isArray(catRes) ? catRes : [];
      setCategories(cList);
      if (cList.length > 0) setTkCatId((prev) => prev || cList[0].id);
      setMyWelfare(myRes);

      if (canMentor) {
        const [mRes, stRes, asRes, seRes] = await Promise.all([
          api.listWelfareMentors().catch(() => []),
          api.listStudents().catch(() => []),
          api.listMentorAssignments().catch(() => []),
          api.listMentoringSessions().catch(() => []),
        ]);
        setMentors(Array.isArray(mRes) ? mRes : []);
        setStudents(Array.isArray(stRes) ? stRes : []);
        setAssignments(Array.isArray(asRes) ? asRes : []);
        setSessions(Array.isArray(seRes) ? seRes : []);
      }

      if (canResolve) {
        const tkList = await api.listAllGrievances(statusFilter).catch(() => []);
        const arr = Array.isArray(tkList) ? tkList : [];
        setTickets(arr);
        if (selectedTicketIdRef.current) {
          const fresh = arr.find((x: any) => x.id === selectedTicketIdRef.current);
          if (fresh) setSelectedTicket(fresh);
        }
      }
    } catch (err: any) {
      setError(err?.message || "Failed to load Student Welfare workspace");
    } finally {
      setLoading(false);
    }
  }, [statusFilter]);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  const perms: string[] = me?.permissions || ["*"];
  const hasPerm = (k: string) =>
    perms.includes("*") || perms.includes(k) || perms.includes(`${k.split(".")[0]}.*`);

  const canMentor = hasPerm("welfare.mentoring.manage") || hasPerm("welfare.mentoring.view_assigned");
  const canManageMentor = hasPerm("welfare.mentoring.manage");
  const canResolve = hasPerm("welfare.grievance.resolve");
  const isSchoolMode = me?.institution_config?.institution_type === "SCHOOL_K12";

  if (loading && !me) {
    return (
      <div className="p-8 text-slate-700 animate-pulse text-sm font-medium">
        Loading Student Support, Mentoring &amp; Grievance Redressal...
      </div>
    );
  }

  return (
    <div className="p-6 md:p-8 max-w-7xl mx-auto space-y-6">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4 border-b border-slate-200 pb-6">
        <div>
          <span className="px-2.5 py-1 rounded-full text-[10px] font-extrabold tracking-widest uppercase bg-[#423A8E]/10 text-[#423A8E] border border-[#423A8E]/30">
            {isSchoolMode ? "COUNSELING, PTM & CHILD SAFETY DESK" : "MENTORING (NBA CR. 5) & STATUTORY GRIEVANCE CELLS"}
          </span>
          <h1 className="text-2xl md:text-3xl font-extrabold text-[#1e2432] mt-2 flex items-center gap-2">
            <span>🤝</span> Student Support, Mentoring &amp; Grievances
          </h1>
          <p className="text-xs text-slate-500 mt-1 max-w-2xl">
            {isSchoolMode
              ? "Record Parent-Teacher Meetings (PTM), student counseling plans, and confidential Anti-Bullying / safety reports."
              : "Monitor faculty mentor-mentee ratios (1:20 target), risk counseling sessions, and statutory Anti-Ragging / POSH / SC-ST grievance resolution."}
          </p>
        </div>

        {(canResolve || canManageMentor) && (
          <button
            onClick={async () => {
              const r = await api.seedWelfareDefaults();
              setToast(`✓ Synced ${r.created_categories} statutory cells for ${isSchoolMode ? "School" : "College"} mode`);
              await loadAll();
            }}
            className="px-3.5 py-2 rounded-xl text-xs font-bold bg-slate-100 hover:bg-slate-200 text-slate-800 border border-slate-300"
          >
            ⚙️ Sync Statutory Cells
          </button>
        )}
      </div>

      {/* KPI Strip */}
      {analytics?.scope === "ORG" ? (
        <div className="grid grid-cols-2 md:grid-cols-6 gap-3">
          <div className="glass-panel p-4 rounded-2xl border border-slate-200 ">
            <span className="text-[10px] font-bold uppercase text-slate-500">Mentor Ratio</span>
            <p className={`text-xl font-black mt-1 ${analytics.nba_ratio_compliant ? "text-[#198754]" : "text-[#423A8E]"}`}>
              1 : {analytics.avg_mentees_per_mentor ?? 0}
            </p>
          </div>
          <div className="glass-panel p-4 rounded-2xl border border-slate-200 ">
            <span className="text-[10px] font-bold uppercase text-slate-500">Paired Mentees</span>
            <p className="text-xl font-black text-[#1e2432] mt-1">
              {analytics.paired_mentees ?? 0} / {analytics.total_students ?? 0}
            </p>
          </div>
          <div className="glass-panel p-4 rounded-2xl border border-slate-200 ">
            <span className="text-[10px] font-bold uppercase text-slate-500">Sessions / PTMs</span>
            <p className="text-xl font-black text-[#008e90] mt-1">{analytics.total_sessions ?? 0}</p>
          </div>
          <div className="glass-panel p-4 rounded-2xl border border-slate-200 ">
            <span className="text-[10px] font-bold uppercase text-slate-500">Open Tickets</span>
            <p className="text-xl font-black text-amber-700 mt-1">{analytics.open_tickets ?? 0}</p>
          </div>
          <div className="glass-panel p-4 rounded-2xl border border-slate-200 ">
            <span className="text-[10px] font-bold uppercase text-slate-500">SLA Breached</span>
            <p className={`text-xl font-black mt-1 ${(analytics.sla_breached_tickets ?? 0) > 0 ? "text-[#DC3545]" : "text-slate-700"}`}>
              {analytics.sla_breached_tickets ?? 0}
            </p>
          </div>
          <div className="glass-panel p-4 rounded-2xl border border-slate-200 ">
            <span className="text-[10px] font-bold uppercase text-slate-500">Resolved</span>
            <p className="text-xl font-black text-[#198754] mt-1">{analytics.resolved_tickets ?? 0}</p>
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-2 gap-3">
          <div className="glass-panel p-4 rounded-2xl border border-slate-200 ">
            <span className="text-[10px] font-bold uppercase text-slate-500">Open Support Tickets</span>
            <p className="text-xl font-black text-amber-700 mt-1">{analytics?.my_open_tickets ?? 0}</p>
          </div>
          <div className="glass-panel p-4 rounded-2xl border border-slate-200 ">
            <span className="text-[10px] font-bold uppercase text-slate-500">Total Submitted</span>
            <p className="text-xl font-black text-[#1e2432] mt-1">{analytics?.my_total_tickets ?? 0}</p>
          </div>
        </div>
      )}

      {/* Navigation Tabs */}
      <div className="flex border-b border-slate-200 space-x-2 overflow-x-auto">
        {canMentor && (
          <button
            onClick={() => setActiveTab("mentoring")}
            className={`pb-3 px-4 text-sm font-bold border-b-2 whitespace-nowrap ${
              activeTab === "mentoring" ? "border-[#423A8E] text-[#423A8E]" : "border-transparent text-slate-500 hover:text-[#1e2432]"
            }`}
          >
            👩‍🏫 Mentoring &amp; PTM Logs ({assignments.length})
          </button>
        )}
        {canResolve && (
          <button
            onClick={() => setActiveTab("committee")}
            className={`pb-3 px-4 text-sm font-bold border-b-2 whitespace-nowrap ${
              activeTab === "committee" ? "border-[#423A8E] text-[#423A8E]" : "border-transparent text-slate-500 hover:text-[#1e2432]"
            }`}
          >
            🛡️ Grievance Redressal Desk ({tickets.length})
          </button>
        )}
        <button
          onClick={() => setActiveTab("portal")}
          className={`pb-3 px-4 text-sm font-bold border-b-2 whitespace-nowrap ${
            activeTab === "portal" ? "border-[#423A8E] text-[#423A8E]" : "border-transparent text-slate-500 hover:text-[#1e2432]"
          }`}
        >
          🙋 Submit Grievance &amp; My Mentor
        </button>
      </div>

      {toast && (
        <div className="p-3 rounded-2xl bg-[#198754]/10 border border-[#198754]/30 text-[#198754] text-xs font-bold flex justify-between items-center">
          <span>{toast}</span>
          <button onClick={() => setToast("")}>✕</button>
        </div>
      )}
      {error && (
        <div className="p-4 rounded-2xl bg-[#DC3545]/10 border border-[#DC3545]/30 text-[#DC3545] text-xs font-bold">{error}</div>
      )}

      {/* TAB 1: MENTORING & PTM LOGBOOK */}
      {activeTab === "mentoring" && canMentor && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-5 space-y-4">
            {canManageMentor && (
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  if (!pairMentorId || pairStudentIds.length === 0) return;
                  try {
                    const r = await api.bulkPairMentees({
                      mentor_user_id: Number(pairMentorId),
                      student_ids: pairStudentIds,
                      notes: pairNotes || undefined,
                    });
                    setPairStudentIds([]);
                    setPairNotes("");
                    setToast(`✓ Paired ${r.paired_count} student(s) with mentor`);
                    await loadAll();
                  } catch (err: any) {
                    alert(err?.message || "Failed to pair mentees");
                  }
                }}
                className="glass-panel p-5 rounded-3xl border border-slate-200 space-y-3 text-xs"
              >
                <h3 className="text-sm font-extrabold text-[#1e2432]">🔗 Pair Mentor &amp; Mentees</h3>
                <select
                  required
                  value={pairMentorId}
                  onChange={(e) => setPairMentorId(Number(e.target.value))}
                  className="w-full px-3 py-2.5 rounded-xl bg-slate-50 border border-slate-300 text-[#1e2432]"
                >
                  <option value="">Select {isSchoolMode ? "Class Teacher" : "Faculty Mentor"}...</option>
                  {mentors.map((m) => (
                    <option key={m.id} value={m.id}>{m.email} ({m.role})</option>
                  ))}
                </select>
                <div className="max-h-40 overflow-y-auto p-2 rounded-xl bg-slate-50 border border-slate-200 space-y-1">
                  {students.map((s) => (
                    <label key={s.id} className="flex items-center gap-2 p-1 hover:bg-slate-100 rounded cursor-pointer text-slate-800">
                      <input
                        type="checkbox"
                        checked={pairStudentIds.includes(s.id)}
                        onChange={(e) => {
                          if (e.target.checked) setPairStudentIds([...pairStudentIds, s.id]);
                          else setPairStudentIds(pairStudentIds.filter((id) => id !== s.id));
                        }}
                      />
                      <span className="font-mono text-[#423A8E]">{s.roll_no}</span>
                      <span>{s.name}</span>
                    </label>
                  ))}
                </div>
                <input placeholder="Group Note (optional)" value={pairNotes} onChange={(e) => setPairNotes(e.target.value)} className="w-full px-3 py-2 rounded-xl bg-slate-50 border border-slate-300 text-[#1e2432]" />
                <button type="submit" className="w-full py-2.5 rounded-xl bg-[#423A8E] text-white font-bold">
                  Assign Selected ({pairStudentIds.length}) Students
                </button>
              </form>
            )}

            <div className="glass-panel p-5 rounded-3xl border border-slate-200 space-y-2.5 text-xs">
              <h3 className="text-sm font-extrabold text-[#1e2432]">Active Mentor Pairings ({assignments.length})</h3>
              <div className="space-y-2 max-h-64 overflow-y-auto pr-1">
                {assignments.map((a) => (
                  <div key={a.id} className="p-2.5 rounded-xl bg-slate-50 border border-slate-200 flex items-center justify-between">
                    <div>
                      <p className="font-bold text-[#1e2432]">{a.student_name} <span className="font-mono text-[#423A8E]">({a.student_roll_no})</span></p>
                      <p className="text-[11px] text-slate-500">Mentor: {a.mentor_email}</p>
                    </div>
                    {canManageMentor && (
                      <button onClick={async () => { await api.deleteMentorAssignment(a.id); await loadAll(); }} className="text-[#DC3545] font-bold">✕</button>
                    )}
                  </div>
                ))}
              </div>
            </div>
          </div>

          <div className="lg:col-span-7 space-y-4">
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                try {
                  await api.logMentoringSession({
                    student_id: Number(sessStudentId),
                    session_type: sessType,
                    topics_discussed: sessTopics,
                    action_plan: sessPlan || null,
                    parent_attended: sessParentAttended,
                    attendance_risk_flag: sessRiskFlag,
                    follow_up_date: sessFollowUp || null,
                  });
                  setSessTopics(""); setSessPlan(""); setToast("✓ Logged mentoring / PTM session");
                  await loadAll();
                } catch (err: any) {
                  alert(err?.message || "Failed to log session");
                }
              }}
              className="glass-panel p-5 rounded-3xl border border-slate-200 space-y-3 text-xs"
            >
              <h3 className="text-sm font-extrabold text-[#1e2432]">📝 Log Counseling / PTM Session</h3>
              <div className="grid grid-cols-2 gap-3">
                <select required value={sessStudentId} onChange={(e) => setSessStudentId(Number(e.target.value))} className="px-3 py-2 rounded-xl bg-slate-50 border border-slate-300 text-[#1e2432]">
                  <option value="">Select Student...</option>
                  {students.map((s) => <option key={s.id} value={s.id}>{s.roll_no} — {s.name}</option>)}
                </select>
                <select value={sessType} onChange={(e) => setSessType(e.target.value)} className="px-3 py-2 rounded-xl bg-slate-50 border border-slate-300 text-[#1e2432]">
                  <option value="ONE_ON_ONE">1-on-1 Mentoring</option>
                  <option value="PTM">Parent-Teacher Meeting (PTM)</option>
                  <option value="ACADEMIC_RISK">Academic / Attendance Risk</option>
                  <option value="CAREER_GUIDANCE">Career / Higher Studies Guidance</option>
                  <option value="COUNSELING">Personal Counseling</option>
                </select>
              </div>
              <textarea required rows={2} placeholder="Topics discussed (CAT scores, attendance, wellbeing)..." value={sessTopics} onChange={(e) => setSessTopics(e.target.value)} className="w-full px-3 py-2 rounded-xl bg-slate-50 border border-slate-300 text-[#1e2432]" />
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                <input placeholder="Agreed Action Plan" value={sessPlan} onChange={(e) => setSessPlan(e.target.value)} className="px-3 py-2 rounded-xl bg-slate-50 border border-slate-300 text-[#1e2432]" />
                <input type="date" value={sessFollowUp} onChange={(e) => setSessFollowUp(e.target.value)} className="px-3 py-2 rounded-xl bg-slate-50 border border-slate-300 text-[#1e2432]" />
              </div>
              <div className="flex flex-wrap items-center justify-between gap-2 text-slate-700">
                <div className="flex gap-4">
                  <label className="flex items-center gap-1.5"><input type="checkbox" checked={sessParentAttended} onChange={(e) => setSessParentAttended(e.target.checked)} /> Parent Attended</label>
                  <label className="flex items-center gap-1.5"><input type="checkbox" checked={sessRiskFlag} onChange={(e) => setSessRiskFlag(e.target.checked)} /> Risk / &lt;75% Attendance</label>
                </div>
                <button type="submit" className="px-4 py-2 rounded-xl bg-[#423A8E] text-white font-bold">Save Counseling Log</button>
              </div>
            </form>

            <div className="glass-panel p-5 rounded-3xl border border-slate-200 space-y-2.5 text-xs">
              <h3 className="text-sm font-extrabold text-[#1e2432]">Recent Counseling &amp; PTM Logbook ({sessions.length})</h3>
              <div className="space-y-2 max-h-80 overflow-y-auto pr-1">
                {sessions.map((s) => (
                  <div key={s.id} className="p-3.5 rounded-2xl bg-slate-50 border border-slate-200 space-y-1">
                    <div className="flex items-center justify-between">
                      <span className="font-extrabold text-[#1e2432]">{s.student_name} ({s.student_roll_no})</span>
                      <div className="flex gap-1.5">
                        <span className="px-2 py-0.5 rounded bg-[#423A8E]/10 text-[#423A8E] font-bold text-[10px]">{s.session_type}</span>
                        {s.parent_attended && <span className="px-2 py-0.5 rounded bg-[#198754]/10 text-[#198754] font-bold text-[10px]">PTM Parent</span>}
                        {s.attendance_risk_flag && <span className="px-2 py-0.5 rounded bg-[#DC3545]/10 text-[#DC3545] font-bold text-[10px]">Risk Flag</span>}
                      </div>
                    </div>
                    <p className="text-slate-700">{s.topics_discussed}</p>
                    {s.action_plan && <p className="text-[11px] text-[#008e90]">Action: {s.action_plan}</p>}
                    <p className="text-[10px] text-slate-500">{s.session_date} • By {s.mentor_email}</p>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: GRIEVANCE REDRESSAL DESK */}
      {activeTab === "committee" && canResolve && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-5 space-y-4">
            <div className="glass-panel p-5 rounded-3xl border border-slate-200 space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-extrabold text-[#1e2432]">Grievance Queue</h3>
                <select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} className="px-3 py-1.5 rounded-xl bg-slate-50 border border-slate-300 text-xs text-[#1e2432] font-bold">
                  <option value="ALL">All Tickets</option>
                  <option value="OPEN">Open</option>
                  <option value="IN_REVIEW">In Review</option>
                  <option value="RESOLVED">Resolved</option>
                  <option value="CLOSED">Closed</option>
                </select>
              </div>
              <div className="space-y-2 max-h-[450px] overflow-y-auto pr-1 text-xs">
                {tickets.map((t) => (
                  <div
                    key={t.id}
                    onClick={() => {
                      selectedTicketIdRef.current = t.id;
                      setSelectedTicket(t);
                      setResSummary(t.resolution_summary || "");
                    }}
                    className={`p-3.5 rounded-2xl border cursor-pointer space-y-1 ${
                      selectedTicket?.id === t.id ? "bg-[#423A8E]/10 border-[#423A8E]" : "bg-slate-50 border-slate-200 hover:border-slate-300"
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <span className="font-mono font-bold text-[#423A8E]">{t.ticket_no}</span>
                      <div className="flex gap-1.5">
                        {t.is_sla_breached && <span className="px-1.5 py-0.5 rounded bg-[#DC3545]/10 text-[#DC3545] text-[10px] font-bold">SLA BREACHED</span>}
                        <span className="px-2 py-0.5 rounded bg-slate-100 text-[#1e2432] font-bold text-[10px]">{t.status}</span>
                      </div>
                    </div>
                    <p className="font-bold text-[#1e2432]">{t.subject}</p>
                    <p className="text-[11px] text-slate-500">
                      {t.cell_name} • {t.reporter_label}
                    </p>
                  </div>
                ))}
              </div>
            </div>

            <form
              onSubmit={async (e) => {
                e.preventDefault();
                await api.createGrievanceCategory({
                  code: catCode, name: catName, cell_name: catCell, sla_hours: Number(catSla), is_confidential: true,
                });
                setCatCode(""); setCatName(""); setCatCell("");
                await loadAll();
              }}
              className="glass-panel p-4 rounded-3xl border border-slate-200 space-y-2 text-xs"
            >
              <p className="font-bold text-slate-700">+ Add Statutory Grievance Cell</p>
              <div className="grid grid-cols-3 gap-2">
                <input required placeholder="Code" value={catCode} onChange={(e) => setCatCode(e.target.value)} className="px-2.5 py-2 rounded-xl bg-slate-50 border border-slate-300 text-[#1e2432]" />
                <input required placeholder="Category Name" value={catName} onChange={(e) => setCatName(e.target.value)} className="col-span-2 px-2.5 py-2 rounded-xl bg-slate-50 border border-slate-300 text-[#1e2432]" />
              </div>
              <div className="flex gap-2">
                <input required placeholder="Committee / Cell Name" value={catCell} onChange={(e) => setCatCell(e.target.value)} className="flex-1 px-2.5 py-2 rounded-xl bg-slate-50 border border-slate-300 text-[#1e2432]" />
                <input type="number" min={1} value={catSla} onChange={(e) => setCatSla(Number(e.target.value))} className="w-20 px-2.5 py-2 rounded-xl bg-slate-50 border border-slate-300 text-[#1e2432]" />
                <button type="submit" className="px-3 py-2 rounded-xl bg-[#423A8E] text-white font-bold">Add</button>
              </div>
            </form>
          </div>

          <div className="lg:col-span-7 glass-panel p-5 rounded-3xl border border-slate-200 space-y-4 text-xs">
            {!selectedTicket ? (
              <div className="py-20 text-center text-slate-500">Select a grievance ticket from the queue to inspect, comment confidentially, or resolve.</div>
            ) : (
              <>
                <div className="flex flex-wrap items-start justify-between gap-2 border-b border-slate-200 pb-3">
                  <div>
                    <span className="font-mono font-bold text-[#423A8E]">{selectedTicket.ticket_no}</span> •{" "}
                    <span className="text-amber-700 font-bold">{selectedTicket.cell_name}</span>
                    {selectedTicket.is_anonymous && <span className="ml-2 px-2 py-0.5 rounded bg-[#423A8E]/10 text-[#423A8E] font-bold">ANONYMOUS</span>}
                    <h3 className="text-lg font-extrabold text-[#1e2432] mt-1">{selectedTicket.subject}</h3>
                    <p className="text-slate-500">From: {selectedTicket.reporter_label} • SLA Due: {selectedTicket.sla_due_at?.slice(0, 16).replace("T", " ")}</p>
                  </div>
                  <div className="flex gap-1.5">
                    {["IN_REVIEW", "RESOLVED", "CLOSED"].map((st) => (
                      <button
                        key={st}
                        onClick={async () => {
                          await api.updateGrievanceStatus(selectedTicket.id, { status: st, resolution_summary: resSummary || undefined });
                          setToast(`✓ Marked ticket ${st}`);
                          await loadAll();
                        }}
                        className="px-3 py-1.5 rounded-xl bg-slate-100 hover:bg-[#423A8E] text-white font-bold"
                      >
                        {st}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200 text-slate-800 whitespace-pre-wrap">
                  {selectedTicket.description}
                </div>

                <div>
                  <label className="text-slate-500">Official Resolution Summary</label>
                  <div className="flex gap-2 mt-1">
                    <input value={resSummary} onChange={(e) => setResSummary(e.target.value)} placeholder="Outcome / disciplinary / remediation summary..." className="flex-1 px-3 py-2 rounded-xl bg-slate-50 border border-slate-300 text-[#1e2432]" />
                    <button
                      onClick={async () => {
                        await api.updateGrievanceStatus(selectedTicket.id, { status: "RESOLVED", resolution_summary: resSummary });
                        setToast("✓ Saved resolution & marked RESOLVED");
                        await loadAll();
                      }}
                      className="px-4 py-2 rounded-xl bg-[#198754] text-white font-bold"
                    >
                      Resolve
                    </button>
                  </div>
                </div>

                <div className="space-y-2 pt-2 border-t border-slate-200">
                  <p className="font-bold text-slate-700">Investigation Thread &amp; Replies</p>
                  {(selectedTicket.comments || []).map((c: any) => (
                    <div key={c.id} className={`p-3 rounded-xl border ${c.is_internal_note ? "bg-amber-500/10 border-amber-500/30" : "bg-slate-50 border-slate-200"}`}>
                      <p className="font-bold text-[#1e2432]">
                        {c.author_label} {c.is_internal_note && <span className="text-amber-700 ml-1">🔒 INTERNAL NOTE</span>}
                      </p>
                      <p className="text-slate-700 mt-0.5">{c.comment_text}</p>
                    </div>
                  ))}
                  <form
                    onSubmit={async (e) => {
                      e.preventDefault();
                      if (!replyText.trim()) return;
                      await api.addGrievanceComment(selectedTicket.id, { comment_text: replyText, is_internal_note: replyInternal });
                      setReplyText("");
                      await loadAll();
                    }}
                    className="space-y-2 pt-1"
                  >
                    <textarea rows={2} placeholder="Write response or confidential committee note..." value={replyText} onChange={(e) => setReplyText(e.target.value)} className="w-full px-3 py-2 rounded-xl bg-slate-50 border border-slate-300 text-[#1e2432]" />
                    <div className="flex items-center justify-between">
                      <label className="flex items-center gap-1.5 text-amber-700 font-bold">
                        <input type="checkbox" checked={replyInternal} onChange={(e) => setReplyInternal(e.target.checked)} />
                        🔒 Internal Committee Note (Hidden from reporter)
                      </label>
                      <button type="submit" className="px-4 py-2 rounded-xl bg-[#423A8E] text-white font-bold">Post Reply</button>
                    </div>
                  </form>
                </div>
              </>
            )}
          </div>
        </div>
      )}

      {/* TAB 3: SUBMIT GRIEVANCE & MY MENTOR */}
      {activeTab === "portal" && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-5 space-y-4">
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                try {
                  const res = await api.submitGrievanceTicket({
                    category_id: tkCatId ? Number(tkCatId) : null,
                    priority: tkPriority,
                    is_anonymous: tkAnonymous,
                    subject: tkSubject,
                    description: tkDesc,
                  });
                  setTkSubject(""); setTkDesc("");
                  setToast(`✓ Submitted Grievance Ticket ${res.ticket_no}`);
                  await loadAll();
                } catch (err: any) {
                  alert(err?.message || "Failed to submit ticket");
                }
              }}
              className="glass-panel p-5 rounded-3xl border border-slate-200 space-y-3 text-xs"
            >
              <h3 className="text-base font-extrabold text-[#1e2432]">📩 File Confidential Grievance / Feedback</h3>
              <select value={tkCatId} onChange={(e) => setTkCatId(Number(e.target.value))} className="w-full px-3 py-2.5 rounded-xl bg-slate-50 border border-slate-300 text-[#1e2432]">
                {categories.map((c) => (
                  <option key={c.id} value={c.id}>{c.name} — {c.cell_name} ({c.sla_hours}h SLA)</option>
                ))}
              </select>
              <div className="flex items-center justify-between gap-3">
                <select value={tkPriority} onChange={(e) => setTkPriority(e.target.value)} className="px-3 py-2 rounded-xl bg-slate-50 border border-slate-300 text-[#1e2432] font-bold">
                  <option value="LOW">Low Priority</option>
                  <option value="MEDIUM">Medium</option>
                  <option value="HIGH">High</option>
                  <option value="URGENT">Urgent</option>
                </select>
                <label className="flex items-center gap-1.5 text-[#423A8E] font-bold">
                  <input type="checkbox" checked={tkAnonymous} onChange={(e) => setTkAnonymous(e.target.checked)} />
                  🕵️ Submit Anonymously
                </label>
              </div>
              <input required placeholder="Subject" value={tkSubject} onChange={(e) => setTkSubject(e.target.value)} className="w-full px-3 py-2 rounded-xl bg-slate-50 border border-slate-300 text-[#1e2432]" />
              <textarea required rows={3} placeholder="Describe the issue in detail..." value={tkDesc} onChange={(e) => setTkDesc(e.target.value)} className="w-full px-3 py-2 rounded-xl bg-slate-50 border border-slate-300 text-[#1e2432]" />
              <button type="submit" className="w-full py-2.5 rounded-xl bg-[#423A8E] text-white font-extrabold">Submit Ticket</button>
            </form>

            {myWelfare?.student_linked && (
              <div className="glass-panel p-5 rounded-3xl border border-slate-200 space-y-3 text-xs">
                <h3 className="text-sm font-extrabold text-[#1e2432]">👩‍🏫 My Assigned Mentor &amp; Sessions</h3>
                {myWelfare.mentor ? (
                  <div className="p-3 rounded-xl bg-[#423A8E]/10 border border-[#423A8E]/30">
                    <span className="text-[10px] text-[#423A8E] font-bold block">Assigned Faculty / Class Mentor</span>
                    <strong className="text-sm text-[#1e2432]">{myWelfare.mentor.mentor_email}</strong>
                  </div>
                ) : (
                  <p className="text-slate-500">No mentor paired yet.</p>
                )}
                {(myWelfare.mentoring_sessions || []).map((ms: any) => (
                  <div key={ms.id} className="p-3 rounded-xl bg-slate-50 border border-slate-200">
                    <p className="font-bold text-[#1e2432]">{ms.session_date} • {ms.session_type}</p>
                    <p className="text-slate-700 mt-0.5">{ms.topics_discussed}</p>
                    {ms.action_plan && <p className="text-[#008e90] mt-0.5">Action Plan: {ms.action_plan}</p>}
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="lg:col-span-7 glass-panel p-5 rounded-3xl border border-slate-200 space-y-3 text-xs">
            <h3 className="text-base font-extrabold text-[#1e2432]">My Submitted Tickets ({(myWelfare?.my_tickets || []).length})</h3>
            {(myWelfare?.my_tickets || []).length === 0 ? (
              <p className="text-slate-500 py-10 text-center">You have not filed any welfare or grievance tickets.</p>
            ) : (
              (myWelfare?.my_tickets || []).map((t: any) => (
                <div key={t.id} className="p-4 rounded-2xl bg-slate-50 border border-slate-200 space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="font-mono font-bold text-[#423A8E]">{t.ticket_no} • {t.cell_name}</span>
                    <span className="px-2.5 py-0.5 rounded bg-slate-100 text-[#1e2432] font-bold">{t.status}</span>
                  </div>
                  <p className="text-sm font-extrabold text-[#1e2432]">{t.subject}</p>
                  <p className="text-slate-700">{t.description}</p>
                  {t.resolution_summary && (
                    <div className="p-2.5 rounded-xl bg-[#198754]/10 border border-[#198754]/30 text-[#198754] font-bold">
                      Resolution: {t.resolution_summary}
                    </div>
                  )}
                  {(t.comments || []).length > 0 && (
                    <div className="pl-3 border-l-2 border-[#423A8E]/30 space-y-1.5">
                      {t.comments.map((c: any) => (
                        <div key={c.id} className="text-[11px]">
                          <strong className="text-[#423A8E]">{c.author_label}:</strong>{" "}
                          <span className="text-slate-800">{c.comment_text}</span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              ))
            )}
          </div>
        </div>
      )}
    </div>
  );
}
