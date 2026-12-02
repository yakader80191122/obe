"use client";

import { useState } from "react";
import Link from "next/link";
import { api } from "@/lib/api";
import { ApiConnectionStatus } from "@/components/ApiConnectionStatus";

type Currency = "INR" | "USD" | "AED";

const INSTITUTION_MODES = [
  {
    key: "ENGINEERING_TECH",
    badge: "NBA Tier I & II",
    icon: "⚙️",
    title: "Engineering & Technical Colleges",
    desc: "12 Graduate Attributes (PO1–PO12), lab rubrics, anti-cheating exam seating, hostels, and campus placement analytics.",
    highlights: ["NBA SAR 5-Sheet Workbook", "CO–PO–PEO Rollup Math", "Course File ZIP Export"],
  },
  {
    key: "ARTS_SCIENCE",
    badge: "NAAC & UGC",
    icon: "🎓",
    title: "Autonomous Arts & Science Colleges",
    desc: "3-year UG & 2-year PG regulations, Part I–V structure, CBCS elective quotas, and AI Criterion 2.6 SSR narratives.",
    highlights: ["NAAC SSR Template (.xlsx)", "CBCS Credit Caps", "Mentor Ratio 1:20 Logs"],
  },
  {
    key: "SCHOOL_K12",
    badge: "CBSE / ICSE / State",
    icon: "🏫",
    title: "K-12 Schools & Academies",
    desc: "Adapts labels automatically to Wings, Classes & Teachers with bus routes, guardian pickup, PTM logs & fixed-class rosters.",
    highlights: ["Bell Schedule & Homerooms", "Guardian Bus Pickup Safety", "PTM & Anti-Bullying Desk"],
  },
  {
    key: "UNIVERSITY_PG",
    badge: "Multi-Faculty",
    icon: "🏛️",
    title: "Multi-Disciplinary Universities",
    desc: "Manage multi-stream regulations, BoS curriculum logs, Ph.D. milestones, funded research grants, patents & alumni chapters.",
    highlights: ["Research & H-Index Tracker", "4-Eye BoS Workflow Queue", "Custom Dynamic RBAC Roles"],
  },
];

const FEATURE_PILLARS = [
  {
    icon: "🎯",
    title: "Auditable OBE Attainment",
    desc: "Pure zero-I/O math engine splits CIE vs. SEE, computes Band or Mean CO attainment, blends Direct (80%) + Indirect (20%) surveys, and rolls into POs & PEOs.",
  },
  {
    icon: "🏛️",
    title: "1-Click NBA SAR & NAAC SSR",
    desc: "Stop spending weeks stitching spreadsheets before inspections. Export multi-sheet NBA SAR, NAAC SSR, NAAC Criterion 3/5.4, and full Course File ZIP packs.",
  },
  {
    icon: "🗓️",
    title: "Timetable & Anti-Cheating Exams",
    desc: "Auto-generate clash-free schedules across rooms & faculty, manage CBCS registration quotas, generate Part A/B/C Blueprint papers & interleaved seating.",
  },
  {
    icon: "💰",
    title: "Complete Campus ERP Suite",
    desc: "Unify Admissions dry-run Excel imports, Attendance (<75% alerts), Fees & Receipts, Barcode Library, Hostel/Bus Fleet, HR/Payroll & Fixed Assets.",
  },
  {
    icon: "🔐",
    title: "Dynamic Roles & Tenant Isolation",
    desc: "Create custom roles (Librarian, Warden, Bursar, Mentor, Student, Parent) with fine-grained permissions and strict per-institution database scoping.",
  },
  {
    icon: "🤖",
    title: "AI Remediation, CQI & SSR Writer",
    desc: "Spot lagging learners early by Bloom taxonomy level, generate targeted practice drills, close CQI loops, and draft NAAC Criterion 2.6 narratives.",
  },
];

