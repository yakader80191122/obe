"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { api } from "@/lib/api";

export default function AdministrationPage() {
  const [me, setMe] = useState<any>(null);
  const [activeTab, setActiveTab] = useState<"assets" | "procurement" | "dms" | "mous">("assets");
  const tabInitRef = useRef(false);

  const [loading, setLoading] = useState(true);
  const [toast, setToast] = useState("");
  const [error, setError] = useState<string | null>(null);

  const [analytics, setAnalytics] = useState<any>(null);
  const [assets, setAssets] = useState<any[]>([]);
  const [vendors, setVendors] = useState<any[]>([]);
  const [requisitions, setRequisitions] = useState<any[]>([]);
  const [documents, setDocuments] = useState<any[]>([]);
  const [mous, setMous] = useState<any[]>([]);

  // Form: Asset
  const [aTag, setATag] = useState("");
  const [aName, setAName] = useState("");
  const [aCat, setACat] = useState("IT");
  const [aLoc, setALoc] = useState("");
  const [aVal, setAVal] = useState(50000);
  const [aWarExp, setAWarExp] = useState("");

  // Form: Vendor
  const [vCode, setVCode] = useState("");
  const [vName, setVName] = useState("");
  const [vCat, setVCat] = useState("IT_HARDWARE");
  const [vGst, setVGst] = useState("");
  const [vContact, setVContact] = useState("");

  // Form: Purchase Requisition
  const [prTitle, setPrTitle] = useState("");
  const [prVendorId, setPrVendorId] = useState<number | "">("");
  const [prItem, setPrItem] = useState("");
  const [prQty, setPrQty] = useState(1);
  const [prPrice, setPrPrice] = useState(10000);

  // Form: DMS Document
  const [dCode, setDCode] = useState("");
  const [dTitle, setDTitle] = useState("");
  const [dCat, setDCat] = useState("AFFILIATION_ORDER");
  const [dAuth, setDAuth] = useState("");
  const [dExp, setDExp] = useState("");
  const [dFile, setDFile] = useState<File | null>(null);
  const [dUrl, setDUrl] = useState("");

  // Form: MoU
  const [mPartner, setMPartner] = useState("");
  const [mType, setMType] = useState("INDUSTRY");
  const [mPurpose, setMPurpose] = useState("");
  const [mValid, setMValid] = useState("");
  const [mCoord, setMCoord] = useState("");

  const loadAll = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const userMe = await api.me();
      setMe(userMe);

      const perms: string[] = userMe.permissions || ["*"];
      const hasP = (k: string) =>
        perms.includes("*") || perms.includes(k) || perms.includes(`${k.split(".")[0]}.*`);

      const canAssets = hasP("administration.assets.manage") || hasP("admin.assets.manage");
      const canVendors = hasP("administration.vendors.manage") || hasP("admin.vendors.manage");
      const canFinancePr = hasP("finance.structures.manage") || hasP("finance.payments.collect");
      const canDms = hasP("administration.dms.manage") || hasP("admin.dms.manage") || hasP("admin.dms.view");

      if (!tabInitRef.current) {
        tabInitRef.current = true;
        if (canAssets) setActiveTab("assets");
        else if (canVendors || canFinancePr) setActiveTab("procurement");
        else if (canDms) setActiveTab("dms");
      }

      const [anaRes, astRes, venRes, prRes, docRes, mouRes] = await Promise.all([
        api.getAdministrationAnalytics().catch(() => null),
        canAssets ? api.listAdminAssets().catch(() => []) : Promise.resolve([]),
        canVendors || canFinancePr ? api.listAdminVendors().catch(() => []) : Promise.resolve([]),
        canVendors || canFinancePr || canDms ? api.listPurchaseRequisitions().catch(() => []) : Promise.resolve([]),
        canDms ? api.listDmsDocuments().catch(() => []) : Promise.resolve([]),
        canDms ? api.listAdminMous().catch(() => []) : Promise.resolve([]),
      ]);

      setAnalytics(anaRes);
      setAssets(Array.isArray(astRes) ? astRes : []);
      setVendors(Array.isArray(venRes) ? venRes : []);
      setRequisitions(Array.isArray(prRes) ? prRes : []);
      setDocuments(Array.isArray(docRes) ? docRes : []);
      setMous(Array.isArray(mouRes) ? mouRes : []);
    } catch (err: any) {
      setError(err?.message || "Failed to load Administration & DMS workspace");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  const perms: string[] = me?.permissions || ["*"];
  const hasPerm = (k: string) =>
    perms.includes("*") || perms.includes(k) || perms.includes(`${k.split(".")[0]}.*`);

  const canAssets = hasPerm("administration.assets.manage") || hasPerm("admin.assets.manage");
  const canVendors = hasPerm("administration.vendors.manage") || hasPerm("admin.vendors.manage");
  const canFinancePr = hasPerm("finance.structures.manage") || hasPerm("finance.payments.collect");
  const canDms = hasPerm("administration.dms.manage") || hasPerm("admin.dms.manage") || hasPerm("admin.dms.view");
  const isSchoolMode = me?.institution_config?.institution_type === "SCHOOL_K12";

  if (loading && !me) {
    return (
      <div className="p-8 text-slate-700 animate-pulse text-sm font-medium">
        Loading Administration, Assets &amp; Compliance DMS...
      </div>
    );
  }

  return (
    <div className="p-6 md:p-8 max-w-7xl mx-auto space-y-6">
      {/* Header */}
      <div className="border-b border-slate-200 pb-6">
        <span className="px-2.5 py-1 rounded-full text-[10px] font-extrabold tracking-widest uppercase bg-[#423A8E]/10 text-[#423A8E] border border-[#423A8E]/30">
          {isSchoolMode ? "ESTATE, SMARTBOARDS & CBSE/ICSE DMS VAULT" : "ESTATE, VENDORS, PROCUREMENT & COMPLIANCE DMS"}
        </span>
        <h1 className="text-2xl md:text-3xl font-extrabold text-[#1e2432] mt-2 flex items-center gap-2">
          <span>🗄️</span> Administration, Assets, Vendors &amp; DMS
        </h1>
        <p className="text-xs text-slate-500 mt-1 max-w-2xl">
          {isSchoolMode
            ? "Track classroom smartboards, furniture & sports kits, vendor purchase workflows, CBSE/ICSE affiliation orders & Fire Safety NOCs with 60-day alerts."
            : "Maintain campus lab assets & AMC warranties, approved GST vendors, multi-stage Purchase Requisitions, and statutory AICTE/UGC/NAAC DMS records & MoUs."}
        </p>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-2 md:grid-cols-6 gap-3">
        <div className="glass-panel p-4 rounded-2xl border border-slate-200 ">
          <span className="text-[10px] font-bold uppercase text-slate-500">Fixed Assets</span>
          <p className="text-xl font-black text-[#1e2432] mt-1">{analytics?.total_assets ?? 0}</p>
          <p className="text-[10px] text-[#423A8E] font-bold">₹ {Number(analytics?.total_asset_value || 0).toLocaleString("en-IN")}</p>
        </div>
        <div className="glass-panel p-4 rounded-2xl border border-slate-200 ">
          <span className="text-[10px] font-bold uppercase text-slate-500">AMC/Warranty &lt;60d</span>
          <p className={`text-xl font-black mt-1 ${(analytics?.expiring_warranties_60d ?? 0) > 0 ? "text-amber-700" : "text-slate-700"}`}>
            {analytics?.expiring_warranties_60d ?? 0}
          </p>
        </div>
        <div className="glass-panel p-4 rounded-2xl border border-slate-200 ">
          <span className="text-[10px] font-bold uppercase text-slate-500">Vendors</span>
          <p className="text-xl font-black text-[#008e90] mt-1">{analytics?.approved_vendors ?? 0}</p>
        </div>
        <div className="glass-panel p-4 rounded-2xl border border-slate-200 ">
          <span className="text-[10px] font-bold uppercase text-slate-500">Open PRs / POs</span>
          <p className="text-xl font-black text-[#423A8E] mt-1">
            {analytics?.open_requisitions ?? 0} / {analytics?.po_issued_count ?? 0}
          </p>
        </div>
        <div className="glass-panel p-4 rounded-2xl border border-slate-200 ">
          <span className="text-[10px] font-bold uppercase text-slate-500">DMS Vault / Alerts</span>
          <p className="text-xl font-black text-[#1e2432] mt-1">
            {analytics?.total_documents ?? 0}{" "}
            <span className="text-xs text-[#DC3545]">({analytics?.expiring_documents_60d ?? 0} exp)</span>
          </p>
        </div>
        <div className="glass-panel p-4 rounded-2xl border border-slate-200 ">
          <span className="text-[10px] font-bold uppercase text-slate-500">Active MoUs</span>
          <p className="text-xl font-black text-[#198754] mt-1">{analytics?.active_mous ?? 0}</p>
        </div>
      </div>

      {/* Tabs */}
      <div className="flex border-b border-slate-200 space-x-2 overflow-x-auto">
        {canAssets && (
          <button onClick={() => setActiveTab("assets")} className={`pb-3 px-4 text-sm font-bold border-b-2 whitespace-nowrap ${activeTab === "assets" ? "border-[#423A8E] text-[#423A8E]" : "border-transparent text-slate-500 hover:text-[#1e2432]"}`}>
            🖥️ Fixed Assets &amp; AMC ({assets.length})
          </button>
        )}
        {(canVendors || canFinancePr || canDms) && (
          <button onClick={() => setActiveTab("procurement")} className={`pb-3 px-4 text-sm font-bold border-b-2 whitespace-nowrap ${activeTab === "procurement" ? "border-[#423A8E] text-[#423A8E]" : "border-transparent text-slate-500 hover:text-[#1e2432]"}`}>
            🛒 Vendors &amp; Purchase Orders ({requisitions.length})
          </button>
        )}
        {canDms && (
          <button onClick={() => setActiveTab("dms")} className={`pb-3 px-4 text-sm font-bold border-b-2 whitespace-nowrap ${activeTab === "dms" ? "border-[#423A8E] text-[#423A8E]" : "border-transparent text-slate-500 hover:text-[#1e2432]"}`}>
            📜 Institutional Compliance DMS ({documents.length})
          </button>
        )}
        {canDms && (
          <button onClick={() => setActiveTab("mous")} className={`pb-3 px-4 text-sm font-bold border-b-2 whitespace-nowrap ${activeTab === "mous" ? "border-[#423A8E] text-[#423A8E]" : "border-transparent text-slate-500 hover:text-[#1e2432]"}`}>
            🤝 MoUs &amp; Collaborations ({mous.length})
          </button>
        )}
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

      {/* TAB 1: FIXED ASSETS */}
      {activeTab === "assets" && canAssets && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 text-xs">
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              try {
                await api.createAdminAsset({
                  asset_tag: aTag, name: aName, category: aCat,
                  location_room: aLoc || null, purchase_value: Number(aVal),
                  warranty_expiry: aWarExp || null,
                });
                setATag(""); setAName(""); setALoc("");
                setToast("✓ Registered Fixed Asset"); await loadAll();
              } catch (err: any) { alert(err?.message || "Failed"); }
            }}
            className="lg:col-span-4 glass-panel p-5 rounded-3xl border border-slate-200 space-y-3 h-fit"
          >
            <h3 className="text-sm font-extrabold text-[#1e2432]">+ Add Fixed Asset</h3>
            <div className="grid grid-cols-2 gap-2">
              <input required placeholder="Tag (AST-IT-01)" value={aTag} onChange={(e) => setATag(e.target.value)} className="px-3 py-2 rounded-xl bg-slate-50 border border-slate-300 text-[#1e2432] font-mono" />
              <select value={aCat} onChange={(e) => setACat(e.target.value)} className="px-2.5 py-2 rounded-xl bg-slate-50 border border-slate-300 text-[#1e2432]">
                <option value="IT">IT / Servers</option>
                <option value="LAB_EQUIPMENT">Lab Equipment</option>
                <option value="SMARTBOARD">Smartboard / AV</option>
                <option value="FURNITURE">Furniture</option>
                <option value="SPORTS">Sports Kits</option>
                <option value="SAFETY">Safety / CCTV</option>
              </select>
            </div>
            <input required placeholder="Asset Name *" value={aName} onChange={(e) => setAName(e.target.value)} className="w-full px-3 py-2 rounded-xl bg-slate-50 border border-slate-300 text-[#1e2432]" />
            <div className="grid grid-cols-2 gap-2">
              <input placeholder="Room / Lab Location" value={aLoc} onChange={(e) => setALoc(e.target.value)} className="px-3 py-2 rounded-xl bg-slate-50 border border-slate-300 text-[#1e2432]" />
              <input required type="number" min={0} value={aVal} onChange={(e) => setAVal(Number(e.target.value))} placeholder="Cost ₹" className="px-3 py-2 rounded-xl bg-slate-50 border border-slate-300 text-[#1e2432]" />
            </div>
            <div>
              <label className="text-[10px] text-slate-500">Warranty / AMC Expiry</label>
              <input type="date" value={aWarExp} onChange={(e) => setAWarExp(e.target.value)} className="w-full mt-1 px-3 py-2 rounded-xl bg-slate-50 border border-slate-300 text-[#1e2432]" />
            </div>
            <button type="submit" className="w-full py-2.5 rounded-xl bg-[#423A8E] text-white font-bold">Register Asset</button>
          </form>

          <div className="lg:col-span-8 space-y-3">
            {assets.map((a) => (
              <div key={a.id} className="glass-panel p-4 rounded-2xl border border-slate-200 flex flex-wrap items-center justify-between gap-3">
                <div>
                  <div className="flex items-center gap-2">
                    <span className="font-mono font-bold text-[#423A8E]">{a.asset_tag}</span>
                    <span className="px-2 py-0.5 rounded bg-slate-100 text-slate-800 text-[10px] font-bold">{a.category}</span>
                    {a.expiry_alert && <span className="px-2 py-0.5 rounded bg-amber-500/20 text-amber-700 text-[10px] font-bold">⚠️ Warranty/AMC &lt;60d</span>}
                  </div>
                  <h4 className="text-sm font-extrabold text-[#1e2432] mt-1">{a.name}</h4>
                  <p className="text-slate-500">Location: {a.location_room || "Main"} • Value: ₹{Number(a.purchase_value).toLocaleString("en-IN")} • Condition: {a.condition}</p>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    onClick={async () => {
                      await api.logAssetMaintenance(a.id, { service_type: "PREVENTIVE_AMC", cost: 1500, remarks: "Routine service completed", new_condition: "GOOD" });
                      setToast(`✓ Logged service for ${a.asset_tag}`); await loadAll();
                    }}
                    className="px-3 py-1.5 rounded-xl bg-[#198754]/10 text-[#198754] font-bold"
                  >
                    🔧 Log Service
                  </button>
                  <button onClick={async () => { await api.deleteAdminAsset(a.id); await loadAll(); }} className="text-[#DC3545] font-bold">🗑</button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* TAB 2: VENDORS & PURCHASE ORDERS */}
      {activeTab === "procurement" && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 text-xs">
          <div className="lg:col-span-5 space-y-4">
            {canVendors && (
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  try {
                    await api.createAdminVendor({
                      vendor_code: vCode, name: vName, category: vCat, gstin: vGst || null, contact_person: vContact || null,
                    });
                    setVCode(""); setVName(""); setVGst("");
                    setToast("✓ Added Approved Vendor"); await loadAll();
                  } catch (err: any) { alert(err?.message || "Failed"); }
                }}
                className="glass-panel p-5 rounded-3xl border border-slate-200 space-y-2.5"
              >
                <h3 className="text-sm font-extrabold text-[#1e2432]">+ Add Approved Vendor</h3>
                <div className="grid grid-cols-3 gap-2">
                  <input required placeholder="VND-01" value={vCode} onChange={(e) => setVCode(e.target.value)} className="px-2.5 py-2 rounded-xl bg-slate-50 border border-slate-300 text-[#1e2432] font-mono" />
                  <input required placeholder="Vendor / Supplier Name *" value={vName} onChange={(e) => setVName(e.target.value)} className="col-span-2 px-2.5 py-2 rounded-xl bg-slate-50 border border-slate-300 text-[#1e2432]" />
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <select value={vCat} onChange={(e) => setVCat(e.target.value)} className="px-2.5 py-2 rounded-xl bg-slate-50 border border-slate-300 text-[#1e2432]">
                    <option value="IT_HARDWARE">IT Hardware</option>
                    <option value="LAB_SUPPLIES">Lab Supplies</option>
                    <option value="FURNITURE">Furniture</option>
                    <option value="AMC_MAINTENANCE">AMC / Maintenance</option>
                    <option value="STATIONERY_PRINTING">Stationery / Exam Print</option>
                  </select>
                  <input placeholder="GSTIN" value={vGst} onChange={(e) => setVGst(e.target.value)} className="px-2.5 py-2 rounded-xl bg-slate-50 border border-slate-300 text-[#1e2432] font-mono" />
                </div>
                <input placeholder="Contact Person / Phone" value={vContact} onChange={(e) => setVContact(e.target.value)} className="w-full px-2.5 py-2 rounded-xl bg-slate-50 border border-slate-300 text-[#1e2432]" />
                <button type="submit" className="w-full py-2 rounded-xl bg-[#423A8E] text-white font-bold">Register Vendor</button>
              </form>
            )}

            {(canVendors || canDms) && (
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  await api.createPurchaseRequisition({
                    title: prTitle,
                    vendor_id: prVendorId ? Number(prVendorId) : null,
                    items: [{ item_name: prItem, qty: Number(prQty), unit_price: Number(prPrice) }],
                  });
                  setPrTitle(""); setPrItem(""); setToast("✓ Created Draft Purchase Requisition"); await loadAll();
                }}
                className="glass-panel p-5 rounded-3xl border border-slate-200 space-y-2.5"
              >
                <h3 className="text-sm font-extrabold text-[#1e2432]">+ Raise Purchase Requisition</h3>
                <input required placeholder="Requisition Title *" value={prTitle} onChange={(e) => setPrTitle(e.target.value)} className="w-full px-3 py-2 rounded-xl bg-slate-50 border border-slate-300 text-[#1e2432]" />
                <select value={prVendorId} onChange={(e) => setPrVendorId(e.target.value ? Number(e.target.value) : "")} className="w-full px-3 py-2 rounded-xl bg-slate-50 border border-slate-300 text-[#1e2432]">
                  <option value="">Optional Vendor...</option>
                  {vendors.map((v) => <option key={v.id} value={v.id}>{v.name} ({v.vendor_code})</option>)}
                </select>
                <div className="grid grid-cols-4 gap-2">
                  <input required placeholder="Item Name" value={prItem} onChange={(e) => setPrItem(e.target.value)} className="col-span-2 px-2.5 py-2 rounded-xl bg-slate-50 border border-slate-300 text-[#1e2432]" />
                  <input required type="number" min={1} value={prQty} onChange={(e) => setPrQty(Number(e.target.value))} placeholder="Qty" className="px-2 py-2 rounded-xl bg-slate-50 border border-slate-300 text-[#1e2432]" />
                  <input required type="number" min={0} value={prPrice} onChange={(e) => setPrPrice(Number(e.target.value))} placeholder="₹ Unit" className="px-2 py-2 rounded-xl bg-slate-50 border border-slate-300 text-[#1e2432]" />
                </div>
                <button type="submit" className="w-full py-2 rounded-xl bg-[#198754] text-white font-bold">Submit PR Draft</button>
              </form>
            )}
          </div>

          <div className="lg:col-span-7 glass-panel p-5 rounded-3xl border border-slate-200 space-y-3">
            <h3 className="text-base font-extrabold text-[#1e2432]">Purchase Requisitions &amp; Approval Pipeline</h3>
            {requisitions.map((pr) => (
              <div key={pr.id} className="p-4 rounded-2xl bg-slate-50 border border-slate-200 space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <span className="font-mono font-bold text-[#423A8E]">{pr.req_no}</span>
                    {pr.po_number && <span className="ml-2 font-mono font-bold text-[#198754]">{pr.po_number}</span>}
                    <h4 className="text-sm font-extrabold text-[#1e2432] mt-0.5">{pr.title}</h4>
                    <p className="text-slate-500">
                      Est: <strong className="text-[#1e2432]">₹ {Number(pr.total_estimated_amount).toLocaleString("en-IN")}</strong>
                      {pr.vendor_name ? ` • Vendor: ${pr.vendor_name}` : ""}
                    </p>
                  </div>
                  <span className="px-2.5 py-1 rounded bg-slate-100 text-[#1e2432] font-black">{pr.status}</span>
                </div>
                <div className="flex flex-wrap gap-2">
                  {pr.status === "DRAFT" && (canVendors || canDms) && (
                    <button onClick={async () => { await api.transitionPurchaseRequisition(pr.id, { next_status: "HOD_APPROVED" }); await loadAll(); }} className="px-3 py-1 rounded-xl bg-[#423A8E] text-white font-bold">
                      1. HOD Approve ➔
                    </button>
                  )}
                  {pr.status === "HOD_APPROVED" && (canVendors || canFinancePr) && (
                    <button onClick={async () => { await api.transitionPurchaseRequisition(pr.id, { next_status: "FINANCE_CLEARED" }); await loadAll(); }} className="px-3 py-1 rounded-xl bg-[#009ea0] text-white font-bold">
                      2. Finance Clear ➔
                    </button>
                  )}
                  {pr.status === "FINANCE_CLEARED" && (canVendors || canFinancePr) && (
                    <button onClick={async () => { await api.transitionPurchaseRequisition(pr.id, { next_status: "PO_ISSUED" }); await loadAll(); }} className="px-3 py-1 rounded-xl bg-[#198754] text-white font-bold">
                      3. Issue Official PO ✓
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* TAB 3: COMPLIANCE DMS */}
      {activeTab === "dms" && canDms && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 text-xs">
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              try {
                if (dFile) {
                  const fd = new FormData();
                  fd.append("doc_code", dCode);
                  fd.append("title", dTitle);
                  fd.append("category", dCat);
                  if (dAuth) fd.append("issuing_authority", dAuth);
                  if (dExp) fd.append("expiry_date", dExp);
                  fd.append("file", dFile);
                  await api.uploadDmsDocumentFile(fd);
                } else {
                  await api.createDmsDocumentMeta({
                    doc_code: dCode, title: dTitle, category: dCat,
                    issuing_authority: dAuth || null, expiry_date: dExp || null, external_url: dUrl || null,
                  });
                }
                setDCode(""); setDTitle(""); setDFile(null); setDUrl("");
                setToast("✓ Archived Institutional Document in DMS"); await loadAll();
              } catch (err: any) { alert(err?.message || "Upload failed"); }
            }}
            className="lg:col-span-4 glass-panel p-5 rounded-3xl border border-slate-200 space-y-3 h-fit"
          >
            <h3 className="text-sm font-extrabold text-[#1e2432]">+ Archive Compliance Document</h3>
            <div className="grid grid-cols-2 gap-2">
              <input required placeholder="Code (NOC-2026)" value={dCode} onChange={(e) => setDCode(e.target.value)} className="px-3 py-2 rounded-xl bg-slate-50 border border-slate-300 text-[#1e2432] font-mono" />
              <select value={dCat} onChange={(e) => setDCat(e.target.value)} className="px-2 py-2 rounded-xl bg-slate-50 border border-slate-300 text-[#1e2432]">
                <option value="AFFILIATION_ORDER">Affiliation Order</option>
                <option value="ACCREDITATION_CERT">NBA / NAAC Cert</option>
                <option value="FIRE_SAFETY_NOC">Fire Safety NOC</option>
                <option value="BUILDING_SAFETY">Building Safety</option>
                <option value="BOS_MINUTES">BoS / Academic Minutes</option>
                <option value="STATUTORY_AUDIT">Audit Report</option>
              </select>
            </div>
            <input required placeholder="Document Title *" value={dTitle} onChange={(e) => setDTitle(e.target.value)} className="w-full px-3 py-2 rounded-xl bg-slate-50 border border-slate-300 text-[#1e2432]" />
            <div className="grid grid-cols-2 gap-2">
              <input placeholder="Issuing Authority (AICTE/CBSE)" value={dAuth} onChange={(e) => setDAuth(e.target.value)} className="px-3 py-2 rounded-xl bg-slate-50 border border-slate-300 text-[#1e2432]" />
              <input type="date" value={dExp} onChange={(e) => setDExp(e.target.value)} className="px-3 py-2 rounded-xl bg-slate-50 border border-slate-300 text-[#1e2432]" />
            </div>
            <input type="file" onChange={(e) => setDFile(e.target.files?.[0] || null)} className="w-full text-slate-700" />
            <input placeholder="Or External Document URL" value={dUrl} onChange={(e) => setDUrl(e.target.value)} className="w-full px-3 py-2 rounded-xl bg-slate-50 border border-slate-300 text-[#1e2432]" />
            <button type="submit" className="w-full py-2.5 rounded-xl bg-[#423A8E] text-white font-bold">Upload / Archive Document</button>
          </form>

          <div className="lg:col-span-8 space-y-2.5">
            {documents.map((d) => (
              <div key={d.id} className="glass-panel p-4 rounded-2xl border border-slate-200 flex items-center justify-between gap-2">
                <div>
                  <div className="flex items-center gap-2">
                    <span className="font-mono font-bold text-[#423A8E]">{d.doc_code}</span>
                    <span className="px-2 py-0.5 rounded bg-slate-100 text-slate-700 text-[10px] font-bold">{d.category}</span>
                    {d.expiry_alert_60d && <span className="px-2 py-0.5 rounded bg-[#DC3545]/10 text-[#DC3545] text-[10px] font-bold">⚠️ Renew &lt;60d</span>}
                  </div>
                  <h4 className="text-sm font-extrabold text-[#1e2432] mt-0.5">{d.title}</h4>
                  <p className="text-slate-500">
                    Authority: {d.issuing_authority || "Internal"} • Version: {d.version} {d.expiry_date ? `• Expires: ${d.expiry_date}` : ""}
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  {d.has_file && (
                    <button onClick={() => api.downloadDmsDocument(d.id, d.file_name || d.doc_code)} className="px-3 py-1.5 rounded-xl bg-[#00CCCD]/15 text-[#008e90] font-bold">
                      ⬇ Download
                    </button>
                  )}
                  <button onClick={async () => { await api.deleteDmsDocument(d.id); await loadAll(); }} className="text-[#DC3545] font-bold">🗑</button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* TAB 4: MOUS */}
      {activeTab === "mous" && canDms && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 text-xs">
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              await api.createAdminMou({
                partner_name: mPartner, partner_type: mType, purpose: mPurpose,
                valid_until: mValid || null, coordinator_name: mCoord || null,
              });
              setMPartner(""); setMPurpose(""); setToast("✓ Added Institutional MoU"); await loadAll();
            }}
            className="lg:col-span-4 glass-panel p-5 rounded-3xl border border-slate-200 space-y-3 h-fit"
          >
            <h3 className="text-sm font-extrabold text-[#1e2432]">+ Log Industry / Academic MoU</h3>
            <input required placeholder="Partner Organization Name *" value={mPartner} onChange={(e) => setMPartner(e.target.value)} className="w-full px-3 py-2 rounded-xl bg-slate-50 border border-slate-300 text-[#1e2432]" />
            <div className="grid grid-cols-2 gap-2">
              <select value={mType} onChange={(e) => setMType(e.target.value)} className="px-2.5 py-2 rounded-xl bg-slate-50 border border-slate-300 text-[#1e2432]">
                <option value="INDUSTRY">Industry Partner</option>
                <option value="ACADEMIC_UNIVERSITY">University / Academic</option>
                <option value="RESEARCH_LAB">Research Lab</option>
                <option value="EDTECH">Skill / EdTech</option>
              </select>
              <input type="date" value={mValid} onChange={(e) => setMValid(e.target.value)} className="px-2.5 py-2 rounded-xl bg-slate-50 border border-slate-300 text-[#1e2432]" />
            </div>
            <input required placeholder="Collaboration Purpose *" value={mPurpose} onChange={(e) => setMPurpose(e.target.value)} className="w-full px-3 py-2 rounded-xl bg-slate-50 border border-slate-300 text-[#1e2432]" />
            <input placeholder="Faculty Coordinator" value={mCoord} onChange={(e) => setMCoord(e.target.value)} className="w-full px-3 py-2 rounded-xl bg-slate-50 border border-slate-300 text-[#1e2432]" />
            <button type="submit" className="w-full py-2.5 rounded-xl bg-[#423A8E] text-white font-bold">Save MoU</button>
          </form>

          <div className="lg:col-span-8 space-y-2.5">
            {mous.map((m) => (
              <div key={m.id} className="glass-panel p-4 rounded-2xl border border-slate-200 flex items-center justify-between">
                <div>
                  <span className="px-2 py-0.5 rounded bg-[#423A8E]/10 text-[#423A8E] font-bold text-[10px] mr-2">{m.partner_type}</span>
                  {m.expiry_alert_60d && <span className="px-2 py-0.5 rounded bg-amber-500/20 text-amber-700 font-bold text-[10px]">⚠️ Renewal &lt;60d</span>}
                  <h4 className="text-sm font-extrabold text-[#1e2432] mt-0.5">{m.partner_name}</h4>
                  <p className="text-slate-500">{m.purpose} {m.valid_until ? `• Valid until ${m.valid_until}` : ""}</p>
                </div>
                <button onClick={async () => { await api.deleteAdminMou(m.id); await loadAll(); }} className="text-[#DC3545] font-bold">🗑</button>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

