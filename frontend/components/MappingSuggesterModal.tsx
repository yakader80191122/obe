import { useState, useEffect } from "react";
import { api } from "@/lib/api";

type SuggestedMapping = {
  co_id: number;
  target_id: number;
  weight: number;
  justification: string;
};

type MappingSuggestionResponse = {
  co_po_mappings: SuggestedMapping[];
  co_pso_mappings: SuggestedMapping[];
};

export function MappingSuggesterModal({
  courseId,
  onClose,
  onApply,
  coLabels,
  poLabels,
  psoLabels,
}: {
  courseId: number;
  onClose: () => void;
  onApply: (suggestions: MappingSuggestionResponse) => Promise<void>;
  coLabels: Record<number, string>;
  poLabels: Record<number, string>;
  psoLabels: Record<number, string>;
}) {
  const [loading, setLoading] = useState(false);
  const [applying, setApplying] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [suggestions, setSuggestions] = useState<MappingSuggestionResponse | null>(null);

  useEffect(() => {
    let active = true;
    if (Object.keys(poLabels).length === 0 && Object.keys(psoLabels).length === 0) {
      setErrorMsg("This regulation has no Program Outcomes (POs) or PSOs defined yet. Please add POs in Regulation Outcomes before generating suggestions.");
      return;
    }
    async function load() {
      setLoading(true);
      setErrorMsg(null);
      try {
        const res = await api.suggestMappings(courseId);
        if (active) setSuggestions(res);
      } catch (e: any) {
        if (active) setErrorMsg(e.message || "Failed to get mapping suggestions");
      } finally {
        if (active) setLoading(false);
      }
    }
    load();
    return () => { active = false; };
  }, [courseId, poLabels, psoLabels]);

  async function handleApplyClick() {
    if (!suggestions) return;
    setApplying(true);
    await onApply(suggestions);
    setApplying(false);
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-50 backdrop-blur-sm">
      <div className="bg-slate-50 border border-slate-300 rounded-2xl w-full max-w-3xl p-6 shadow-2xl flex flex-col max-h-[90vh]">
        <div className="flex justify-between items-center mb-6">
          <h2 className="text-xl font-bold text-[#1e2432] flex items-center gap-2">
            ✨ AI Mapping Suggester
          </h2>
          <button onClick={onClose} className="text-slate-500 hover:text-[#1e2432]">
            ✕
          </button>
        </div>

        <div className="flex-1 overflow-y-auto mb-4 min-h-[200px] custom-scrollbar">
          {errorMsg ? (
            <div className="p-4 rounded-xl border border-rose-200 bg-rose-50 text-rose-800 space-y-2">
              <p className="text-xs font-bold flex items-center gap-1.5">
                <span>⚠️</span> Mapping Notice
              </p>
              <p className="text-xs">{errorMsg}</p>
            </div>
          ) : loading ? (
            <div className="h-full flex flex-col items-center justify-center space-y-4">
              <div className="w-8 h-8 rounded-full border-2 border-[#423A8E]/30 border-t-purple-500 animate-spin mb-3"></div>
              <p className="text-sm font-bold text-[#423A8E] animate-pulse">Analyzing semantics and generating correlations...</p>
            </div>
          ) : suggestions ? (
            <div className="space-y-6">
              <p className="text-sm text-slate-500">
                The AI has suggested the following mappings based on semantic alignment.
              </p>
              
              {suggestions.co_po_mappings.length > 0 && (
                <div className="space-y-3">
                  <h3 className="text-sm font-bold text-slate-800">Suggested PO Mappings</h3>
                  {suggestions.co_po_mappings.map((mapping, i) => (
                    <div key={`po-${i}`} className="p-4 rounded-xl border border-slate-200 bg-white transition-all">
                      <div className="flex items-center gap-2 mb-2">
                        <span className="text-xs font-bold text-[#423A8E]">{coLabels[mapping.co_id] || `CO ${mapping.co_id}`}</span>
                        <span className="text-slate-500 text-xs">→</span>
                        <span className="text-xs font-bold text-[#0D6EFD]">{poLabels[mapping.target_id] || `PO ${mapping.target_id}`}</span>
                        <span className="ml-auto text-[10px] font-bold px-2 py-0.5 rounded bg-[#423A8E]/10 text-[#423A8E] border border-[#423A8E]/30">
                          Weight: {mapping.weight}
                        </span>
                      </div>
                      <p className="text-xs text-slate-500 italic">"{mapping.justification}"</p>
                    </div>
                  ))}
                </div>
              )}

              {suggestions.co_pso_mappings.length > 0 && (
                <div className="space-y-3 mt-6">
                  <h3 className="text-sm font-bold text-slate-800">Suggested PSO Mappings</h3>
                  {suggestions.co_pso_mappings.map((mapping, i) => (
                    <div key={`pso-${i}`} className="p-4 rounded-xl border border-slate-200 bg-white transition-all">
                      <div className="flex items-center gap-2 mb-2">
                        <span className="text-xs font-bold text-[#423A8E]">{coLabels[mapping.co_id] || `CO ${mapping.co_id}`}</span>
                        <span className="text-slate-500 text-xs">→</span>
                        <span className="text-xs font-bold text-green-400">{psoLabels[mapping.target_id] || `PSO ${mapping.target_id}`}</span>
                        <span className="ml-auto text-[10px] font-bold px-2 py-0.5 rounded bg-green-500/20 text-green-200 border border-green-500/30">
                          Weight: {mapping.weight}
                        </span>
                      </div>
                      <p className="text-xs text-slate-500 italic">"{mapping.justification}"</p>
                    </div>
                  ))}
                </div>
              )}

              {suggestions.co_po_mappings.length === 0 && suggestions.co_pso_mappings.length === 0 && (
                <div className="p-4 rounded-xl border border-slate-200 bg-white text-center">
                  <p className="text-sm text-slate-500">No strong correlations were found.</p>
                </div>
              )}
            </div>
          ) : (
            <div className="text-center p-8">
              <p className="text-slate-500">Failed to load suggestions.</p>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="flex justify-end gap-3 pt-4 border-t border-slate-200 mt-auto">
          <button
            onClick={onClose}
            className="px-4 py-2 rounded-xl text-xs font-bold text-slate-500 hover:text-[#1e2432]"
          >
            Cancel
          </button>
          <button
            onClick={handleApplyClick}
            disabled={!suggestions || applying}
            className="px-6 py-2 rounded-xl text-xs font-bold bg-green-600 hover:bg-green-500 text-white disabled:opacity-50 transition-all active:scale-95 flex items-center justify-center gap-2 min-w-[140px]"
          >
            {applying ? (
              <>
                <span className="w-4 h-4 rounded-full border-2 border-white/30 border-t-white animate-spin"></span>
                Applying...
              </>
            ) : (
              "Approve & Apply Mappings"
            )}
          </button>
        </div>
      </div>
    </div>
  );
}