const PRICING_TIERS = [
  {
    id: "starter",
    name: "Starter",
    tagline: "For emerging schools & single-stream colleges",
    inr: 15000,
    usd: 199,
    aed: 730,
    popular: false,
    features: [
      "Up to 5 Departments / Wings",
      "Direct OBE Attainment + Matrix",
      "Attendance, Timetable & Student 360°",
      "Excel Bulk Templates & Exports",
    ],
  },
  {
    id: "growth",
    name: "Growth",
    tagline: "Complete OBE + Campus ERP for autonomous institutions",
    inr: 35000,
    usd: 499,
    aed: 1830,
    popular: true,
    features: [
      "Up to 15 Departments & Custom RBAC",
      "Full AI CQI, Remediation & SSR Writer",
      "NBA SAR + NAAC SSR + Course File ZIP",
      "Finance, Library, Exams, LMS & Welfare",
    ],
  },
  {
    id: "enterprise",
    name: "Enterprise",
    tagline: "Multi-campus groups & research universities",
    inr: 75000,
    usd: 999,
    aed: 3670,
    popular: false,
    features: [
      "Unlimited Departments, Faculty & Students",
      "Research, Grants, Ph.D., HR Payroll & DMS",
      "Priority Onboarding & Data Migration",
      "Custom Accreditation Format Support",
    ],
  },
];

