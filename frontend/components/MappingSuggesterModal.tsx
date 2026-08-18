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
  const [suggestions, setSuggestions] = useState<MappingSuggestionResponse | null>(null);

  useEffect(() => {
    let active = true;
    async function load() {
      setLoading(true);
      try {
        const res = await api.suggestMappings(courseId);
        if (active) setSuggestions(res);
      } catch (e: any) {
        if (active) alert("Failed to get mapping suggestions: " + e.message);
      } finally {
        if (active) setLoading(false);
      }
    }
    load();
    return () => { active = false; };
  }, [courseId]);

  async function handleApplyClick() {
    if (!suggestions) return;
    setApplying(true);
    await onApply(suggestions);
    setApplying(false);
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm">
      <div className="bg-slate-900 border border-slate-700 rounded-2xl w-full max-w-3xl p-6 shadow-2xl flex flex-col max-h-[90vh]">
        <div className="flex justify-between items-center mb-6">
          <h2 className="text-xl font-bold text-white flex items-center gap-2">
            ✨ AI Mapping Suggester
          </h2>
          <button onClick={onClose} className="text-slate-400 hover:text-white">
            ✕
          </button>
        </div>

        <div className="flex-1 overflow-y-auto mb-4 min-h-[200px] custom-scrollbar">
          {loading ? (
            <div className="h-full flex flex-col items-center justify-center space-y-4">
              <div className="w-8 h-8 rounded-full border-2 border-purple-500/30 border-t-purple-500 animate-spin mb-3"></div>
              <p className="text-sm font-bold text-purple-400 animate-pulse">Analyzing semantics and generating correlations...</p>
            </div>
          ) : suggestions ? (
            <div className="space-y-6">
              <p className="text-sm text-slate-400">
                The AI has suggested the following mappings based on semantic alignment.
              </p>
              
              {suggestions.co_po_mappings.length > 0 && (
                <div className="space-y-3">
                  <h3 className="text-sm font-bold text-slate-200">Suggested PO Mappings</h3>
                  {suggestions.co_po_mappings.map((mapping, i) => (
                    <div key={`po-${i}`} className="p-4 rounded-xl border border-slate-800 bg-slate-950 transition-all">
                      <div className="flex items-center gap-2 mb-2">
                        <span className="text-xs font-bold text-purple-400">{coLabels[mapping.co_id] || `CO ${mapping.co_id}`}</span>
                        <span className="text-slate-500 text-xs">→</span>
                        <span className="text-xs font-bold text-blue-400">{poLabels[mapping.target_id] || `PO ${mapping.target_id}`}</span>
                        <span className="ml-auto text-[10px] font-bold px-2 py-0.5 rounded bg-purple-500/20 text-purple-200 border border-purple-500/30">
                          Weight: {mapping.weight}
                        </span>
                      </div>
                      <p className="text-xs text-slate-400 italic">"{mapping.justification}"</p>
                    </div>
                  ))}
                </div>
              )}

              {suggestions.co_pso_mappings.length > 0 && (
                <div className="space-y-3 mt-6">
                  <h3 className="text-sm font-bold text-slate-200">Suggested PSO Mappings</h3>
                  {suggestions.co_pso_mappings.map((mapping, i) => (
                    <div key={`pso-${i}`} className="p-4 rounded-xl border border-slate-800 bg-slate-950 transition-all">
                      <div className="flex items-center gap-2 mb-2">
                        <span className="text-xs font-bold text-purple-400">{coLabels[mapping.co_id] || `CO ${mapping.co_id}`}</span>
                        <span className="text-slate-500 text-xs">→</span>
                        <span className="text-xs font-bold text-green-400">{psoLabels[mapping.target_id] || `PSO ${mapping.target_id}`}</span>
                        <span className="ml-auto text-[10px] font-bold px-2 py-0.5 rounded bg-green-500/20 text-green-200 border border-green-500/30">
                          Weight: {mapping.weight}
                        </span>
                      </div>
                      <p className="text-xs text-slate-400 italic">"{mapping.justification}"</p>
                    </div>
                  ))}
                </div>
              )}

              {suggestions.co_po_mappings.length === 0 && suggestions.co_pso_mappings.length === 0 && (
                <div className="p-4 rounded-xl border border-slate-800 bg-slate-950 text-center">
                  <p className="text-sm text-slate-400">No strong correlations were found.</p>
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
        <div className="flex justify-end gap-3 pt-4 border-t border-slate-800 mt-auto">
          <button
            onClick={onClose}
            className="px-4 py-2 rounded-xl text-xs font-bold text-slate-400 hover:text-white"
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
