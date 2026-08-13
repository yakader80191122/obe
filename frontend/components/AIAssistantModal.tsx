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
    if (!syllabus.trim()) return;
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
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm">
      <div className="bg-slate-900 border border-slate-700 rounded-2xl w-full max-w-3xl p-6 shadow-2xl flex flex-col max-h-[90vh]">
        <div className="flex justify-between items-center mb-6">
          <h2 className="text-xl font-bold text-white flex items-center gap-2">
            ✨ AI Course Outcome Assistant
          </h2>
          <button onClick={onClose} className="text-slate-400 hover:text-white">
            ✕
          </button>
        </div>

        {/* Tabs */}
        <div className="flex gap-4 border-b border-slate-800 mb-6">
          <button
            className={`pb-2 text-sm font-bold ${
              tab === "generate"
                ? "text-purple-400 border-b-2 border-purple-500"
                : "text-slate-500 hover:text-slate-300"
            }`}
            onClick={() => { setTab("generate"); setDrafts([]); }}
          >
            Generate from Syllabus
          </button>
          <button
            className={`pb-2 text-sm font-bold ${
              tab === "refine"
                ? "text-purple-400 border-b-2 border-purple-500"
                : "text-slate-500 hover:text-slate-300"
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
                <p className="text-sm text-slate-400">
                  Paste your course syllabus, topics list, or description below. The AI will generate 4-6 measurable Course Outcomes.
                </p>
                <div className="relative">
                  <textarea
                    value={syllabus}
                    onChange={(e) => setSyllabus(e.target.value)}
                    disabled={loading}
                    placeholder="e.g. Unit 1: Introduction to Python. Variables, Data Types, Control Flow..."
                    className="w-full h-48 px-4 py-3 rounded-2xl bg-slate-950 border border-slate-800 focus:border-purple-500 focus:ring-1 focus:ring-purple-500 text-sm text-slate-200 resize-none transition-all disabled:opacity-50"
                  />
                  {loading && (
                    <div className="absolute inset-0 bg-slate-950/50 backdrop-blur-[2px] rounded-2xl flex flex-col items-center justify-center border border-purple-500/20">
                      <div className="w-8 h-8 rounded-full border-2 border-purple-500/30 border-t-purple-500 animate-spin mb-3"></div>
                      <p className="text-sm font-bold text-purple-400 animate-pulse">Generating Outcomes...</p>
                    </div>
                  )}
                </div>
                <button
                  onClick={handleGenerate}
                  disabled={!syllabus.trim() || loading}
                  className="px-6 py-2.5 rounded-xl text-sm font-bold bg-purple-600 hover:bg-purple-500 text-white disabled:opacity-50 transition-all active:scale-95 flex items-center justify-center gap-2 w-full sm:w-auto"
                >
                  {loading ? "Please wait..." : "✨ Generate COs"}
                </button>
              </div>
            ) : (
              <div className="space-y-4 animate-in fade-in duration-300">
                <p className="text-sm text-slate-400">
                  Select existing Course Outcomes to refine. The AI will rewrite them using active verbs and appropriate Bloom's levels.
                </p>
                <div className="relative">
                  {existingCos.length === 0 ? (
                    <div className="p-8 text-center bg-slate-950/50 rounded-2xl border border-slate-800 border-dashed">
                      <p className="text-slate-500 text-sm">No existing COs found.</p>
                    </div>
                  ) : (
                    <div className="space-y-2 max-h-60 overflow-y-auto custom-scrollbar pr-2">
                      {existingCos.map((co) => (
                        <label key={co.code} className="flex items-start gap-4 p-4 rounded-xl bg-slate-950 border border-slate-800 cursor-pointer hover:border-purple-500/50 transition-colors group">
                          <input
                            type="checkbox"
                            disabled={loading}
                            checked={selectedCosToRefine.includes(co.statement)}
                            onChange={() => toggleCoToRefine(co.statement)}
                            className="mt-1 w-4 h-4 rounded border-slate-700 text-purple-600 focus:ring-purple-600 focus:ring-offset-slate-950"
                          />
                          <div>
                            <span className="text-xs font-bold text-purple-400 block mb-1">{co.code}</span>
                            <span className="text-sm text-slate-300 group-hover:text-white transition-colors">{co.statement}</span>
                          </div>
                        </label>
                      ))}
                    </div>
                  )}
                  {loading && (
                    <div className="absolute inset-0 bg-slate-950/50 backdrop-blur-[2px] rounded-2xl flex flex-col items-center justify-center border border-purple-500/20 z-10">
                      <div className="w-8 h-8 rounded-full border-2 border-purple-500/30 border-t-purple-500 animate-spin mb-3"></div>
                      <p className="text-sm font-bold text-purple-400 animate-pulse">Refining Outcomes...</p>
                    </div>
                  )}
                </div>
                <button
                  onClick={handleRefine}
                  disabled={selectedCosToRefine.length === 0 || loading}
                  className="px-6 py-2.5 rounded-xl text-sm font-bold bg-purple-600 hover:bg-purple-500 text-white disabled:opacity-50 transition-all active:scale-95 mt-2 flex items-center justify-center gap-2 w-full sm:w-auto"
                >
                  {loading ? "Please wait..." : "✨ Refine Selected"}
                </button>
              </div>
            )
          ) : (
            <div className="space-y-4">
              <h3 className="text-sm font-bold text-slate-200">AI Suggested Drafts</h3>
              <p className="text-xs text-slate-400">Select the ones you want to apply to your course.</p>
              <div className="space-y-3">
                {drafts.map((draft, i) => (
                  <label key={i} className={`flex items-start gap-4 p-4 rounded-xl border ${selectedDrafts.has(i) ? 'border-purple-500 bg-purple-500/10' : 'border-slate-800 bg-slate-950'} cursor-pointer transition-all`}>
                    <input
                      type="checkbox"
                      checked={selectedDrafts.has(i)}
                      onChange={() => toggleDraft(i)}
                      className="mt-1"
                    />
                    <div className="flex-1 space-y-1">
                      <div className="flex items-center gap-2">
                        <span className="text-xs font-bold text-purple-400">{draft.code}</span>
                        <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 px-2 py-0.5 rounded bg-slate-800 border border-slate-700/50">
                          {draft.bloom.toUpperCase()}
                        </span>
                      </div>
                      <p className="text-sm font-semibold text-white">{draft.statement}</p>
                      <p className="text-xs text-slate-500 italic mt-2">"{draft.justification}"</p>
                      {draft.po_mappings && draft.po_mappings.length > 0 && (
                        <div className="mt-3 flex flex-wrap gap-2">
                          {draft.po_mappings.map((mapping, idx) => (
                            <span key={idx} className="text-[10px] font-bold px-2 py-1 rounded-md bg-blue-500/10 border border-blue-500/20 text-blue-300">
                              {mapping.po_code}: <span className="text-white">{mapping.weight}</span>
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
          <div className="flex justify-end gap-3 pt-4 border-t border-slate-800 mt-auto">
            <button
              onClick={() => setDrafts([])}
              className="px-4 py-2 rounded-xl text-xs font-bold text-slate-400 hover:text-white"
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
