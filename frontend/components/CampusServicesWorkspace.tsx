"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { api } from "@/lib/api";

export function CampusServicesWorkspace({ section = "all" }: { section?: "all" | "hostel" | "transport" }) {
  const [me, setMe] = useState<any>(null);
  const [activeTab, setActiveTab] = useState<"hostel" | "gatepass" | "transport" | "myservices">(
    section === "transport" ? "transport" : "hostel"
  );
  const tabInitRef = useRef(false);

  const [loading, setLoading] = useState(true);
  const [toast, setToast] = useState("");
  const [error, setError] = useState<string | null>(null);

  const [analytics, setAnalytics] = useState<any>(null);
  const [students, setStudents] = useState<any[]>([]);

  // Hostel state
  const [buildings, setBuildings] = useState<any[]>([]);
  const [hostelAllocs, setHostelAllocs] = useState<any[]>([]);
  const [gatepasses, setGatepasses] = useState<any[]>([]);
  const [gpFilter, setGpFilter] = useState("PENDING");

  // Transport state
  const [vehicles, setVehicles] = useState<any[]>([]);
  const [routes, setRoutes] = useState<any[]>([]);
  const [transportAllocs, setTransportAllocs] = useState<any[]>([]);

  // Self-service state
  const [myServices, setMyServices] = useState<any>(null);

  // Forms: Hostel Block & Room & Alloc
  const [bCode, setBCode] = useState("");
  const [bName, setBName] = useState("");
  const [bGender, setBGender] = useState("BOYS");
  const [bWarden, setBWarden] = useState("");
  const [bPhone, setBPhone] = useState("");

  const [rmBuildingId, setRmBuildingId] = useState<number | "">("");
  const [rmNumber, setRmNumber] = useState("");
  const [rmType, setRmType] = useState("NON_AC_4SHARING");
  const [rmCap, setRmCap] = useState(4);
  const [rmFee, setRmFee] = useState(5500);

  const [alStuId, setAlStuId] = useState<number | "">("");
  const [alRoomId, setAlRoomId] = useState<number | "">("");
  const [alBed, setAlBed] = useState("");
  const [alMess, setAlMess] = useState("VEG");

  // Forms: Transport Vehicle, Route, Stop, Alloc
  const [vNo, setVNo] = useState("");
  const [vBusCode, setVBusCode] = useState("");
  const [vType, setVType] = useState("SCHOOL_BUS");
  const [vCap, setVCap] = useState(45);
  const [vDriver, setVDriver] = useState("");
  const [vPhone, setVPhone] = useState("");
  const [vInsExp, setVInsExp] = useState("");

  const [rCode, setRCode] = useState("");
  const [rName, setRName] = useState("");
  const [rVehId, setRVehId] = useState<number | "">("");
  const [rStart, setRStart] = useState("");
  const [rEnd, setREnd] = useState("Main Campus");
  const [rFee, setRFee] = useState(9000);

  const [stRouteId, setStRouteId] = useState<number | "">("");
  const [stOrder, setStOrder] = useState(1);
  const [stName, setStName] = useState("");
  const [stPick, setStPick] = useState("07:30 AM");
  const [stDrop, setStDrop] = useState("04:15 PM");

  const [trStuId, setTrStuId] = useState<number | "">("");
  const [trRouteId, setTrRouteId] = useState<number | "">("");
  const [trStopId, setTrStopId] = useState<number | "">("");
  const [trGuardian, setTrGuardian] = useState("");

  // Gatepass request form
  const [gpStuId, setGpStuId] = useState<number | "">("");
  const [gpType, setGpType] = useState("HOME_WEEKEND");
  const [gpDep, setGpDep] = useState(new Date().toISOString().slice(0, 16));
  const [gpRet, setGpRet] = useState(new Date(Date.now() + 86400000).toISOString().slice(0, 16));
  const [gpDest, setGpDest] = useState("");
  const [gpReason, setGpReason] = useState("");
  const [gpContact, setGpContact] = useState("");

  const loadAll = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const userMe = await api.me();
      setMe(userMe);

      const perms: string[] = userMe.permissions || ["*"];
      const hasP = (k: string) =>
        perms.includes("*") || perms.includes(k) || perms.includes(`${k.split(".")[0]}.*`);

      const canHostel = hasP("campus.hostel.manage");
      const canTransport = hasP("campus.transport.manage");
      const isSchool = userMe.institution_config?.institution_type === "SCHOOL_K12";

      if (!tabInitRef.current) {
        tabInitRef.current = true;
        if (section === "hostel") {
          setActiveTab(canHostel ? "hostel" : "myservices");
        } else if (section === "transport") {
          setActiveTab(canTransport ? "transport" : "myservices");
        } else if (!canHostel && !canTransport) {
          setActiveTab("myservices");
        } else if (isSchool && canTransport) {
          setActiveTab("transport");
        } else if (!canHostel && canTransport) {
          setActiveTab("transport");
        } else {
          setActiveTab("hostel");
        }
      }

      const [anaRes, rtRes, myRes] = await Promise.all([
        api.getCampusServicesAnalytics().catch(() => null),
        api.listTransportRoutes().catch(() => []),
        api.getMyCampusServices().catch(() => null),
      ]);
      setAnalytics(anaRes);
      const rts = Array.isArray(rtRes) ? rtRes : [];
      setRoutes(rts);
      setMyServices(myRes);

      if (canHostel || canTransport) {
        const stuRes = await api.listStudents().catch(() => []);
        setStudents(Array.isArray(stuRes) ? stuRes : []);
      }

      if (canHostel) {
        const [bRes, haRes, gpRes] = await Promise.all([
          api.listHostelBuildings().catch(() => []),
          api.listHostelAllocations("ACTIVE").catch(() => []),
          api.listHostelGatepasses(gpFilter).catch(() => []),
        ]);
        const bList = Array.isArray(bRes) ? bRes : [];
        setBuildings(bList);
        if (!rmBuildingId && bList.length > 0) setRmBuildingId(bList[0].id);
        setHostelAllocs(Array.isArray(haRes) ? haRes : []);
        setGatepasses(Array.isArray(gpRes) ? gpRes : []);
      }

      if (canTransport) {
        const [vRes, taRes] = await Promise.all([
          api.listTransportVehicles().catch(() => []),
          api.listTransportAllocations().catch(() => []),
        ]);
        setVehicles(Array.isArray(vRes) ? vRes : []);
        setTransportAllocs(Array.isArray(taRes) ? taRes : []);
      }
    } catch (err: any) {
      setError(err?.message || "Failed to load Campus Services");
    } finally {
      setLoading(false);
    }
  }, [gpFilter, rmBuildingId]);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  const perms: string[] = me?.permissions || ["*"];
  const hasPerm = (k: string) =>
    perms.includes("*") || perms.includes(k) || perms.includes(`${k.split(".")[0]}.*`);

  const canHostel = hasPerm("campus.hostel.manage");
  const canTransport = hasPerm("campus.transport.manage");
  const showHostelSection = section !== "transport";
  const showTransportSection = section !== "hostel";
  const isSchoolMode = me?.institution_config?.institution_type === "SCHOOL_K12";

  if (loading && !me) {
    return (
      <div className="p-8 text-slate-700 animate-pulse text-sm font-medium">
        Loading Hostel, Transport &amp; Campus Services...
      </div>
    );
  }

  const allRooms = buildings.flatMap((b) =>
    (b.rooms || []).map((r: any) => ({ ...r, building_name: b.name }))
  );
  const selectedRouteObj = routes.find((r) => r.id === Number(trRouteId));

  return (
    <div className="p-6 md:p-8 max-w-7xl mx-auto space-y-6">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4 border-b border-slate-200 pb-6">
        <div>
          <span className="px-2.5 py-1 rounded-full text-[10px] font-extrabold tracking-widest uppercase bg-[#423A8E]/10 text-[#423A8E] border border-[#423A8E]/30">
            {section === "hostel"
              ? "RESIDENTIAL HOSTEL BLOCKS & WARDEN GATEPASSES"
              : section === "transport"
                ? "CAMPUS FLEET, BUS ROUTES & STUDENT PICKUP"
                : isSchoolMode
                  ? "SCHOOL BUS FLEET & RESIDENTIAL BOARDING"
                  : "HOSTEL BLOCKS, GATEPASSES & SHUTTLES"}
          </span>
          <h1 className="text-2xl md:text-3xl font-extrabold text-[#1e2432] mt-2 flex items-center gap-2">
            <span>{section === "hostel" ? "🏨" : "🚌"}</span>{" "}
            {section === "hostel"
              ? "Hostel & Gatepass Management"
              : section === "transport"
                ? "Transport Fleet & Bus Routes"
                : "Hostel, Transport & Campus Services"}
          </h1>
          <p className="text-xs text-slate-500 mt-1 max-w-2xl">
            {section === "hostel"
              ? "Manage hostel blocks, room capacities, bed allocations, mess plans, and warden gatepass approvals."
              : section === "transport"
                ? "Manage fleet buses, insurance/FC expiry alerts, route stops, timings, and student bus passes."
                : isSchoolMode
                  ? "Manage school bus routes, morning/evening stops, vehicle insurance/FC expiry alerts, Guardian Pickup authorizations, and boarding hostels."
                  : "Manage hostel buildings, room capacities, mess plans, warden gatepass approvals, and campus bus/shuttle routes."}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {section !== "transport" && (
            <Link
              href="/transport"
              className="px-3.5 py-2 rounded-xl text-xs font-bold bg-white border border-slate-300 text-[#423A8E] hover:border-[#423A8E] shadow-xs"
            >
              🚌 Go to Transport &amp; Routes →
            </Link>
          )}
          {section !== "hostel" && (
            <Link
              href="/hostel"
              className="px-3.5 py-2 rounded-xl text-xs font-bold bg-white border border-slate-300 text-[#423A8E] hover:border-[#423A8E] shadow-xs"
            >
              🏨 Go to Hostel Management →
            </Link>
          )}
        </div>
      </div>

      {/* KPI Strip */}
      {analytics?.scope === "ORG" ? (
        <div className="grid grid-cols-2 md:grid-cols-6 gap-3">
          <div className="glass-panel p-4 rounded-2xl border border-slate-200 ">
            <span className="text-[10px] font-bold uppercase text-slate-500">Hostel Beds</span>
            <p className="text-xl font-black text-[#1e2432] mt-1">
              {analytics.occupied_beds ?? 0} / {analytics.total_beds ?? 0}
            </p>
          </div>
          <div className="glass-panel p-4 rounded-2xl border border-slate-200 ">
            <span className="text-[10px] font-bold uppercase text-slate-500">Occupancy</span>
            <p className="text-xl font-black text-[#423A8E] mt-1">{analytics.occupancy_pct ?? 0}%</p>
          </div>
          <div className="glass-panel p-4 rounded-2xl border border-slate-200 ">
            <span className="text-[10px] font-bold uppercase text-slate-500">Pending Gatepasses</span>
            <p className="text-xl font-black text-amber-700 mt-1">{analytics.pending_gatepasses ?? 0}</p>
          </div>
          <div className="glass-panel p-4 rounded-2xl border border-slate-200 ">
            <span className="text-[10px] font-bold uppercase text-slate-500">Buses &amp; Routes</span>
            <p className="text-xl font-black text-[#198754] mt-1">
              {analytics.total_vehicles ?? 0} / {analytics.total_routes ?? 0}
            </p>
          </div>
          <div className="glass-panel p-4 rounded-2xl border border-slate-200 ">
            <span className="text-[10px] font-bold uppercase text-slate-500">Bus Riders</span>
            <p className="text-xl font-black text-[#008e90] mt-1">{analytics.active_riders ?? 0}</p>
          </div>
          <div className="glass-panel p-4 rounded-2xl border border-slate-200 ">
            <span className="text-[10px] font-bold uppercase text-slate-500">FC / Ins Alerts</span>
            <p className={`text-xl font-black mt-1 ${(analytics.expiring_vehicles_30d ?? 0) > 0 ? "text-[#DC3545]" : "text-slate-700"}`}>
              {analytics.expiring_vehicles_30d ?? 0}
            </p>
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-2 gap-3">
          <div className="glass-panel p-4 rounded-2xl border border-slate-200 ">
            <span className="text-[10px] font-bold uppercase text-slate-500">Hostel Status</span>
            <p className="text-base font-black text-[#1e2432] mt-1">{analytics?.has_hostel ? "Active Resident" : "Day Scholar / None"}</p>
          </div>
          <div className="glass-panel p-4 rounded-2xl border border-slate-200 ">
            <span className="text-[10px] font-bold uppercase text-slate-500">Transport Status</span>
            <p className="text-base font-black text-[#198754] mt-1">{analytics?.has_transport ? "Bus Seat Assigned" : "Not Enrolled"}</p>
          </div>
        </div>
      )}

      {/* Navigation Tabs */}
      <div className="flex border-b border-slate-200 space-x-2 overflow-x-auto">
        {showHostelSection && canHostel && (
          <button
            onClick={() => setActiveTab("hostel")}
            className={`pb-3 px-4 text-sm font-bold border-b-2 whitespace-nowrap ${
              activeTab === "hostel" ? "border-[#423A8E] text-[#423A8E]" : "border-transparent text-slate-500 hover:text-[#1e2432]"
            }`}
          >
            🏢 Hostel Blocks &amp; Beds ({buildings.length})
          </button>
        )}
        {showHostelSection && canHostel && (
          <button
            onClick={() => setActiveTab("gatepass")}
            className={`pb-3 px-4 text-sm font-bold border-b-2 whitespace-nowrap ${
              activeTab === "gatepass" ? "border-[#423A8E] text-[#423A8E]" : "border-transparent text-slate-500 hover:text-[#1e2432]"
            }`}
          >
            🪪 Warden Gatepasses ({gatepasses.length})
          </button>
        )}
        {showTransportSection && canTransport && (
          <button
            onClick={() => setActiveTab("transport")}
            className={`pb-3 px-4 text-sm font-bold border-b-2 whitespace-nowrap ${
              activeTab === "transport" ? "border-[#423A8E] text-[#423A8E]" : "border-transparent text-slate-500 hover:text-[#1e2432]"
            }`}
          >
            🚌 Transport Fleet &amp; Bus Routes ({routes.length})
          </button>
        )}
        <button
          onClick={() => setActiveTab("myservices")}
          className={`pb-3 px-4 text-sm font-bold border-b-2 whitespace-nowrap ${
            activeTab === "myservices" ? "border-[#423A8E] text-[#423A8E]" : "border-transparent text-slate-500 hover:text-[#1e2432]"
          }`}
        >
          {section === "hostel"
            ? "🙋 My Hostel & Gatepasses"
            : section === "transport"
              ? "🙋 My Bus Pass & Route"
              : "🙋 My Hostel, Bus & Gatepasses"}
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

      {/* TAB 1: HOSTEL BLOCKS & BED ALLOCATION */}
      {activeTab === "hostel" && canHostel && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-7 space-y-4">
            {/* Add Block & Room Quick Forms */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  try {
                    await api.createHostelBuilding({
                      code: bCode, name: bName, gender_type: bGender,
                      warden_name: bWarden || null, warden_phone: bPhone || null,
                    });
                    setBCode(""); setBName(""); setToast("✓ Created Hostel Building");
                    await loadAll();
                  } catch (err: any) { alert(err?.message || "Failed"); }
                }}
                className="glass-panel p-4 rounded-3xl border border-slate-200 space-y-2.5 text-xs"
              >
                <h3 className="text-sm font-extrabold text-[#1e2432]">+ Add Hostel Block</h3>
                <div className="grid grid-cols-3 gap-2">
                  <input required placeholder="Code (BLK-A)" value={bCode} onChange={(e) => setBCode(e.target.value)} className="px-2.5 py-2 rounded-xl bg-slate-50 border border-slate-300 text-[#1e2432] font-mono" />
                  <input required placeholder="Hostel Name" value={bName} onChange={(e) => setBName(e.target.value)} className="col-span-2 px-2.5 py-2 rounded-xl bg-slate-50 border border-slate-300 text-[#1e2432]" />
                </div>
                <div className="grid grid-cols-3 gap-2">
                  <select value={bGender} onChange={(e) => setBGender(e.target.value)} className="px-2 py-2 rounded-xl bg-slate-50 border border-slate-300 text-[#1e2432]">
                    <option value="BOYS">Boys</option>
                    <option value="GIRLS">Girls</option>
                    <option value="CO_ED">Co-Ed / Boarding</option>
                  </select>
                  <input placeholder="Warden Name" value={bWarden} onChange={(e) => setBWarden(e.target.value)} className="px-2.5 py-2 rounded-xl bg-slate-50 border border-slate-300 text-[#1e2432]" />
                  <input placeholder="Warden Phone" value={bPhone} onChange={(e) => setBPhone(e.target.value)} className="px-2.5 py-2 rounded-xl bg-slate-50 border border-slate-300 text-[#1e2432]" />
                </div>
                <button type="submit" className="w-full py-2 rounded-xl bg-[#423A8E] text-white font-bold">Add Hostel Block</button>
              </form>

              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  if (!rmBuildingId) return;
                  try {
                    await api.addHostelRoom(Number(rmBuildingId), {
                      room_number: rmNumber, room_type: rmType, capacity: Number(rmCap), monthly_fee: Number(rmFee),
                    });
                    setRmNumber(""); setToast("✓ Added Hostel Room");
                    await loadAll();
                  } catch (err: any) { alert(err?.message || "Failed"); }
                }}
                className="glass-panel p-4 rounded-3xl border border-slate-200 space-y-2.5 text-xs"
              >
                <h3 className="text-sm font-extrabold text-[#1e2432]">+ Add Room to Block</h3>
                <div className="grid grid-cols-2 gap-2">
                  <select required value={rmBuildingId} onChange={(e) => setRmBuildingId(Number(e.target.value))} className="px-2.5 py-2 rounded-xl bg-slate-50 border border-slate-300 text-[#1e2432]">
                    <option value="">Select Block</option>
                    {buildings.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
                  </select>
                  <input required placeholder="Room No (A-204)" value={rmNumber} onChange={(e) => setRmNumber(e.target.value)} className="px-2.5 py-2 rounded-xl bg-slate-50 border border-slate-300 text-[#1e2432] font-mono" />
                </div>
                <div className="grid grid-cols-3 gap-2">
                  <select value={rmType} onChange={(e) => setRmType(e.target.value)} className="px-2 py-2 rounded-xl bg-slate-50 border border-slate-300 text-[#1e2432]">
                    <option value="NON_AC_4SHARING">4-Share Non-AC</option>
                    <option value="NON_AC_2SHARING">2-Share Non-AC</option>
                    <option value="AC_2SHARING">2-Share AC</option>
                    <option value="SINGLE_AC">Single AC</option>
                  </select>
                  <input required type="number" min={1} max={20} value={rmCap} onChange={(e) => setRmCap(Number(e.target.value))} placeholder="Beds" className="px-2.5 py-2 rounded-xl bg-slate-50 border border-slate-300 text-[#1e2432]" />
                  <input required type="number" min={0} value={rmFee} onChange={(e) => setRmFee(Number(e.target.value))} placeholder="Fee/Mo" className="px-2.5 py-2 rounded-xl bg-slate-50 border border-slate-300 text-[#1e2432]" />
                </div>
                <button type="submit" className="w-full py-2 rounded-xl bg-[#198754] text-white font-bold">Add Room</button>
              </form>
            </div>

            {/* Hostel Blocks & Room Inventory */}
            {buildings.map((b) => (
              <div key={b.id} className="glass-panel p-5 rounded-3xl border border-slate-200 space-y-3">
                <div className="flex items-center justify-between">
                  <div>
                    <span className="text-[10px] font-mono font-bold px-2 py-0.5 rounded bg-[#423A8E]/10 text-[#423A8E] mr-2">{b.code}</span>
                    <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-slate-100 text-slate-700">{b.gender_type}</span>
                    <h4 className="text-base font-extrabold text-[#1e2432] mt-1">{b.name}</h4>
                    <p className="text-[11px] text-slate-500">Warden: {b.warden_name || "Unassigned"} {b.warden_phone ? `• ${b.warden_phone}` : ""}</p>
                  </div>
                  <button
                    onClick={async () => {
                      try { await api.deleteHostelBuilding(b.id); await loadAll(); }
                      catch (err: any) { alert(err?.message); }
                    }}
                    className="text-xs text-[#DC3545] hover:text-[#DC3545] font-bold"
                  >
                    🗑 Delete Block
                  </button>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5 text-xs">
                  {(b.rooms || []).map((r: any) => (
                    <div key={r.id} className="p-3 rounded-2xl bg-slate-50 border border-slate-200 flex flex-col justify-between">
                      <div>
                        <div className="flex items-center justify-between">
                          <span className="font-mono font-bold text-[#1e2432]">{r.room_number}</span>
                          <span className={`text-[10px] font-black px-1.5 py-0.5 rounded ${r.available_beds > 0 ? "bg-[#198754]/10 text-[#198754]" : "bg-[#DC3545]/10 text-[#DC3545]"}`}>
                            {r.occupied_beds}/{r.capacity}
                          </span>
                        </div>
                        <p className="text-[10px] text-slate-500 mt-0.5">{r.room_type} • ₹{r.monthly_fee}/mo</p>
                      </div>
                      <button
                        onClick={async () => {
                          try { await api.deleteHostelRoom(r.id); await loadAll(); }
                          catch (err: any) { alert(err?.message); }
                        }}
                        className="text-[10px] text-[#DC3545] text-right mt-2"
                      >
                        Remove
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            ))}
          </div>

          {/* Right: Bed Allocation & Active Residents */}
          <div className="lg:col-span-5 space-y-4">
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                try {
                  await api.allocateHostelBed({
                    student_id: Number(alStuId), room_id: Number(alRoomId),
                    bed_number: alBed || null, mess_plan: alMess,
                  });
                  setAlBed(""); setToast("✓ Allocated hostel bed");
                  await loadAll();
                } catch (err: any) { alert(err?.message || "Allocation failed"); }
              }}
              className="glass-panel p-5 rounded-3xl border border-slate-200 space-y-3 text-xs"
            >
              <h3 className="text-base font-extrabold text-[#1e2432]">🛏️ Allocate Student Bed</h3>
              <select required value={alStuId} onChange={(e) => setAlStuId(Number(e.target.value))} className="w-full px-3 py-2.5 rounded-xl bg-slate-50 border border-slate-300 text-[#1e2432]">
                <option value="">Select Student...</option>
                {students.map((s) => <option key={s.id} value={s.id}>{s.roll_no} — {s.name}</option>)}
              </select>
              <select required value={alRoomId} onChange={(e) => setAlRoomId(Number(e.target.value))} className="w-full px-3 py-2.5 rounded-xl bg-slate-50 border border-slate-300 text-[#1e2432]">
                <option value="">Select Room...</option>
                {allRooms.map((r) => (
                  <option key={r.id} value={r.id} disabled={r.available_beds === 0}>
                    {r.building_name} • {r.room_number} ({r.available_beds} beds free • ₹{r.monthly_fee}/mo)
                  </option>
                ))}
              </select>
              <div className="grid grid-cols-2 gap-2">
                <input placeholder="Bed Label (e.g. Bed-1)" value={alBed} onChange={(e) => setAlBed(e.target.value)} className="px-3 py-2 rounded-xl bg-slate-50 border border-slate-300 text-[#1e2432]" />
                <select value={alMess} onChange={(e) => setAlMess(e.target.value)} className="px-3 py-2 rounded-xl bg-slate-50 border border-slate-300 text-[#1e2432]">
                  <option value="VEG">Mess: Veg</option>
                  <option value="NON_VEG">Mess: Non-Veg</option>
                  <option value="JAIN">Mess: Jain / Special</option>
                  <option value="NONE">Room Only (No Mess)</option>
                </select>
              </div>
              <button type="submit" className="w-full py-2.5 rounded-xl bg-[#423A8E] hover:bg-[#352e75] text-white font-extrabold">Assign Bed</button>
            </form>

            <div className="glass-panel p-5 rounded-3xl border border-slate-200 space-y-3">
              <h3 className="text-sm font-extrabold text-[#1e2432]">Active Hostellers ({hostelAllocs.length})</h3>
              <div className="space-y-2 max-h-[380px] overflow-y-auto pr-1 text-xs">
                {hostelAllocs.map((a) => (
                  <div key={a.id} className="p-3 rounded-2xl bg-slate-50 border border-slate-200 flex items-center justify-between gap-2">
                    <div>
                      <p className="font-bold text-[#1e2432]">{a.student_name} <span className="font-mono text-[#423A8E]">({a.student_roll_no})</span></p>
                      <p className="text-[11px] text-slate-500">{a.building_name} • Room {a.room_number} ({a.bed_number}) • {a.mess_plan}</p>
                    </div>
                    <button
                      onClick={async () => { await api.vacateHostelBed(a.id); setToast("Vacated hostel bed"); await loadAll(); }}
                      className="px-2.5 py-1 rounded-xl bg-[#DC3545]/10 text-[#DC3545] font-bold"
                    >
                      Vacate
                    </button>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: WARDEN GATEPASSES */}
      {activeTab === "gatepass" && canHostel && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-8 glass-panel p-5 rounded-3xl border border-slate-200 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-extrabold text-[#1e2432]">Student Outing &amp; Home Gatepasses</h3>
              <select value={gpFilter} onChange={(e) => setGpFilter(e.target.value)} className="px-3 py-1.5 rounded-xl bg-slate-50 border border-slate-300 text-xs text-[#1e2432] font-bold">
                <option value="PENDING">Pending Approval</option>
                <option value="APPROVED">Out / Approved</option>
                <option value="RETURNED">Returned</option>
                <option value="REJECTED">Rejected</option>
                <option value="ALL">All</option>
              </select>
            </div>
            <div className="space-y-2.5 text-xs">
              {gatepasses.length === 0 ? (
                <p className="text-slate-500 py-8 text-center">No gatepasses match this filter.</p>
              ) : (
                gatepasses.map((g) => (
                  <div key={g.id} className="p-4 rounded-2xl bg-slate-50 border border-slate-200 flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <p className="font-extrabold text-[#1e2432]">
                        {g.student_name} <span className="font-mono text-[#423A8E]">({g.student_roll_no})</span> • <span className="text-[#008e90]">{g.pass_type}</span>
                      </p>
                      <p className="text-slate-500 mt-1">
                        Destination: <strong className="text-slate-800">{g.destination}</strong> • Return: {g.expected_return_at?.slice(0, 16).replace("T", " ")}
                      </p>
                      <p className="text-[11px] text-slate-500">Reason: {g.reason} {g.guardian_contact ? `• Parent Ph: ${g.guardian_contact}` : ""}</p>
                    </div>
                    <div className="flex items-center gap-2">
                      {g.status === "PENDING" && (
                        <>
                          <button onClick={async () => { await api.reviewHostelGatepass(g.id, { decision: "APPROVED" }); await loadAll(); }} className="px-3 py-1.5 rounded-xl bg-[#198754] text-white font-bold">✓ Approve</button>
                          <button onClick={async () => { await api.reviewHostelGatepass(g.id, { decision: "REJECTED" }); await loadAll(); }} className="px-3 py-1.5 rounded-xl bg-[#DC3545]/10 text-[#DC3545] font-bold">✕ Reject</button>
                        </>
                      )}
                      {g.status === "APPROVED" && (
                        <button onClick={async () => { await api.reviewHostelGatepass(g.id, { decision: "RETURNED" }); await loadAll(); }} className="px-3 py-1.5 rounded-xl bg-[#423A8E] text-white font-bold">🏠 Mark Returned</button>
                      )}
                      {g.status !== "PENDING" && (
                        <span className="px-2.5 py-1 rounded bg-slate-100 text-slate-800 font-bold">{g.status}</span>
                      )}
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>

          <form
            onSubmit={async (e) => {
              e.preventDefault();
              try {
                await api.requestHostelGatepass({
                  student_id: Number(gpStuId), pass_type: gpType,
                  departure_at: new Date(gpDep).toISOString(),
                  expected_return_at: new Date(gpRet).toISOString(),
                  destination: gpDest, reason: gpReason, guardian_contact: gpContact || null,
                });
                setGpDest(""); setGpReason(""); setToast("✓ Gatepass logged");
                await loadAll();
              } catch (err: any) { alert(err?.message || "Failed"); }
            }}
            className="lg:col-span-4 glass-panel p-5 rounded-3xl border border-slate-200 space-y-3 text-xs h-fit"
          >
            <h3 className="text-sm font-extrabold text-[#1e2432]">+ Issue Warden Gatepass</h3>
            <select required value={gpStuId} onChange={(e) => setGpStuId(Number(e.target.value))} className="w-full px-3 py-2 rounded-xl bg-slate-50 border border-slate-300 text-[#1e2432]">
              <option value="">Select Hosteller...</option>
              {hostelAllocs.map((a) => <option key={a.student_id} value={a.student_id}>{a.student_roll_no} — {a.student_name}</option>)}
            </select>
            <select value={gpType} onChange={(e) => setGpType(e.target.value)} className="w-full px-3 py-2 rounded-xl bg-slate-50 border border-slate-300 text-[#1e2432]">
              <option value="HOME_WEEKEND">Home / Weekend</option>
              <option value="DAY_OUTING">Day Outing</option>
              <option value="MEDICAL">Medical Leave</option>
              <option value="VACATION">Vacation Leave</option>
            </select>
            <input required type="datetime-local" value={gpDep} onChange={(e) => setGpDep(e.target.value)} className="w-full px-3 py-2 rounded-xl bg-slate-50 border border-slate-300 text-[#1e2432]" />
            <input required type="datetime-local" value={gpRet} onChange={(e) => setGpRet(e.target.value)} className="w-full px-3 py-2 rounded-xl bg-slate-50 border border-slate-300 text-[#1e2432]" />
            <input required placeholder="Destination" value={gpDest} onChange={(e) => setGpDest(e.target.value)} className="w-full px-3 py-2 rounded-xl bg-slate-50 border border-slate-300 text-[#1e2432]" />
            <input placeholder="Parent Contact Phone" value={gpContact} onChange={(e) => setGpContact(e.target.value)} className="w-full px-3 py-2 rounded-xl bg-slate-50 border border-slate-300 text-[#1e2432]" />
            <textarea required rows={2} placeholder="Reason..." value={gpReason} onChange={(e) => setGpReason(e.target.value)} className="w-full px-3 py-2 rounded-xl bg-slate-50 border border-slate-300 text-[#1e2432]" />
            <button type="submit" className="w-full py-2.5 rounded-xl bg-[#423A8E] text-white font-bold">Submit Gatepass</button>
          </form>
        </div>
      )}

      {/* TAB 3: TRANSPORT FLEET, ROUTES & STOPS */}
      {activeTab === "transport" && canTransport && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            {/* Register Vehicle & Vehicles List */}
            <div className="lg:col-span-5 space-y-4">
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  try {
                    await api.createTransportVehicle({
                      vehicle_no: vNo, bus_code: vBusCode, vehicle_type: vType,
                      capacity: Number(vCap), driver_name: vDriver, driver_phone: vPhone,
                      insurance_expiry: vInsExp || null,
                    });
                    setVNo(""); setVBusCode(""); setVDriver(""); setVPhone("");
                    setToast("✓ Registered Vehicle"); await loadAll();
                  } catch (err: any) { alert(err?.message || "Failed"); }
                }}
                className="glass-panel p-5 rounded-3xl border border-slate-200 space-y-3 text-xs"
              >
                <h3 className="text-sm font-extrabold text-[#1e2432]">+ Register Bus / Vehicle</h3>
                <div className="grid grid-cols-2 gap-2">
                  <input required placeholder="Reg No (TN-09-AB-1234)" value={vNo} onChange={(e) => setVNo(e.target.value)} className="px-3 py-2 rounded-xl bg-slate-50 border border-slate-300 text-[#1e2432] font-mono" />
                  <input required placeholder="Bus Code (BUS-04)" value={vBusCode} onChange={(e) => setVBusCode(e.target.value)} className="px-3 py-2 rounded-xl bg-slate-50 border border-slate-300 text-[#1e2432] font-mono" />
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <select value={vType} onChange={(e) => setVType(e.target.value)} className="px-3 py-2 rounded-xl bg-slate-50 border border-slate-300 text-[#1e2432]">
                    <option value="SCHOOL_BUS">School Bus</option>
                    <option value="MINI_BUS">Mini Bus</option>
                    <option value="SHUTTLE_VAN">Shuttle Van</option>
                    <option value="AC_COACH">AC Coach</option>
                  </select>
                  <input required type="number" min={4} max={100} value={vCap} onChange={(e) => setVCap(Number(e.target.value))} placeholder="Seats" className="px-3 py-2 rounded-xl bg-slate-50 border border-slate-300 text-[#1e2432]" />
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <input required placeholder="Driver Name" value={vDriver} onChange={(e) => setVDriver(e.target.value)} className="px-3 py-2 rounded-xl bg-slate-50 border border-slate-300 text-[#1e2432]" />
                  <input required placeholder="Driver Phone" value={vPhone} onChange={(e) => setVPhone(e.target.value)} className="px-3 py-2 rounded-xl bg-slate-50 border border-slate-300 text-[#1e2432]" />
                </div>
                <div>
                  <label className="text-[10px] text-slate-500">Insurance Expiry (Optional)</label>
                  <input type="date" value={vInsExp} onChange={(e) => setVInsExp(e.target.value)} className="w-full mt-1 px-3 py-2 rounded-xl bg-slate-50 border border-slate-300 text-[#1e2432]" />
                </div>
                <button type="submit" className="w-full py-2 rounded-xl bg-[#423A8E] text-white font-bold">Add Vehicle</button>
              </form>

              <div className="glass-panel p-5 rounded-3xl border border-slate-200 space-y-2.5 text-xs">
                <h3 className="text-sm font-extrabold text-[#1e2432]">Fleet Vehicles ({vehicles.length})</h3>
                {vehicles.map((v) => (
                  <div key={v.id} className="p-3 rounded-2xl bg-slate-50 border border-slate-200 flex items-center justify-between">
                    <div>
                      <p className="font-extrabold text-[#1e2432]">
                        {v.bus_code} • <span className="font-mono text-[#423A8E]">{v.vehicle_no}</span>
                        {v.compliance_alert && <span className="ml-2 text-[10px] px-1.5 py-0.5 rounded bg-[#DC3545]/10 text-[#DC3545]">⚠️ Expiry Soon</span>}
                      </p>
                      <p className="text-[11px] text-slate-500">Driver: {v.driver_name} ({v.driver_phone}) • {v.capacity} Seats</p>
                    </div>
                    <button onClick={async () => { await api.deleteTransportVehicle(v.id); await loadAll(); }} className="text-[#DC3545] font-bold">✕</button>
                  </div>
                ))}
              </div>
            </div>

            {/* Routes, Stops & Rider Assignment */}
            <div className="lg:col-span-7 space-y-4">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <form
                  onSubmit={async (e) => {
                    e.preventDefault();
                    try {
                      await api.createTransportRoute({
                        route_code: rCode, route_name: rName, vehicle_id: rVehId ? Number(rVehId) : null,
                        start_point: rStart, end_point: rEnd, term_fee: Number(rFee),
                      });
                      setRCode(""); setRName(""); setRStart("");
                      setToast("✓ Created Bus Route"); await loadAll();
                    } catch (err: any) { alert(err?.message || "Failed"); }
                  }}
                  className="glass-panel p-4 rounded-3xl border border-slate-200 space-y-2.5 text-xs"
                >
                  <h3 className="text-sm font-extrabold text-[#1e2432]">+ Create Bus Route</h3>
                  <div className="grid grid-cols-3 gap-2">
                    <input required placeholder="RT-01" value={rCode} onChange={(e) => setRCode(e.target.value)} className="px-2.5 py-2 rounded-xl bg-slate-50 border border-slate-300 text-[#1e2432] font-mono" />
                    <input required placeholder="Route Name" value={rName} onChange={(e) => setRName(e.target.value)} className="col-span-2 px-2.5 py-2 rounded-xl bg-slate-50 border border-slate-300 text-[#1e2432]" />
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <input required placeholder="Start Point" value={rStart} onChange={(e) => setRStart(e.target.value)} className="px-2.5 py-2 rounded-xl bg-slate-50 border border-slate-300 text-[#1e2432]" />
                    <input required placeholder="End Point" value={rEnd} onChange={(e) => setREnd(e.target.value)} className="px-2.5 py-2 rounded-xl bg-slate-50 border border-slate-300 text-[#1e2432]" />
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <select value={rVehId} onChange={(e) => setRVehId(e.target.value ? Number(e.target.value) : "")} className="px-2.5 py-2 rounded-xl bg-slate-50 border border-slate-300 text-[#1e2432]">
                      <option value="">Assign Bus...</option>
                      {vehicles.map((v) => <option key={v.id} value={v.id}>{v.bus_code} ({v.capacity}s)</option>)}
                    </select>
                    <input required type="number" min={0} value={rFee} onChange={(e) => setRFee(Number(e.target.value))} placeholder="Term Fee ₹" className="px-2.5 py-2 rounded-xl bg-slate-50 border border-slate-300 text-[#1e2432]" />
                  </div>
                  <button type="submit" className="w-full py-2 rounded-xl bg-[#198754] text-white font-bold">Add Route</button>
                </form>

                <form
                  onSubmit={async (e) => {
                    e.preventDefault();
                    if (!stRouteId) return;
                    try {
                      await api.addTransportStop(Number(stRouteId), {
                        stop_order: Number(stOrder), stop_name: stName, pickup_time: stPick, drop_time: stDrop,
                      });
                      setStName(""); setStOrder(stOrder + 1);
                      setToast("✓ Added Bus Stop"); await loadAll();
                    } catch (err: any) { alert(err?.message || "Failed"); }
                  }}
                  className="glass-panel p-4 rounded-3xl border border-slate-200 space-y-2.5 text-xs"
                >
                  <h3 className="text-sm font-extrabold text-[#1e2432]">+ Add Pickup/Drop Stop</h3>
                  <select required value={stRouteId} onChange={(e) => setStRouteId(Number(e.target.value))} className="w-full px-2.5 py-2 rounded-xl bg-slate-50 border border-slate-300 text-[#1e2432]">
                    <option value="">Select Route...</option>
                    {routes.map((r) => <option key={r.id} value={r.id}>{r.route_code} — {r.route_name}</option>)}
                  </select>
                  <div className="grid grid-cols-4 gap-2">
                    <input required type="number" min={1} value={stOrder} onChange={(e) => setStOrder(Number(e.target.value))} placeholder="#" className="px-2 py-2 rounded-xl bg-slate-50 border border-slate-300 text-[#1e2432]" />
                    <input required placeholder="Stop Name" value={stName} onChange={(e) => setStName(e.target.value)} className="col-span-3 px-2.5 py-2 rounded-xl bg-slate-50 border border-slate-300 text-[#1e2432]" />
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <input required placeholder="Pickup (07:30 AM)" value={stPick} onChange={(e) => setStPick(e.target.value)} className="px-2.5 py-2 rounded-xl bg-slate-50 border border-slate-300 text-[#1e2432]" />
                    <input required placeholder="Drop (04:15 PM)" value={stDrop} onChange={(e) => setStDrop(e.target.value)} className="px-2.5 py-2 rounded-xl bg-slate-50 border border-slate-300 text-[#1e2432]" />
                  </div>
                  <button type="submit" className="w-full py-2 rounded-xl bg-[#423A8E] text-white font-bold">Add Stop</button>
                </form>
              </div>

              {/* Routes List with Stops */}
              {routes.map((r) => (
                <div key={r.id} className="glass-panel p-5 rounded-3xl border border-slate-200 space-y-2.5 text-xs">
                  <div className="flex items-center justify-between">
                    <div>
                      <span className="font-mono font-bold px-2 py-0.5 rounded bg-[#423A8E]/10 text-[#423A8E] mr-2">{r.route_code}</span>
                      <strong className="text-sm text-[#1e2432]">{r.route_name}</strong>
                      <p className="text-[11px] text-slate-500 mt-1">
                        {r.start_point} ➔ {r.end_point} • Bus: {r.bus_code || "Unassigned"} • Riders: {r.riders_count}{r.vehicle_capacity ? `/${r.vehicle_capacity}` : ""} • ₹{r.term_fee}/term
                      </p>
                    </div>
                    <button onClick={async () => { try { await api.deleteTransportRoute(r.id); await loadAll(); } catch (err: any) { alert(err?.message); } }} className="text-[#DC3545] font-bold">✕ Delete</button>
                  </div>
                  <div className="flex flex-wrap gap-1.5 pt-1">
                    {(r.stops || []).map((st: any) => (
                      <span key={st.id} className="px-2.5 py-1 rounded-xl bg-slate-50 border border-slate-300 text-slate-800">
                        #{st.stop_order} <strong>{st.stop_name}</strong> ({st.pickup_time} / {st.drop_time})
                      </span>
                    ))}
                  </div>
                </div>
              ))}

              {/* Student Bus Assignment */}
              <div className="glass-panel p-5 rounded-3xl border border-slate-200 space-y-3 text-xs">
                <h3 className="text-sm font-extrabold text-[#1e2432]">🪪 Assign Student to Bus Route</h3>
                <form
                  onSubmit={async (e) => {
                    e.preventDefault();
                    try {
                      await api.allocateTransportSeat({
                        student_id: Number(trStuId), route_id: Number(trRouteId), stop_id: Number(trStopId),
                        pickup_guardian_name: trGuardian || null,
                      });
                      setTrGuardian(""); setToast("✓ Assigned Bus Pass"); await loadAll();
                    } catch (err: any) { alert(err?.message || "Failed"); }
                  }}
                  className="grid grid-cols-1 md:grid-cols-5 gap-2"
                >
                  <select required value={trStuId} onChange={(e) => setTrStuId(Number(e.target.value))} className="px-2.5 py-2 rounded-xl bg-slate-50 border border-slate-300 text-[#1e2432]">
                    <option value="">Student...</option>
                    {students.map((s) => <option key={s.id} value={s.id}>{s.roll_no} - {s.name}</option>)}
                  </select>
                  <select required value={trRouteId} onChange={(e) => { setTrRouteId(Number(e.target.value)); setTrStopId(""); }} className="px-2.5 py-2 rounded-xl bg-slate-50 border border-slate-300 text-[#1e2432]">
                    <option value="">Route...</option>
                    {routes.map((r) => <option key={r.id} value={r.id}>{r.route_code} - {r.route_name}</option>)}
                  </select>
                  <select required value={trStopId} onChange={(e) => setTrStopId(Number(e.target.value))} className="px-2.5 py-2 rounded-xl bg-slate-50 border border-slate-300 text-[#1e2432]">
                    <option value="">Stop...</option>
                    {(selectedRouteObj?.stops || []).map((st: any) => <option key={st.id} value={st.id}>{st.stop_name} ({st.pickup_time})</option>)}
                  </select>
                  <input placeholder={isSchoolMode ? "Guardian Pickup Name *" : "Guardian Contact"} value={trGuardian} onChange={(e) => setTrGuardian(e.target.value)} className="px-2.5 py-2 rounded-xl bg-slate-50 border border-slate-300 text-[#1e2432]" />
                  <button type="submit" className="px-3 py-2 rounded-xl bg-[#423A8E] text-white font-bold">Assign Bus</button>
                </form>

                <div className="space-y-1.5 pt-2 max-h-52 overflow-y-auto">
                  {transportAllocs.map((a) => (
                    <div key={a.id} className="p-2.5 rounded-xl bg-slate-50 border border-slate-200 flex items-center justify-between">
                      <div>
                        <strong className="text-[#1e2432]">{a.student_name}</strong> ({a.student_roll_no}) • {a.route_code} Stop: <strong className="text-[#008e90]">{a.stop_name}</strong> ({a.pickup_time})
                        {a.pickup_guardian_name && <span className="ml-2 text-amber-700">Guardian: {a.pickup_guardian_name}</span>}
                      </div>
                      <button onClick={async () => { await api.cancelTransportAllocation(a.id); await loadAll(); }} className="text-[#DC3545] font-bold">Remove</button>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* TAB 4: STUDENT / PARENT SELF-SERVICE */}
      {activeTab === "myservices" && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          {!myServices?.student_linked ? (
            <div className="lg:col-span-12 glass-panel p-8 rounded-3xl border border-slate-200 text-center space-y-2">
              <p className="text-base font-bold text-[#1e2432]">No Student Linked to Your Login</p>
              <p className="text-xs text-slate-500">Student &amp; Parent portals automatically display room, bus stop, driver contacts, and gatepass tools once linked in Users &amp; Access.</p>
            </div>
          ) : (
            <>
              <div className="lg:col-span-6 space-y-4">
                <div className="glass-panel p-5 rounded-3xl border border-slate-200 space-y-2 text-xs">
                  <h3 className="text-base font-extrabold text-[#1e2432]">🏢 My Hostel Allocation</h3>
                  {myServices.hostel ? (
                    <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200 space-y-1">
                      <p className="text-sm font-black text-[#423A8E]">{myServices.hostel.building_name} • Room {myServices.hostel.room_number} ({myServices.hostel.bed_number})</p>
                      <p className="text-slate-700">Mess Plan: {myServices.hostel.mess_plan} • Monthly Fee: ₹{myServices.hostel.monthly_fee}</p>
                      <p className="text-slate-500">Warden: {myServices.hostel.warden_name || "Assigned"} {myServices.hostel.warden_phone ? `(${myServices.hostel.warden_phone})` : ""}</p>
                    </div>
                  ) : (
                    <p className="text-slate-500">Not currently assigned to any hostel room.</p>
                  )}
                </div>

                <div className="glass-panel p-5 rounded-3xl border border-slate-200 space-y-2 text-xs">
                  <h3 className="text-base font-extrabold text-[#1e2432]">🚌 My School / Campus Bus</h3>
                  {myServices.transport ? (
                    <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200 space-y-1">
                      <p className="text-sm font-black text-[#198754]">{myServices.transport.bus_code || myServices.transport.route_code} — {myServices.transport.route_name}</p>
                      <p className="text-slate-800">Stop: <strong>{myServices.transport.stop_name}</strong> (Morning: {myServices.transport.pickup_time} • Evening: {myServices.transport.drop_time})</p>
                      <p className="text-slate-500">Driver: {myServices.transport.driver_name} ({myServices.transport.driver_phone}) {myServices.transport.vehicle_no ? `• ${myServices.transport.vehicle_no}` : ""}</p>
                      {myServices.transport.pickup_guardian_name && (
                        <p className="text-amber-700 font-bold">Authorized Guardian Pickup: {myServices.transport.pickup_guardian_name}</p>
                      )}
                    </div>
                  ) : (
                    <p className="text-slate-500">Not enrolled in any campus bus route.</p>
                  )}
                </div>
              </div>

              <div className="lg:col-span-6 space-y-4">
                {myServices.hostel && (
                  <form
                    onSubmit={async (e) => {
                      e.preventDefault();
                      try {
                        await api.requestHostelGatepass({
                          pass_type: gpType,
                          departure_at: new Date(gpDep).toISOString(),
                          expected_return_at: new Date(gpRet).toISOString(),
                          destination: gpDest, reason: gpReason, guardian_contact: gpContact || null,
                        });
                        setGpDest(""); setGpReason(""); setToast("✓ Gatepass request submitted");
                        await loadAll();
                      } catch (err: any) { alert(err?.message || "Failed"); }
                    }}
                    className="glass-panel p-5 rounded-3xl border border-slate-200 space-y-2.5 text-xs"
                  >
                    <h3 className="text-sm font-extrabold text-[#1e2432]">🪪 Request Hostel Gatepass</h3>
                    <select value={gpType} onChange={(e) => setGpType(e.target.value)} className="w-full px-3 py-2 rounded-xl bg-slate-50 border border-slate-300 text-[#1e2432]">
                      <option value="HOME_WEEKEND">Home / Weekend</option>
                      <option value="DAY_OUTING">Day Outing</option>
                      <option value="MEDICAL">Medical Leave</option>
                    </select>
                    <div className="grid grid-cols-2 gap-2">
                      <input required type="datetime-local" value={gpDep} onChange={(e) => setGpDep(e.target.value)} className="px-2.5 py-2 rounded-xl bg-slate-50 border border-slate-300 text-[#1e2432]" />
                      <input required type="datetime-local" value={gpRet} onChange={(e) => setGpRet(e.target.value)} className="px-2.5 py-2 rounded-xl bg-slate-50 border border-slate-300 text-[#1e2432]" />
                    </div>
                    <input required placeholder="Destination" value={gpDest} onChange={(e) => setGpDest(e.target.value)} className="w-full px-3 py-2 rounded-xl bg-slate-50 border border-slate-300 text-[#1e2432]" />
                    <input required placeholder="Reason" value={gpReason} onChange={(e) => setGpReason(e.target.value)} className="w-full px-3 py-2 rounded-xl bg-slate-50 border border-slate-300 text-[#1e2432]" />
                    <button type="submit" className="w-full py-2 rounded-xl bg-[#423A8E] text-white font-bold">Submit Gatepass</button>
                  </form>
                )}

                <div className="glass-panel p-5 rounded-3xl border border-slate-200 space-y-2 text-xs">
                  <h3 className="text-sm font-extrabold text-[#1e2432]">My Gatepass History</h3>
                  {(myServices.gatepasses || []).length === 0 ? (
                    <p className="text-slate-500">No gatepasses requested.</p>
                  ) : (
                    (myServices.gatepasses || []).map((g: any) => (
                      <div key={g.id} className="p-3 rounded-xl bg-slate-50 border border-slate-200 flex items-center justify-between">
                        <div>
                          <p className="font-bold text-[#1e2432]">{g.pass_type} • {g.destination}</p>
                          <p className="text-[11px] text-slate-500">{g.reason}</p>
                        </div>
                        <span className="px-2 py-0.5 rounded bg-slate-100 font-bold text-slate-800">{g.status}</span>
                      </div>
                    ))
                  )}
                </div>
              </div>
            </>
          )}
        </div>
      )}
    </div>
  );
}