export default function Home() {
  const [selectedMode, setSelectedMode] = useState(INSTITUTION_MODES[0].key);
  const [currency, setCurrency] = useState<Currency>("INR");

  const [isDemoModalOpen, setIsDemoModalOpen] = useState(false);
  const [demoInstName, setDemoInstName] = useState("");
  const [demoContactName, setDemoContactName] = useState("");
  const [demoEmail, setDemoEmail] = useState("");
  const [demoPhone, setDemoPhone] = useState("");
  const [demoInstType, setDemoInstType] = useState("ENGINEERING_TECH");
  const [demoSize, setDemoSize] = useState("1,000 - 3,000 students");
  const [demoMessage, setDemoMessage] = useState("");
  const [submittingDemo, setSubmittingDemo] = useState(false);
  const [demoResult, setDemoResult] = useState<{ type: "success" | "error"; text: string } | null>(null);

  const activeMode = INSTITUTION_MODES.find((m) => m.key === selectedMode) || INSTITUTION_MODES[0];

  const formatPrice = (tier: (typeof PRICING_TIERS)[number]) => {
    if (currency === "INR") return `₹${tier.inr.toLocaleString("en-IN")}`;
    if (currency === "AED") return `AED ${tier.aed.toLocaleString("en-US")}`;
    return `$${tier.usd.toLocaleString("en-US")}`;
  };

  async function handleDemoSubmit(e: React.FormEvent) {
    e.preventDefault();
    setSubmittingDemo(true);
    setDemoResult(null);
    try {
      const res = await api.requestDemo({
        institution_name: demoInstName,
        contact_name: demoContactName,
        email: demoEmail,
        phone: demoPhone || undefined,
        institution_type: demoInstType,
        student_count_band: demoSize || undefined,
        message: demoMessage || undefined,
      });
      setDemoResult({ type: "success", text: res.message || "Demo request saved!" });
      setDemoInstName("");
      setDemoContactName("");
      setDemoEmail("");
      setDemoPhone("");
      setDemoMessage("");
    } catch (err: unknown) {
      setDemoResult({
        type: "error",
        text: err instanceof Error ? err.message : "Could not submit demo request right now.",
      });
    } finally {
      setSubmittingDemo(false);
    }
  }

  return (
    <div className="min-h-screen bg-[#f4f6fa] text-[#1e2432] relative overflow-hidden flex flex-col">
      {/* Ambient Lighting */}
      <div className="glow-effect top-[-120px] left-1/4" />
      <div className="glow-effect top-1/3 right-10 !bg-[radial-gradient(circle,rgba(0,204,205,0.14)_0%,rgba(0,0,0,0)_70%)]" />

      {/* Public Top Navigation */}
      <header className="sticky top-0 z-40 bg-white/90 backdrop-blur-md border-b border-slate-200">
        <div className="max-w-7xl mx-auto px-6 py-3.5 flex items-center justify-between gap-4">
          <Link href="/" className="flex items-center gap-2.5">
            <div className="h-9 w-9 rounded-xl bg-[#423A8E] flex items-center justify-center font-extrabold text-sm text-white shadow-md shadow-[#423A8E]/25">
              CP
            </div>
            <div>
              <span className="font-extrabold text-xl tracking-tight text-[#1e2432]">
                Campus<span className="text-[#423A8E]">Pulse</span>
              </span>
              <span className="ml-2 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider rounded-full bg-[#423A8E]/10 text-[#423A8E] hidden sm:inline-block">
                OBE + ERP SaaS
              </span>
            </div>
          </Link>

          <nav className="hidden md:flex items-center gap-6 text-xs font-bold text-slate-600">
            <a href="#modes" className="hover:text-[#423A8E] transition-colors">Institution Modes</a>
            <a href="#features" className="hover:text-[#423A8E] transition-colors">Features</a>
            <a href="#pricing" className="hover:text-[#423A8E] transition-colors">Pricing</a>
            <Link href="/guide" className="hover:text-[#423A8E] transition-colors">Platform Guide</Link>
          </nav>

          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={() => {
                setDemoResult(null);
                setIsDemoModalOpen(true);
              }}
              className="hidden sm:inline-flex px-3.5 py-2 rounded-xl text-xs font-bold bg-slate-100 hover:bg-slate-200 text-[#1e2432] border border-slate-300 transition-colors cursor-pointer"
            >
              Book Demo
            </button>
            <Link
              href="/login"
              className="px-4 py-2 rounded-xl text-xs font-bold text-[#423A8E] hover:bg-[#423A8E]/10 border border-[#423A8E]/30 transition-colors"
            >
              Sign In
            </Link>
            <Link
              href="/signup"
              className="px-4 py-2 rounded-xl text-xs font-bold bg-[#423A8E] hover:bg-[#352e75] text-white shadow-md shadow-[#423A8E]/25 transition-colors"
            >
              Start Free Trial
            </Link>
          </div>
        </div>
      </header>

      <main className="flex-1 max-w-7xl mx-auto w-full px-6 pt-12 pb-20 space-y-20 relative z-10">
        {/* Hero Section */}
        <section className="text-center max-w-4xl mx-auto space-y-6">
          <div className="inline-flex items-center gap-2 px-4 py-1.5 rounded-full bg-white border border-[#423A8E]/25 shadow-xs text-xs font-bold text-[#423A8E]">
            <span className="w-2 h-2 rounded-full bg-[#198754] animate-pulse" />
            NBA Tier I/II • NAAC SSR • CBSE/ICSE &amp; Autonomous Campus ERP in One SaaS
          </div>

          <h1 className="text-4xl md:text-6xl font-extrabold tracking-tight leading-tight text-[#1e2432]">
            Run Your Entire Campus &amp;{" "}
            <span className="gradient-text">OBE Accreditation</span> on Autopilot
          </h1>

          <p className="text-base md:text-lg text-slate-600 max-w-2xl mx-auto leading-relaxed">
            A dynamic, multi-tenant Campus ERP &amp; Outcome-Based Education platform that adapts automatically to{" "}
            <strong>Engineering Colleges, Arts &amp; Science Institutions, K-12 Schools, and Universities</strong>—connecting
            daily operations straight to audit-ready NBA SAR &amp; NAAC SSR exports.
          </p>

          <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
            <Link
              href="/signup?plan=growth"
              className="px-6 py-3.5 rounded-2xl text-sm font-extrabold bg-[#423A8E] hover:bg-[#352e75] text-white shadow-xl shadow-[#423A8E]/25 transition-all"
            >
              🚀 Start 14-Day Free Trial
            </Link>
            <button
              type="button"
              onClick={() => {
                setDemoResult(null);
                setIsDemoModalOpen(true);
              }}
              className="px-6 py-3.5 rounded-2xl text-sm font-bold bg-white hover:bg-slate-50 text-[#1e2432] border border-slate-300 shadow-sm transition-all cursor-pointer"
            >
              📅 Book a Live Demo
            </button>
            <Link
              href="/login"
              className="px-5 py-3.5 rounded-2xl text-sm font-bold text-[#423A8E] hover:underline"
            >
              Existing Campus? Sign In →
            </Link>
          </div>
        </section>

        {/* Institution Mode Switcher */}
        <section id="modes" className="space-y-6">
          <div className="text-center space-y-2">
            <span className="text-xs font-extrabold uppercase tracking-wider text-[#423A8E]">
              Universal Institution Engine
            </span>
            <h2 className="text-2xl md:text-3xl font-extrabold text-[#1e2432]">
              One Platform That Morphs to Your Institution Type
            </h2>
            <p className="text-xs md:text-sm text-slate-500 max-w-2xl mx-auto">
              Switch labels, module visibility, academic terms, and custom staff roles per tenant—zero code changes required.
            </p>
          </div>

          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            {INSTITUTION_MODES.map((m) => (
              <button
                key={m.key}
                type="button"
                onClick={() => setSelectedMode(m.key)}
                className={`p-4 rounded-2xl border text-left transition-all cursor-pointer ${
                  selectedMode === m.key
                    ? "bg-[#423A8E] text-white border-[#423A8E] shadow-lg shadow-[#423A8E]/25"
                    : "bg-white text-[#1e2432] border-slate-200 hover:border-[#423A8E]/40"
                }`}
              >
                <div className="flex items-center justify-between mb-1.5">
                  <span className="text-2xl">{m.icon}</span>
                  <span
                    className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
                      selectedMode === m.key ? "bg-white/20 text-white" : "bg-[#423A8E]/10 text-[#423A8E]"
                    }`}
                  >
                    {m.badge}
                  </span>
                </div>
                <p className="text-xs font-extrabold leading-snug">{m.title}</p>
              </button>
            ))}
          </div>

          <div className="glass-panel p-6 md:p-8 rounded-3xl border border-slate-200 flex flex-col md:flex-row md:items-center justify-between gap-6">
            <div className="space-y-2 max-w-2xl">
              <div className="flex items-center gap-2">
                <span className="text-2xl">{activeMode.icon}</span>
                <h3 className="text-xl font-extrabold text-[#1e2432]">{activeMode.title}</h3>
              </div>
              <p className="text-sm text-slate-600">{activeMode.desc}</p>
              <div className="flex flex-wrap gap-2 pt-2">
                {activeMode.highlights.map((h) => (
                  <span
                    key={h}
                    className="px-3 py-1 rounded-full text-xs font-bold bg-[#198754]/10 text-[#198754] border border-[#198754]/25"
                  >
                    ✓ {h}
                  </span>
                ))}
              </div>
            </div>
            <Link
              href={`/signup?plan=growth&type=${activeMode.key}`}
              className="shrink-0 px-5 py-3 rounded-2xl text-xs font-extrabold bg-[#423A8E] hover:bg-[#352e75] text-white shadow-md text-center"
            >
              Launch in {activeMode.badge} Mode →
            </Link>
          </div>
        </section>

        {/* Core Features Grid */}
        <section id="features" className="space-y-8">
          <div className="text-center space-y-2">
            <span className="text-xs font-extrabold uppercase tracking-wider text-[#423A8E]">
              End-to-End Connected Workflow
            </span>
            <h2 className="text-2xl md:text-3xl font-extrabold text-[#1e2432]">
              Everything Needed from Admissions to Accreditation
            </h2>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {FEATURE_PILLARS.map((f) => (
              <div key={f.title} className="glass-card rounded-3xl p-6 space-y-3 border border-slate-200 bg-white">
                <div className="w-11 h-11 rounded-2xl bg-[#423A8E]/10 border border-[#423A8E]/20 flex items-center justify-center text-2xl">
                  {f.icon}
                </div>
                <h3 className="text-lg font-extrabold text-[#1e2432]">{f.title}</h3>
                <p className="text-xs text-slate-600 leading-relaxed">{f.desc}</p>
              </div>
            ))}
          </div>
        </section>

        {/* Pricing Section */}
        <section id="pricing" className="space-y-8">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
            <div className="space-y-1.5">
              <span className="text-xs font-extrabold uppercase tracking-wider text-[#423A8E]">
                Transparent SaaS Licensing
              </span>
              <h2 className="text-2xl md:text-3xl font-extrabold text-[#1e2432]">
                Choose a Plan Built for Your Campus Size
              </h2>
            </div>

            <div className="flex items-center gap-1 bg-white p-1 rounded-xl border border-slate-200 text-xs font-bold w-fit">
              {(["INR", "USD", "AED"] as Currency[]).map((c) => (
                <button
                  key={c}
                  type="button"
                  onClick={() => setCurrency(c)}
                  className={`px-3 py-1.5 rounded-lg transition-colors cursor-pointer ${
                    currency === c ? "bg-[#423A8E] text-white" : "text-slate-600 hover:text-[#1e2432]"
                  }`}
                >
                  {c}
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            {PRICING_TIERS.map((tier) => (
              <div
                key={tier.id}
                className={`rounded-3xl p-7 border bg-white flex flex-col justify-between relative ${
                  tier.popular
                    ? "border-[#423A8E] ring-2 ring-[#423A8E]/25 shadow-xl"
                    : "border-slate-200 shadow-sm"
                }`}
              >
                {tier.popular && (
                  <span className="absolute -top-3 right-6 px-3 py-0.5 rounded-full text-[10px] font-extrabold uppercase tracking-wider bg-[#423A8E] text-white">
                    Most Popular
                  </span>
                )}
                <div className="space-y-4">
                  <div>
                    <h3 className="text-xl font-extrabold text-[#1e2432]">{tier.name}</h3>
                    <p className="text-xs text-slate-500 mt-0.5">{tier.tagline}</p>
                  </div>
                  <div className="text-3xl font-black text-[#1e2432]">
                    {formatPrice(tier)}{" "}
                    <span className="text-xs font-semibold text-slate-500">/ month</span>
                  </div>
                  <ul className="space-y-2 text-xs text-slate-700 pt-2 border-t border-slate-100">
                    {tier.features.map((feat) => (
                      <li key={feat} className="flex items-start gap-2">
                        <span className="text-[#198754] font-bold">✓</span>
                        <span>{feat}</span>
                      </li>
                    ))}
                  </ul>
                </div>

                <Link
                  href={`/signup?plan=${tier.id}`}
                  className={`mt-6 w-full py-3 rounded-xl text-xs font-extrabold text-center transition-colors ${
                    tier.popular
                      ? "bg-[#423A8E] hover:bg-[#352e75] text-white shadow-md"
                      : "bg-slate-100 hover:bg-slate-200 text-[#1e2432] border border-slate-300"
                  }`}
                >
                  Start {tier.name} Trial →
                </Link>
              </div>
            ))}
          </div>
        </section>

        {/* Live System Status Bar */}
        <section className="glass-panel rounded-2xl p-6 border border-slate-200 flex flex-col md:flex-row items-center justify-between gap-4">
          <ApiConnectionStatus />
          <div className="flex items-center gap-3">
            <Link
              href="/guide"
              className="px-4 py-2 rounded-xl text-xs font-bold bg-white hover:bg-slate-50 text-[#423A8E] border border-slate-300"
            >
              📖 Interactive Platform Guide
            </Link>
            <Link
              href="/login"
              className="px-5 py-2 rounded-xl text-xs font-bold bg-[#423A8E] hover:bg-[#352e75] text-white"
            >
              Portal Sign In →
            </Link>
          </div>
        </section>
      </main>

      {/* Footer */}
      <footer className="border-t border-slate-200 bg-white py-8 px-6 text-xs text-slate-500">
        <div className="max-w-7xl mx-auto flex flex-col sm:flex-row items-center justify-between gap-4">
          <p className="font-semibold text-slate-600">
            CampusPulse &bull; Multi-Tenant Autonomous Campus ERP &amp; Outcome-Based Education SaaS
          </p>
          <div className="flex flex-wrap items-center gap-5 font-semibold">
            <Link href="/terms" className="hover:text-[#423A8E]">Terms of Service</Link>
            <Link href="/privacy" className="hover:text-[#423A8E]">Privacy Policy</Link>
            <Link href="/security" className="hover:text-[#423A8E]">Security &amp; DPDP</Link>
            <Link href="/signup" className="hover:text-[#423A8E]">Register Institution</Link>
          </div>
        </div>
      </footer>

      {/* Book Demo Modal */}
      {isDemoModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl max-w-lg w-full p-6 border border-slate-200 shadow-2xl space-y-4">
            <div className="flex items-center justify-between border-b border-slate-200 pb-3">
              <div>
                <h3 className="text-lg font-extrabold text-[#1e2432]">Book a Live CampusPulse Demo</h3>
                <p className="text-xs text-slate-500">See OBE attainment, NBA/NAAC exports &amp; ERP modules live.</p>
              </div>
              <button
                type="button"
                onClick={() => setIsDemoModalOpen(false)}
                className="text-slate-500 hover:text-[#1e2432] font-bold text-sm"
              >
                ✕
              </button>
            </div>

            {demoResult && (
              <div
                className={`p-3 rounded-xl text-xs font-bold border ${
                  demoResult.type === "success"
                    ? "bg-[#198754]/10 border-[#198754]/30 text-[#198754]"
                    : "bg-[#DC3545]/10 border-[#DC3545]/30 text-[#DC3545]"
                }`}
              >
                {demoResult.text}
              </div>
            )}

            <form onSubmit={handleDemoSubmit} className="space-y-3 text-xs">
              <div>
                <label className="block font-bold text-slate-700 mb-1">Institution Name</label>
                <input
                  required
                  value={demoInstName}
                  onChange={(e) => setDemoInstName(e.target.value)}
                  placeholder="e.g. St. Xavier Autonomous College"
                  className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 border border-slate-300 text-[#1e2432]"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Your Name &amp; Role</label>
                  <input
                    required
                    value={demoContactName}
                    onChange={(e) => setDemoContactName(e.target.value)}
                    placeholder="e.g. Dr. Ramesh (IQAC)"
                    className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 border border-slate-300 text-[#1e2432]"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Official Email</label>
                  <input
                    type="email"
                    required
                    value={demoEmail}
                    onChange={(e) => setDemoEmail(e.target.value)}
                    placeholder="principal@college.edu"
                    className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 border border-slate-300 text-[#1e2432]"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Phone / WhatsApp</label>
                  <input
                    value={demoPhone}
                    onChange={(e) => setDemoPhone(e.target.value)}
                    placeholder="+91 98765 43210"
                    className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 border border-slate-300 text-[#1e2432]"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Institution Type</label>
                  <select
                    value={demoInstType}
                    onChange={(e) => setDemoInstType(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 border border-slate-300 text-[#1e2432]"
                  >
                    {INSTITUTION_MODES.map((m) => (
                      <option key={m.key} value={m.key}>{m.title}</option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="block font-bold text-slate-700 mb-1">Campus Strength</label>
                <select
                  value={demoSize}
                  onChange={(e) => setDemoSize(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 border border-slate-300 text-[#1e2432]"
                >
                  <option value="Under 1,000 students">Under 1,000 students</option>
                  <option value="1,000 - 3,000 students">1,000 - 3,000 students</option>
                  <option value="3,000 - 8,000 students">3,000 - 8,000 students</option>
                  <option value="8,000+ / Multi-campus">8,000+ / Multi-campus</option>
                </select>
              </div>

              <div>
                <label className="block font-bold text-slate-700 mb-1">Modules of Interest (Optional)</label>
                <textarea
                  rows={2}
                  value={demoMessage}
                  onChange={(e) => setDemoMessage(e.target.value)}
                  placeholder="NBA SAR, NAAC SSR, Admissions, Timetable, Fees, HR Payroll..."
                  className="w-full px-3.5 py-2 rounded-xl bg-slate-50 border border-slate-300 text-[#1e2432]"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setIsDemoModalOpen(false)}
                  className="px-4 py-2 rounded-xl bg-slate-100 text-slate-700 font-bold"
                >
                  Close
                </button>
                <button
                  type="submit"
                  disabled={submittingDemo}
                  className="px-5 py-2 rounded-xl bg-[#423A8E] hover:bg-[#352e75] text-white font-bold disabled:opacity-50"
                >
                  {submittingDemo ? "Submitting..." : "Submit Demo Request"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
