"use client";

import { Suspense } from "react";
import { useSearchParams } from "next/navigation";
import { CqiWorkspace } from "@/components/CqiWorkspace";

function CqiPageContent() {
  const searchParams = useSearchParams();
  const initialTab = searchParams.get("tab") === "bos" ? "bos" : "cqi";
  return <CqiWorkspace initialTab={initialTab} />;
}

export default function GeneralCqiPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-[#f4f6fa] p-10 text-xs font-mono text-slate-500">
          Loading CQI &amp; BoS Governance Hub...
        </div>
      }
    >
      <CqiPageContent />
    </Suspense>
  );
}
