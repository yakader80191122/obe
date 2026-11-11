"use client";

const STEPS = [
  { id: "draft", label: "Draft", tier: 1 },
  { id: "submitted", label: "Submitted", tier: 2 },
  { id: "module_coordinator", label: "Module Coordinator", tier: 3 },
  { id: "hod_approved", label: "HOD Approved", tier: 4 },
  { id: "bos_approved", label: "BoS Approved", tier: 5 },
];

export function WorkflowStepper({ currentState }: { currentState: string }) {
  const currentIndex = STEPS.findIndex((s) => s.id === currentState);
  const activeIdx = currentIndex >= 0 ? currentIndex : 0;

  return (
    <div className="w-full bg-slate-50 border border-slate-200 rounded-xl p-4 sm:p-6 mb-6">
      <div className="flex items-center justify-between mb-4">
        <h3 className="text-sm font-semibold text-slate-700 uppercase tracking-wider">
          Approval Governance Workflow (5-Tier)
        </h3>
        <span className="text-xs px-2.5 py-1 rounded-full font-medium border bg-slate-100 text-[#423A8E] border-[#423A8E]/30">
          Tier {activeIdx + 1} of 5
        </span>
      </div>

      <div className="relative flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 sm:gap-0">
        {/* Connecting progress line */}
        <div className="hidden sm:block absolute top-1/2 left-0 right-0 h-0.5 bg-slate-100 -translate-y-1/2 z-0" />
        <div
          className="hidden sm:block absolute top-1/2 left-0 h-0.5 bg-indigo-500 -translate-y-1/2 z-0 transition-all duration-300"
          style={{ width: `${(activeIdx / (STEPS.length - 1)) * 100}%` }}
        />

        {STEPS.map((step, idx) => {
          const isCompleted = idx < activeIdx;
          const isCurrent = idx === activeIdx;
          const isPending = idx > activeIdx;

          return (
            <div
              key={step.id}
              className="relative z-10 flex flex-row sm:flex-col items-center gap-3 sm:gap-2 w-full sm:w-auto"
            >
              <div
                className={`w-8 h-8 rounded-full flex items-center justify-center text-xs font-bold transition-all ${
                  isCompleted
                    ? "bg-emerald-500 text-slate-950 ring-4 ring-emerald-500/20"
                    : isCurrent
                    ? "bg-[#423A8E] text-white ring-4 ring-indigo-500/30 animate-pulse"
                    : "bg-slate-100 text-slate-500 border border-slate-300"
                }`}
              >
                {isCompleted ? "✓" : step.tier}
              </div>

              <div className="flex flex-col sm:items-center">
                <span
                  className={`text-xs font-medium ${
                    isCurrent
                      ? "text-[#423A8E] font-semibold"
                      : isCompleted
                      ? "text-[#198754]"
                      : "text-slate-500"
                  }`}
                >
                  {step.label}
                </span>
                <span className="text-[10px] text-slate-600">
                  {isCompleted
                    ? "Passed"
                    : isCurrent
                    ? "Current Stage"
                    : "Pending"}
                </span>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
