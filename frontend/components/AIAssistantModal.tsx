import { useState } from "react";
import { api } from "@/lib/api";

type CODraft = {
  code: string;
  statement: string;
  bloom: string;
  justification: string;
  po_mappings?: { po_code: string; weight: number }[];
};

export function AIAssistantModal({
  courseId,
  existingCos,
  onClose,
  onApply,
}: {
  courseId: number;
  existingCos: { code: string; statement: string }[];
  onClose: () => void;
  onApply: (drafts: CODraft[]) => Promise<void>;
}) {
  const [tab, setTab] = useState<"generate" | "refine">("generate");
  const [syllabus, setSyllabus] = useState("");
  const [selectedCosToRefine, setSelectedCosToRefine] = useState<string[]>([]);
  const [loading, setLoading] = useState(false);
  const [applying, setApplying] = useState(false);
  const [drafts, setDrafts] = useState<CODraft[]>([]);
  const [selectedDrafts, setSelectedDrafts] = useState<Set<number>>(new Set());

  async function handleApplyClick() {
    setApplying(true);
    await onApply(drafts.filter((_, i) => selectedDrafts.has(i)));
    setApplying(false);
  }

  async function handleGenerate() {
    if (!syllabus.trim()) {
      alert("Please enter course syllabus topics or units before clicking Generate.");
      return;
    }
    setLoading(true);
    try {
      const res = await api.generateCos(courseId, syllabus);
      setDrafts(res);
      setSelectedDrafts(new Set(res.map((_: any, i: number) => i)));
    } catch (e: any) {
      alert("Failed to generate COs: " + e.message);
    } finally {
      setLoading(false);
    }
  }

  async function handleRefine() {
    if (selectedCosToRefine.length === 0) return;
    setLoading(true);
    try {
      const res = await api.refineCos(courseId, selectedCosToRefine);
      setDrafts(res);
      setSelectedDrafts(new Set(res.map((_: any, i: number) => i)));
    } catch (e: any) {
      alert("Failed to refine COs: " + e.message);
    } finally {
      setLoading(false);
    }
  }

  function toggleDraft(index: number) {
    const next = new Set(selectedDrafts);
    if (next.has(index)) next.delete(index);
    else next.add(index);
    setSelectedDrafts(next);
  }

  function toggleCoToRefine(statement: string) {
    if (selectedCosToRefine.includes(statement)) {
      setSelectedCosToRefine(selectedCosToRefine.filter((s) => s !== statement));
    } else {
      setSelectedCosToRefine([...selectedCosToRefine, statement]);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-50 backdrop-blur-sm">
      <div className="bg-slate-50 border border-slate-300 rounded-2xl w-full max-w-3xl p-6 shadow-2xl flex flex-col max-h-[90vh]">
        <div className="flex justify-between items-center mb-6">
          <h2 className="text-xl font-bold text-[#1e2432] flex items-center gap-2">
            ✨ AI Course Outcome Assistant
          </h2>
          <button onClick={onClose} className="text-slate-500 hover:text-[#1e2432]">
            ✕
          </button>
        </div>

        {/* Tabs */}
        <div className="flex gap-4 border-b border-slate-200 mb-6">
          <button
            className={`pb-2 text-sm font-bold ${
              tab === "generate"
                ? "text-[#423A8E] border-b-2 border-[#423A8E]"
                : "text-slate-500 hover:text-slate-700"
            }`}
            onClick={() => { setTab("generate"); setDrafts([]); }}
          >
            Generate from Syllabus
          </button>
          <button
            className={`pb-2 text-sm font-bold ${
              tab === "refine"
                ? "text-[#423A8E] border-b-2 border-[#423A8E]"
                : "text-slate-500 hover:text-slate-700"
            }`}
            onClick={() => { setTab("refine"); setDrafts([]); }}
          >
            Refine Existing COs
          </button>
        </div>

        {/* Inputs */}
        <div className="flex-1 overflow-y-auto mb-4 min-h-[200px] custom-scrollbar">
          {drafts.length === 0 ? (
            tab === "generate" ? (
              <div className="space-y-4 animate-in fade-in duration-300">
                <p className="text-sm text-slate-500">
                  Paste your course syllabus, topics list, or description below. The AI will generate 4-6 measurable Course Outcomes.
                </p>
                <div className="relative">
                  <textarea
                    value={syllabus}
                    onChange={(e) => setSyllabus(e.target.value)}
                    disabled={loading}
                    placeholder="e.g. Unit 1: Introduction to Python. Variables, Data Types, Control Flow..."
                    className="w-full h-48 px-4 py-3 rounded-2xl bg-white border border-slate-200 focus:border-[#423A8E] focus:ring-1 focus:ring-purple-500 text-sm text-slate-800 resize-none transition-all disabled:opacity-50"
                  />
                  {loading && (
                    <div className="absolute inset-0 bg-white backdrop-blur-[2px] rounded-2xl flex flex-col items-center justify-center border border-[#423A8E]/30">
                      <div className="w-8 h-8 rounded-full border-2 border-[#423A8E]/30 border-t-purple-500 animate-spin mb-3"></div>
                      <p className="text-sm font-bold text-[#423A8E] animate-pulse">Generating Outcomes...</p>
                    </div>
                  )}
                </div>
                <button
                  onClick={handleGenerate}
                  disabled={!syllabus.trim() || loading}
                  className="px-6 py-2.5 rounded-xl text-sm font-bold bg-[#423A8E] hover:bg-[#352e75] text-white disabled:opacity-50 transition-all active:scale-95 flex items-center justify-center gap-2 w-full sm:w-auto"
                >
                  {loading ? "Please wait..." : "✨ Generate COs"}
                </button>
              </div>
            ) : (
              <div className="space-y-4 animate-in fade-in duration-300">
                <p className="text-sm text-slate-500">
                  Select existing Course Outcomes to refine. The AI will rewrite them using active verbs and appropriate Bloom's levels.
                </p>
                <div className="relative">
                  {existingCos.length === 0 ? (
                    <div className="p-8 text-center bg-white rounded-2xl border border-slate-200 border-dashed">
                      <p className="text-slate-500 text-sm">No existing COs found.</p>
                    </div>
                  ) : (
                    <div className="space-y-2 max-h-60 overflow-y-auto custom-scrollbar pr-2">
                      {existingCos.map((co) => (
                        <label key={co.code} className="flex items-start gap-4 p-4 rounded-xl bg-white border border-slate-200 cursor-pointer hover:border-[#423A8E]/50 transition-colors group">
                          <input
                            type="checkbox"
                            disabled={loading}
                            checked={selectedCosToRefine.includes(co.statement)}
                            onChange={() => toggleCoToRefine(co.statement)}
                            className="mt-1 w-4 h-4 rounded border-slate-300 text-purple-600 focus:ring-purple-600 focus:ring-offset-slate-950"
                          />
                          <div>
                            <span className="text-xs font-bold text-[#423A8E] block mb-1">{co.code}</span>
                            <span className="text-sm text-slate-700 group-hover:text-[#1e2432] transition-colors">{co.statement}</span>
                          </div>
                        </label>
                      ))}
                    </div>
                  )}
                  {loading && (
                    <div className="absolute inset-0 bg-white backdrop-blur-[2px] rounded-2xl flex flex-col items-center justify-center border border-[#423A8E]/30 z-10">
                      <div className="w-8 h-8 rounded-full border-2 border-[#423A8E]/30 border-t-purple-500 animate-spin mb-3"></div>
                      <p className="text-sm font-bold text-[#423A8E] animate-pulse">Refining Outcomes...</p>
                    </div>
                  )}
                </div>
                <button
                  onClick={handleRefine}
                  disabled={selectedCosToRefine.length === 0 || loading}
                  className="px-6 py-2.5 rounded-xl text-sm font-bold bg-[#423A8E] hover:bg-[#352e75] text-white disabled:opacity-50 transition-all active:scale-95 mt-2 flex items-center justify-center gap-2 w-full sm:w-auto"
                >
                  {loading ? "Please wait..." : "✨ Refine Selected"}
                </button>
              </div>
            )
          ) : (
            <div className="space-y-4">
              <h3 className="text-sm font-bold text-slate-800">AI Suggested Drafts</h3>
              <p className="text-xs text-slate-500">Select the ones you want to apply to your course.</p>
              <div className="space-y-3">
                {drafts.map((draft, i) => (
                  <label key={i} className={`flex items-start gap-4 p-4 rounded-xl border ${selectedDrafts.has(i) ? 'border-[#423A8E] bg-[#423A8E]/10' : 'border-slate-200 bg-white'} cursor-pointer transition-all`}>
                    <input
                      type="checkbox"
                      checked={selectedDrafts.has(i)}
                      onChange={() => toggleDraft(i)}
                      className="mt-1"
                    />
                    <div className="flex-1 space-y-1">
                      <div className="flex items-center gap-2">
                        <span className="text-xs font-bold text-[#423A8E]">{draft.code}</span>
                        <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500 px-2 py-0.5 rounded bg-slate-100 border border-slate-300">
                          {draft.bloom.toUpperCase()}
                        </span>
                      </div>
                      <p className="text-sm font-semibold text-[#1e2432]">{draft.statement}</p>
                      <p className="text-xs text-slate-500 italic mt-2">"{draft.justification}"</p>
                      {draft.po_mappings && draft.po_mappings.length > 0 && (
                        <div className="mt-3 flex flex-wrap gap-2">
                          {draft.po_mappings.map((mapping, idx) => (
                            <span key={idx} className="text-[10px] font-bold px-2 py-1 rounded-md bg-[#0D6EFD]/10 border border-blue-500/20 text-[#0D6EFD]">
                              {mapping.po_code}: <span className="text-[#1e2432]">{mapping.weight}</span>
                            </span>
                          ))}
                        </div>
                      )}
                    </div>
                  </label>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Footer */}
        {drafts.length > 0 && (
          <div className="flex justify-end gap-3 pt-4 border-t border-slate-200 mt-auto">
            <button
              onClick={() => setDrafts([])}
              className="px-4 py-2 rounded-xl text-xs font-bold text-slate-500 hover:text-[#1e2432]"
            >
              Discard
            </button>
            <button
              onClick={handleApplyClick}
              disabled={selectedDrafts.size === 0 || applying}
              className="px-6 py-2 rounded-xl text-xs font-bold bg-green-600 hover:bg-green-500 text-white disabled:opacity-50 transition-all active:scale-95 flex items-center justify-center gap-2 min-w-[140px]"
            >
              {applying ? (
                <>
                  <span className="w-4 h-4 rounded-full border-2 border-white/30 border-t-white animate-spin"></span>
                  Applying...
                </>
              ) : (
                `Apply ${selectedDrafts.size} Selected`
              )}
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
