"use client";
import { useEffect, useState } from "react";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import { api } from "@/lib/api";

export default function NaacSsrPage() {
  const [regulations, setRegulations] = useState<any[]>([]);
  const [selectedRegId, setSelectedRegId] = useState<number | "">("");
  const [selectedCriteria, setSelectedCriteria] = useState("criterion_2_6");
  const [selectedYears, setSelectedYears] = useState<string[]>(["2025-2026", "2026-2027"]);
  const [guidance, setGuidance] = useState("");
  const [loading, setLoading] = useState(false);
  const [draft, setDraft] = useState<string>("");
  const [regsLoading, setRegsLoading] = useState(true);

  useEffect(() => {
    api.listRegulations()
      .then((data) => {
        setRegulations(data);
        if (data && data.length > 0) {
          setSelectedRegId(data[0].id);
        }
      })
      .catch((e) => console.error(e))
      .finally(() => setRegsLoading(false));
  }, []);

  const handleToggleYear = (year: string) => {
    setSelectedYears((prev) =>
      prev.includes(year) ? prev.filter((y) => y !== year) : [...prev, year]
    );
  };

  const handleGenerate = async () => {
    if (!selectedRegId) {
      alert("Please select a regulation.");
      return;
    }
    if (selectedYears.length === 0) {
      alert("Please select at least one academic year.");
      return;
    }

    setLoading(true);
    setDraft("");
    try {
      const res = await api.generateSsrDraft(Number(selectedRegId), {
        criteria: selectedCriteria,
        academic_years: selectedYears,
        additional_guidance: guidance || undefined,
      });
      setDraft(res.draft);
    } catch (e: any) {
      alert("Failed to generate NAAC SSR Narrative: " + (e.message || String(e)));
    } finally {
      setLoading(false);
    }
  };

  const handleCopy = () => {
    if (!draft) return;
    navigator.clipboard.writeText(draft);
    alert("✓ NAAC SSR Draft copied to clipboard!");
  };

  return (
    <div className="min-h-screen bg-[#f4f6fa] text-slate-800 p-6 md:p-10 relative overflow-hidden space-y-8">
      {/* Ambient glows */}
      <div className="glow-effect top-10 left-1/4 !bg-[radial-gradient(circle,rgba(99,102,241,0.15)_0%,rgba(0,0,0,0)_70%)] no-print"></div>

      <div className="max-w-5xl mx-auto space-y-6 relative z-10">
        <div>
          <h1 className="text-2xl font-extrabold text-[#1e2432] tracking-tight flex items-center gap-2">
            <span>📄</span> NAAC SSR Narrative Drafter
          </h1>
          <p className="text-xs text-slate-500 mt-1">
            Auto-generate comprehensive self-study report drafts for NAAC criteria by synthesizing multi-year direct attainments, approved CQI actions, and qualitative faculty reflections.
          </p>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-8 items-start no-print">
          {/* Settings Side Panel */}
          <div className="glass-panel p-6 rounded-3xl border border-slate-200 space-y-6 lg:col-span-1">
            <h2 className="text-xs font-extrabold uppercase tracking-wider text-[#198754]">Accreditation Parameters</h2>

            {/* Regulation Selection */}
            <div className="space-y-2">
              <label className="block text-[10px] font-bold text-slate-500 uppercase">1. Regulation Syllabus</label>
              {regsLoading ? (
                <div className="h-9 bg-slate-50 border border-slate-200 rounded-xl animate-pulse" />
              ) : (
                <select
                  value={selectedRegId}
                  onChange={(e) => setSelectedRegId(Number(e.target.value))}
                  className="w-full px-3 py-2 rounded-xl bg-slate-50 border border-slate-200 text-xs text-[#1e2432] font-bold"
                >
                  {regulations.map((r) => (
                    <option key={r.id} value={r.id}>
                      {r.code} ({r.year})
                    </option>
                  ))}
                </select>
              )}
            </div>

            {/* Criteria Selection */}
            <div className="space-y-2">
              <label className="block text-[10px] font-bold text-slate-500 uppercase">2. Target NAAC Criterion</label>
              <select
                value={selectedCriteria}
                onChange={(e) => setSelectedCriteria(e.target.value)}
                className="w-full px-3 py-2 rounded-xl bg-slate-50 border border-slate-200 text-xs text-[#1e2432] font-bold"
              >
                <option value="criterion_2_6">Criterion 2.6 - Attainment Evaluation</option>
                <option value="criterion_6_5">Criterion 6.5 - Internal Quality Assurance</option>
              </select>
            </div>

            {/* Academic Years Checklist */}
            <div className="space-y-2">
              <label className="block text-[10px] font-bold text-slate-500 uppercase">3. Years Span (Last 4 Years)</label>
              <div className="space-y-2 bg-white p-3 rounded-xl border border-slate-200">
                {["2024-2025", "2025-2026", "2026-2027", "2027-2028"].map((yr) => (
                  <label key={yr} className="flex items-center gap-2 text-xs text-slate-700 cursor-pointer font-bold">
                    <input
                      type="checkbox"
                      checked={selectedYears.includes(yr)}
                      onChange={() => handleToggleYear(yr)}
                      className="rounded border-slate-200 bg-slate-50 text-emerald-500 focus:ring-emerald-500 cursor-pointer"
                    />
                    {yr}
                  </label>
                ))}
              </div>
            </div>

            {/* Custom Guidelines */}
            <div className="space-y-2">
              <label className="block text-[10px] font-bold text-slate-500 uppercase">4. Optional Directives</label>
              <textarea
                value={guidance}
                onChange={(e) => setGuidance(e.target.value)}
                placeholder="e.g. Focus on peer tutoring, remedial test logs, and target threshold modifications..."
                rows={4}
                className="w-full px-3 py-2 rounded-xl bg-white border border-slate-200 focus:border-emerald-500 text-xs text-[#1e2432] focus:outline-none resize-none"
              />
            </div>

            <button
              onClick={handleGenerate}
              disabled={loading || regsLoading || !selectedRegId}
              className="w-full py-2.5 rounded-xl text-xs font-bold bg-[#198754] hover:bg-[#157347] text-white disabled:opacity-50 transition-all flex items-center justify-center gap-2 shadow-md shadow-emerald-600/25 cursor-pointer"
            >
              {loading ? (
                <>
                  <div className="h-3.5 w-3.5 border-2 border-white border-t-transparent rounded-full animate-spin"></div>
                  Drafting Narrative...
                </>
              ) : (
                "✍️ Draft NAAC SSR Narrative"
              )}
            </button>
          </div>

          {/* Results workspace */}
          <div className="lg:col-span-2 space-y-6">
            {draft ? (
              <div className="glass-panel p-8 rounded-3xl border border-slate-200 space-y-6 shadow-2xl relative flex flex-col max-h-[80vh]">
                {/* Actions Header */}
                <div className="flex justify-between items-center pb-4 border-b border-slate-200 shrink-0">
                  <span className="text-[10px] font-bold uppercase tracking-widest text-[#198754] bg-[#198754]/10 border border-[#198754]/30 px-2.5 py-1 rounded-full">
                    NAAC SSR Compliance Draft
                  </span>
                  <div className="flex gap-2">
                    <button
                      onClick={handleCopy}
                      className="px-3.5 py-1.5 rounded-xl text-xs font-bold bg-slate-50 border border-slate-200 text-slate-700 hover:bg-slate-100 hover:text-[#1e2432] transition-all flex items-center gap-1.5 cursor-pointer"
                    >
                      📋 Copy
                    </button>
                    <button
                      onClick={() => window.print()}
                      className="px-3.5 py-1.5 rounded-xl text-xs font-bold bg-[#198754] text-white hover:bg-[#157347] transition-all flex items-center gap-1.5 shadow-md shadow-emerald-600/20 cursor-pointer"
                    >
                      🖨️ Print SSR Report
                    </button>
                  </div>
                </div>

                {/* Markdown SSR Render - Dedicated Scrollable View */}
                <div className="prose prose-slate prose-xs prose-headings:text-[#1e2432] prose-strong:text-slate-900 prose-th:text-slate-900 prose-th:bg-slate-100 max-w-none text-slate-800 leading-relaxed font-serif space-y-4 overflow-y-auto custom-scrollbar pr-3 flex-1">
                  <ReactMarkdown remarkPlugins={[remarkGfm]}>{draft}</ReactMarkdown>
                </div>
              </div>
            ) : (
              <div className="h-96 glass-card rounded-3xl border border-slate-200 flex flex-col items-center justify-center text-center p-8 space-y-3">
                <span className="text-4xl">📄</span>
                <h3 className="font-bold text-slate-700">No Draft Generated Yet</h3>
                <p className="text-xs text-slate-500 max-w-sm">
                  Select regulation parameters and years on the left sidebar to generate a fully synthesised NAAC accreditation draft.
                </p>
              </div>
            )}
          </div>
        </div>

        {/* Print-Only Layout */}
        {draft && (
          <div className="hidden print:block bg-white text-black p-8 font-serif leading-relaxed text-sm">
            <div className="text-center border-b-2 border-black pb-4 mb-6 space-y-1">
              <h1 className="text-xl font-bold uppercase tracking-wide">NAAC SELF-STUDY REPORT (SSR) NARRATIVE DRAFT</h1>
              <p className="text-xs italic opacity-85">Generated by direct OBE direct attainment & cqi loop synthesis</p>
              <p className="text-xs font-mono">Academic Year Span: {selectedYears.join(", ")} | Regulation Code: {regulations.find(r => r.id === selectedRegId)?.code}</p>
            </div>
            
            <div className="prose max-w-none text-black font-serif space-y-4 print-ssr-markdown">
              <ReactMarkdown remarkPlugins={[remarkGfm]}>{draft}</ReactMarkdown>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
