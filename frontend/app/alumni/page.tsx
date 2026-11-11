"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { api } from "@/lib/api";

export default function AlumniPage() {
  const [me, setMe] = useState<any>(null);
  const [activeTab, setActiveTab] = useState<"directory" | "events" | "contributions" | "surveys">("directory");
  const [loading, setLoading] = useState(true);
  const [toast, setToast] = useState("");
  const [error, setError] = useState<string | null>(null);

  const [analytics, setAnalytics] = useState<any>(null);
  const [regulations, setRegulations] = useState<any[]>([]);
  const [profiles, setProfiles] = useState<any[]>([]);
  const [searchQuery, setSearchQuery] = useState("");
  const [events, setEvents] = useState<any[]>([]);
  const [contributions, setContributions] = useState<any[]>([]);
  const [obeSurveys, setObeSurveys] = useState<any[]>([]);

  // Forms: Cohort Sync
  const [migRegId, setMigRegId] = useState<number | "">("");
  const [migYear, setMigYear] = useState(new Date().getFullYear());
  const [migChapter, setMigChapter] = useState("");

  // Forms: Add Alumnus
  const [aName, setAName] = useState("");
  const [aRoll, setARoll] = useState("");
  const [aYear, setAYear] = useState(2024);
  const [aProg, setAProg] = useState("");
  const [aCompany, setACompany] = useState("");
  const [aDesig, setADesig] = useState("");
  const [aCity, setACity] = useState("");
  const [aChapter, setAChapter] = useState("");
  const [aHigher, setAHigher] = useState("");
  const [aMentor, setAMentor] = useState(false);
  const [aReferral, setAReferral] = useState(false);

  // Forms: Events & RSVPs
  const [evTitle, setEvTitle] = useState("");
  const [evType, setEvType] = useState("ANNUAL_MEET");
  const [evDate, setEvDate] = useState(new Date().toISOString().slice(0, 10));
  const [evLoc, setEvLoc] = useState("");
  const [evChapter, setEvChapter] = useState("");
  const [evSpeaker, setEvSpeaker] = useState<number | "">("");
  const [rsvpAlumByEv, setRsvpAlumByEv] = useState<Record<number, number | "">>({});

  // Forms: Contributions
  const [cAlumId, setCAlumId] = useState<number | "">("");
  const [cType, setCType] = useState("FINANCIAL_ENDOWMENT");
  const [cTitle, setCTitle] = useState("");
  const [cAmt, setCAmt] = useState(25000);
  const [cRemarks, setCRemarks] = useState("");

  const loadAll = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [userMe, anaRes, regRes, profRes, evRes, cRes, svRes] = await Promise.all([
        api.me(),
        api.getAlumniAnalytics().catch(() => null),
        api.listRegulations(1, 100).catch(() => ({ items: [] })),
        api.listAlumniProfiles(searchQuery || undefined).catch(() => []),
        api.listAlumniEvents().catch(() => []),
        api.listAlumniContributions().catch(() => []),
        api.listAlumniObeSurveys().catch(() => []),
      ]);
      setMe(userMe);
      setAnalytics(anaRes);
      setRegulations(Array.isArray(regRes?.items) ? regRes.items : Array.isArray(regRes) ? regRes : []);
      setProfiles(Array.isArray(profRes) ? profRes : []);
      setEvents(Array.isArray(evRes) ? evRes : []);
      setContributions(Array.isArray(cRes) ? cRes : []);
      setObeSurveys(Array.isArray(svRes) ? svRes : []);
    } catch (err: any) {
      setError(err?.message || "Failed to load Alumni & Outreach Hub");
    } finally {
      setLoading(false);
    }
  }, [searchQuery]);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  const perms: string[] = me?.permissions || ["*"];
  const hasPerm = (k: string) =>
    perms.includes("*") || perms.includes(k) || perms.includes(`${k.split(".")[0]}.*`);

  const canManage =
    hasPerm("alumni.manage") || hasPerm("alumni.directory.manage") || hasPerm("alumni.events.manage");
  const isSchoolMode = me?.institution_config?.institution_type === "SCHOOL_K12";

  if (loading && !me) {
    return (
      <div className="p-8 text-slate-700 animate-pulse text-sm font-medium">
        Loading Alumni Network &amp; Outreach...
      </div>
    );
  }

  return (
    <div className="p-6 md:p-8 max-w-7xl mx-auto space-y-6">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4 border-b border-slate-200 pb-6">
        <div>
          <span className="px-2.5 py-1 rounded-full text-[10px] font-extrabold tracking-widest uppercase bg-[#423A8E]/10 text-[#423A8E] border border-[#423A8E]/30">
            {isSchoolMode ? "OLD SCHOLARS ASSOCIATION & HERITAGE NETWORK" : "ALUMNI ASSOCIATION (NAAC 5.4) & OBE SURVEY LINK"}
          </span>
          <h1 className="text-2xl md:text-3xl font-extrabold text-[#1e2432] mt-2 flex items-center gap-2">
            <span>🎓</span> Alumni Network &amp; Outreach
          </h1>
          <p className="text-xs text-slate-500 mt-1 max-w-2xl">
            {isSchoolMode
              ? "Manage Old Scholars directory, Heritage Day reunions, career mentorship talks, and endowments."
              : "Sync graduated batches, coordinate global chapters & career talks, record endowments for NAAC Metric 5.4, and dispatch Alumni OBE Indirect Surveys."}
          </p>
        </div>

        <button
          onClick={() => api.downloadNaacMetric54Excel()}
          className="px-4 py-2.5 rounded-xl text-xs font-extrabold bg-[#198754] hover:bg-[#157347] text-white shadow-lg shadow-emerald-600/20"
        >
          📊 Export NAAC 5.4 (.xlsx)
        </button>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-2 md:grid-cols-6 gap-3">
        <div className="glass-panel p-4 rounded-2xl border border-slate-200 ">
          <span className="text-[10px] font-bold uppercase text-slate-500">Verified Alumni</span>
          <p className="text-xl font-black text-[#1e2432] mt-1">{analytics?.verified_alumni ?? 0}</p>
        </div>
        <div className="glass-panel p-4 rounded-2xl border border-slate-200 ">
          <span className="text-[10px] font-bold uppercase text-slate-500">Mentor Volunteers</span>
          <p className="text-xl font-black text-[#423A8E] mt-1">{analytics?.mentor_volunteers ?? 0}</p>
        </div>
        <div className="glass-panel p-4 rounded-2xl border border-slate-200 ">
          <span className="text-[10px] font-bold uppercase text-slate-500">Job Referrals Open</span>
          <p className="text-xl font-black text-[#008e90] mt-1">{analytics?.referral_volunteers ?? 0}</p>
        </div>
        <div className="glass-panel p-4 rounded-2xl border border-slate-200 ">
          <span className="text-[10px] font-bold uppercase text-slate-500">Chapters / Events</span>
          <p className="text-xl font-black text-[#423A8E] mt-1">
            {analytics?.total_chapters ?? 0} / {analytics?.upcoming_events ?? 0}
          </p>
        </div>
        <div className="glass-panel p-4 rounded-2xl border border-slate-200 ">
          <span className="text-[10px] font-bold uppercase text-slate-500">Endowments</span>
          <p className="text-lg font-black text-[#198754] mt-1">
            ₹ {Number(analytics?.total_endowment_amount || 0).toLocaleString("en-IN")}
          </p>
        </div>
        <div className="glass-panel p-4 rounded-2xl border border-slate-200 ">
          <span className="text-[10px] font-bold uppercase text-slate-500">OBE Surveys</span>
          <p className="text-xl font-black text-amber-700 mt-1">{analytics?.alumni_surveys_count ?? 0}</p>
        </div>
      </div>

      {/* Tabs */}
      <div className="flex border-b border-slate-200 space-x-2 overflow-x-auto">
        <button onClick={() => setActiveTab("directory")} className={`pb-3 px-4 text-sm font-bold border-b-2 whitespace-nowrap ${activeTab === "directory" ? "border-[#423A8E] text-[#423A8E]" : "border-transparent text-slate-500 hover:text-[#1e2432]"}`}>
          👥 Alumni Directory &amp; Cohort Sync ({profiles.length})
        </button>
        <button onClick={() => setActiveTab("events")} className={`pb-3 px-4 text-sm font-bold border-b-2 whitespace-nowrap ${activeTab === "events" ? "border-[#423A8E] text-[#423A8E]" : "border-transparent text-slate-500 hover:text-[#1e2432]"}`}>
          📅 Events &amp; Talks ({events.length})
        </button>
        <button onClick={() => setActiveTab("contributions")} className={`pb-3 px-4 text-sm font-bold border-b-2 whitespace-nowrap ${activeTab === "contributions" ? "border-[#423A8E] text-[#423A8E]" : "border-transparent text-slate-500 hover:text-[#1e2432]"}`}>
          💝 Endowments &amp; Contributions ({contributions.length})
        </button>
        <button onClick={() => setActiveTab("surveys")} className={`pb-3 px-4 text-sm font-bold border-b-2 whitespace-nowrap ${activeTab === "surveys" ? "border-[#423A8E] text-[#423A8E]" : "border-transparent text-slate-500 hover:text-[#1e2432]"}`}>
          📊 Alumni OBE Surveys ({obeSurveys.length})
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

      {/* TAB 1: DIRECTORY & COHORT MIGRATION */}
      {activeTab === "directory" && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          {canManage && (
            <div className="lg:col-span-4 space-y-4">
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  if (!migRegId) return;
                  try {
                    const r = await api.migrateAlumniCohort({
                      regulation_id: Number(migRegId),
                      graduation_year: Number(migYear),
                      chapter: migChapter || undefined,
                    });
                    setToast(`✓ Migrated ${r.migrated_count} graduates (${r.skipped_existing_count} already in directory)`);
                    await loadAll();
                  } catch (err: any) { alert(err?.message || "Migration failed"); }
                }}
                className="glass-panel p-5 rounded-3xl border border-slate-200 space-y-3 text-xs"
              >
                <h3 className="text-sm font-extrabold text-[#1e2432]">🚀 Sync Graduated Cohort</h3>
                <select required value={migRegId} onChange={(e) => setMigRegId(Number(e.target.value))} className="w-full px-3 py-2 rounded-xl bg-slate-50 border border-slate-300 text-[#1e2432]">
                  <option value="">Select Cohort / Regulation...</option>
                  {regulations.map((r) => <option key={r.id} value={r.id}>{r.code} ({r.year})</option>)}
                </select>
                <div className="grid grid-cols-2 gap-2">
                  <input required type="number" min={1950} max={2050} value={migYear} onChange={(e) => setMigYear(Number(e.target.value))} placeholder="Grad Year" className="px-3 py-2 rounded-xl bg-slate-50 border border-slate-300 text-[#1e2432]" />
                  <input placeholder="Chapter (e.g. Chennai)" value={migChapter} onChange={(e) => setMigChapter(e.target.value)} className="px-3 py-2 rounded-xl bg-slate-50 border border-slate-300 text-[#1e2432]" />
                </div>
                <button type="submit" className="w-full py-2 rounded-xl bg-[#198754] text-white font-bold">Migrate Graduated Cohort</button>
              </form>

              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  try {
                    await api.createAlumniProfile({
                      full_name: aName, roll_no: aRoll || null, graduation_year: Number(aYear),
                      program_or_grade: aProg || null, current_company: aCompany || null,
                      designation: aDesig || null, city: aCity || null, chapter: aChapter || null,
                      higher_studies: aHigher || null, is_mentor_volunteer: aMentor, referral_open: aReferral,
                    });
                    setAName(""); setARoll(""); setACompany(""); setADesig("");
                    setToast("✓ Added Alumnus Profile"); await loadAll();
                  } catch (err: any) { alert(err?.message || "Failed"); }
                }}
                className="glass-panel p-5 rounded-3xl border border-slate-200 space-y-2.5 text-xs"
              >
                <h3 className="text-sm font-extrabold text-[#1e2432]">+ Add Alumnus Manually</h3>
                <div className="grid grid-cols-3 gap-2">
                  <input required placeholder="Full Name *" value={aName} onChange={(e) => setAName(e.target.value)} className="col-span-2 px-2.5 py-2 rounded-xl bg-slate-50 border border-slate-300 text-[#1e2432]" />
                  <input required type="number" min={1950} max={2050} value={aYear} onChange={(e) => setAYear(Number(e.target.value))} placeholder="Year" className="px-2.5 py-2 rounded-xl bg-slate-50 border border-slate-300 text-[#1e2432]" />
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <input placeholder="Roll / Reg No" value={aRoll} onChange={(e) => setARoll(e.target.value)} className="px-2.5 py-2 rounded-xl bg-slate-50 border border-slate-300 text-[#1e2432]" />
                  <input placeholder="Program / Class" value={aProg} onChange={(e) => setAProg(e.target.value)} className="px-2.5 py-2 rounded-xl bg-slate-50 border border-slate-300 text-[#1e2432]" />
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <input placeholder="Current Company" value={aCompany} onChange={(e) => setACompany(e.target.value)} className="px-2.5 py-2 rounded-xl bg-slate-50 border border-slate-300 text-[#1e2432]" />
                  <input placeholder="Designation" value={aDesig} onChange={(e) => setADesig(e.target.value)} className="px-2.5 py-2 rounded-xl bg-slate-50 border border-slate-300 text-[#1e2432]" />
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <input placeholder="City" value={aCity} onChange={(e) => setACity(e.target.value)} className="px-2.5 py-2 rounded-xl bg-slate-50 border border-slate-300 text-[#1e2432]" />
                  <input placeholder="Chapter" value={aChapter} onChange={(e) => setAChapter(e.target.value)} className="px-2.5 py-2 rounded-xl bg-slate-50 border border-slate-300 text-[#1e2432]" />
                </div>
                <input placeholder="Higher Studies (e.g. MS TU Munich)" value={aHigher} onChange={(e) => setAHigher(e.target.value)} className="w-full px-2.5 py-2 rounded-xl bg-slate-50 border border-slate-300 text-[#1e2432]" />
                <div className="flex gap-4 text-slate-700 py-1">
                  <label className="flex items-center gap-1.5"><input type="checkbox" checked={aMentor} onChange={(e) => setAMentor(e.target.checked)} /> Mentor Volunteer</label>
                  <label className="flex items-center gap-1.5"><input type="checkbox" checked={aReferral} onChange={(e) => setAReferral(e.target.checked)} /> Referral Open</label>
                </div>
                <button type="submit" className="w-full py-2 rounded-xl bg-[#423A8E] text-white font-bold">Add Alumnus</button>
              </form>
            </div>
          )}

          <div className={`${canManage ? "lg:col-span-8" : "lg:col-span-12"} space-y-4 text-xs`}>
            <input
              placeholder="Search alumni by name, company, city, or roll number..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full px-4 py-2.5 rounded-2xl bg-slate-50 border border-slate-200 text-[#1e2432]"
            />
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {profiles.map((p) => (
                <div key={p.id} className="glass-panel p-4 rounded-2xl border border-slate-200 space-y-1.5">
                  <div className="flex items-start justify-between">
                    <div>
                      <span className="px-2 py-0.5 rounded bg-[#423A8E]/10 text-[#423A8E] font-bold text-[10px] mr-1.5">Class of {p.graduation_year}</span>
                      {p.chapter && <span className="px-2 py-0.5 rounded bg-slate-100 text-slate-700 text-[10px] font-bold">{p.chapter}</span>}
                      <h4 className="text-sm font-extrabold text-[#1e2432] mt-1">{p.full_name} {p.roll_no ? `(${p.roll_no})` : ""}</h4>
                      <p className="text-slate-500">
                        {p.designation ? `${p.designation} @ ` : ""}{p.current_company || p.program_or_grade || "Verified Graduate"}
                        {p.city ? ` • ${p.city}` : ""}
                      </p>
                      {p.higher_studies && <p className="text-[#008e90] text-[11px]">Higher Ed: {p.higher_studies}</p>}
                    </div>
                    {canManage && (
                      <button onClick={async () => { await api.deleteAlumniProfile(p.id); await loadAll(); }} className="text-[#DC3545] font-bold">🗑</button>
                    )}
                  </div>
                  <div className="flex flex-wrap gap-1.5 pt-1">
                    {p.is_mentor_volunteer && <span className="px-2 py-0.5 rounded bg-[#198754]/10 text-[#198754] text-[10px] font-bold">Mentor Volunteer</span>}
                    {p.referral_open && <span className="px-2 py-0.5 rounded bg-amber-500/20 text-amber-700 text-[10px] font-bold">Referrals Open</span>}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: EVENTS & RSVPS */}
      {activeTab === "events" && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 text-xs">
          {canManage && (
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                await api.createAlumniEvent({
                  title: evTitle, event_type: evType, event_date: evDate,
                  location_or_link: evLoc, chapter: evChapter || null,
                  speaker_alumni_id: evSpeaker ? Number(evSpeaker) : null,
                });
                setEvTitle(""); setEvLoc(""); setToast("✓ Scheduled Alumni Event"); await loadAll();
              }}
              className="lg:col-span-4 glass-panel p-5 rounded-3xl border border-slate-200 space-y-3 h-fit"
            >
              <h3 className="text-sm font-extrabold text-[#1e2432]">+ Schedule Alumni Event / Talk</h3>
              <input required placeholder="Event Title *" value={evTitle} onChange={(e) => setEvTitle(e.target.value)} className="w-full px-3 py-2 rounded-xl bg-slate-50 border border-slate-300 text-[#1e2432]" />
              <div className="grid grid-cols-2 gap-2">
                <select value={evType} onChange={(e) => setEvType(e.target.value)} className="px-2.5 py-2 rounded-xl bg-slate-50 border border-slate-300 text-[#1e2432]">
                  <option value="ANNUAL_MEET">Annual Reunion</option>
                  <option value="HERITAGE_DAY">Heritage Day</option>
                  <option value="CAREER_TALK">Career Talk</option>
                  <option value="WEBINAR">Webinar</option>
                  <option value="CHAPTER_MEET">Chapter Meet</option>
                  <option value="JOB_REFERRAL_DRIVE">Referral Drive</option>
                </select>
                <input required type="date" value={evDate} onChange={(e) => setEvDate(e.target.value)} className="px-2.5 py-2 rounded-xl bg-slate-50 border border-slate-300 text-[#1e2432]" />
              </div>
              <input required placeholder="Venue or Meeting URL *" value={evLoc} onChange={(e) => setEvLoc(e.target.value)} className="w-full px-3 py-2 rounded-xl bg-slate-50 border border-slate-300 text-[#1e2432]" />
              <div className="grid grid-cols-2 gap-2">
                <input placeholder="Chapter (Optional)" value={evChapter} onChange={(e) => setEvChapter(e.target.value)} className="px-2.5 py-2 rounded-xl bg-slate-50 border border-slate-300 text-[#1e2432]" />
                <select value={evSpeaker} onChange={(e) => setEvSpeaker(e.target.value ? Number(e.target.value) : "")} className="px-2.5 py-2 rounded-xl bg-slate-50 border border-slate-300 text-[#1e2432]">
                  <option value="">Speaker (Optional)...</option>
                  {profiles.map((p) => <option key={p.id} value={p.id}>{p.full_name} ({p.graduation_year})</option>)}
                </select>
              </div>
              <button type="submit" className="w-full py-2.5 rounded-xl bg-[#423A8E] text-white font-bold">Publish Event</button>
            </form>
          )}

          <div className={`${canManage ? "lg:col-span-8" : "lg:col-span-12"} space-y-3`}>
            {events.map((ev) => (
              <div key={ev.id} className="glass-panel p-5 rounded-3xl border border-slate-200 space-y-3">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <span className="px-2 py-0.5 rounded bg-[#423A8E]/10 text-[#423A8E] font-bold text-[10px] mr-2">{ev.event_type}</span>
                    <span className="text-[#198754] font-bold">{ev.event_date}</span>
                    <h4 className="text-base font-extrabold text-[#1e2432] mt-1">{ev.title}</h4>
                    <p className="text-slate-500">Venue: {ev.location_or_link} {ev.speaker_name ? `• Speaker: ${ev.speaker_name}` : ""} • RSVPs: {ev.rsvp_count}</p>
                  </div>
                  {canManage && (
                    <button onClick={async () => { await api.deleteAlumniEvent(ev.id); await loadAll(); }} className="text-[#DC3545] font-bold">🗑</button>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-slate-200">
                  <select
                    value={rsvpAlumByEv[ev.id] || ""}
                    onChange={(e) => setRsvpAlumByEv({ ...rsvpAlumByEv, [ev.id]: Number(e.target.value) })}
                    className="px-3 py-1.5 rounded-xl bg-slate-50 border border-slate-300 text-[#1e2432]"
                  >
                    <option value="">Record Alumnus RSVP...</option>
                    {profiles.map((p) => <option key={p.id} value={p.id}>{p.full_name} ({p.graduation_year})</option>)}
                  </select>
                  <button
                    onClick={async () => {
                      const aId = rsvpAlumByEv[ev.id];
                      if (!aId) return;
                      await api.rsvpAlumniEvent(ev.id, { alumni_id: Number(aId), rsvp_status: "GOING" });
                      setToast("✓ RSVP Confirmed"); await loadAll();
                    }}
                    className="px-3 py-1.5 rounded-xl bg-[#198754] text-white font-bold"
                  >
                    ✓ Mark Going
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* TAB 3: CONTRIBUTIONS */}
      {activeTab === "contributions" && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 text-xs">
          {canManage && (
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                if (!cAlumId) return;
                await api.createAlumniContribution({
                  alumni_id: Number(cAlumId), contribution_type: cType,
                  title: cTitle, amount_value: Number(cAmt), remarks: cRemarks || null,
                });
                setCTitle(""); setCRemarks(""); setToast("✓ Recorded Contribution"); await loadAll();
              }}
              className="lg:col-span-4 glass-panel p-5 rounded-3xl border border-slate-200 space-y-3 h-fit"
            >
              <h3 className="text-sm font-extrabold text-[#1e2432]">+ Log Endowment / Contribution</h3>
              <select required value={cAlumId} onChange={(e) => setCAlumId(Number(e.target.value))} className="w-full px-3 py-2 rounded-xl bg-slate-50 border border-slate-300 text-[#1e2432]">
                <option value="">Select Alumnus Contributor...</option>
                {profiles.map((p) => <option key={p.id} value={p.id}>{p.full_name} ({p.graduation_year})</option>)}
              </select>
              <select value={cType} onChange={(e) => setCType(e.target.value)} className="w-full px-3 py-2 rounded-xl bg-slate-50 border border-slate-300 text-[#1e2432]">
                <option value="FINANCIAL_ENDOWMENT">Financial Endowment</option>
                <option value="SCHOLARSHIP_FUND">Scholarship Fund</option>
                <option value="BOOKS_EQUIPMENT">Books / Lab Equipment</option>
                <option value="GUEST_LECTURE">Guest Lecture (In-Kind)</option>
                <option value="INTERNSHIP_REFERRAL">Internship / Placement Support</option>
              </select>
              <input required placeholder="Contribution Title *" value={cTitle} onChange={(e) => setCTitle(e.target.value)} className="w-full px-3 py-2 rounded-xl bg-slate-50 border border-slate-300 text-[#1e2432]" />
              <input required type="number" min={0} value={cAmt} onChange={(e) => setCAmt(Number(e.target.value))} placeholder="Monetary Value (₹)" className="w-full px-3 py-2 rounded-xl bg-slate-50 border border-slate-300 text-[#1e2432]" />
              <input placeholder="Audit Remarks" value={cRemarks} onChange={(e) => setCRemarks(e.target.value)} className="w-full px-3 py-2 rounded-xl bg-slate-50 border border-slate-300 text-[#1e2432]" />
              <button type="submit" className="w-full py-2.5 rounded-xl bg-[#423A8E] text-white font-bold">Record Contribution</button>
            </form>
          )}

          <div className={`${canManage ? "lg:col-span-8" : "lg:col-span-12"} space-y-2.5`}>
            {contributions.map((c) => (
              <div key={c.id} className="glass-panel p-4 rounded-2xl border border-slate-200 flex items-center justify-between">
                <div>
                  <span className="px-2 py-0.5 rounded bg-[#198754]/10 text-[#198754] font-bold text-[10px] mr-2">{c.contribution_type}</span>
                  <span className="text-slate-500">{c.contribution_date}</span>
                  <h4 className="text-sm font-extrabold text-[#1e2432] mt-0.5">{c.title}</h4>
                  <p className="text-slate-500">Donor: {c.alumni_name} (Batch {c.graduation_year}) • Value: <strong className="text-[#198754]">₹ {Number(c.amount_value).toLocaleString("en-IN")}</strong></p>
                </div>
                {canManage && (
                  <button onClick={async () => { await api.deleteAlumniContribution(c.id); await loadAll(); }} className="text-[#DC3545] font-bold">🗑</button>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {/* TAB 4: ALUMNI OBE INDIRECT SURVEYS */}
      {activeTab === "surveys" && (
        <div className="glass-panel p-6 rounded-3xl border border-slate-200 space-y-4 text-xs">
          <div className="flex items-center justify-between">
            <div>
              <h3 className="text-base font-extrabold text-[#1e2432]">OBE Alumni Indirect Surveys</h3>
              <p className="text-slate-500">Surveys created with kind <code className="text-[#423A8E]">ALUMNI</code> under Indirect Surveys appear here for instant distribution to graduated batches.</p>
            </div>
            <Link href="/surveys" className="px-4 py-2 rounded-xl bg-[#423A8E] text-white font-bold">
              Manage OBE Surveys ➔
            </Link>
          </div>

          {obeSurveys.length === 0 ? (
            <p className="text-slate-500 py-8 text-center">No Alumni OBE surveys created yet. Create an ALUMNI survey in Indirect Surveys to link it automatically.</p>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {obeSurveys.map((sv) => (
                <div key={sv.id} className="p-4 rounded-2xl bg-slate-50 border border-slate-200 flex items-center justify-between">
                  <div>
                    <h4 className="text-sm font-extrabold text-[#1e2432]">{sv.title}</h4>
                    <p className="text-slate-500">Status: {sv.status} • Responses Collected: <strong className="text-[#198754]">{sv.response_count}</strong></p>
                  </div>
                  <Link href={sv.fill_path} className="px-3 py-1.5 rounded-xl bg-[#00CCCD]/15 text-[#008e90] font-bold">
                    Open Form ➔
                  </Link>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}

