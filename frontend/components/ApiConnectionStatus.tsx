"use client";

import { useEffect, useState } from "react";
import { getApiBase } from "@/lib/api";

export function ApiConnectionStatus() {
  const [apiUrl, setApiUrl] = useState<string>("Detecting...");
  const [envLabel, setEnvLabel] = useState<"Local" | "Live Production">("Local");

  useEffect(() => {
    const resolved = getApiBase();
    setApiUrl(resolved);
    const isLocal =
      typeof window !== "undefined" &&
      (window.location.hostname === "localhost" || window.location.hostname === "127.0.0.1");
    setEnvLabel(isLocal ? "Local" : "Live Production");
  }, []);

  return (
    <div className="flex items-center gap-4">
      <div className="w-3 h-3 rounded-full bg-emerald-500 animate-ping" />
      <div>
        <div className="flex items-center gap-2">
          <h4 className="text-base font-bold text-[#1e2432]">System Environment &amp; API Connection</h4>
          <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200">
            {envLabel}
          </span>
        </div>
        <p className="text-xs text-slate-500">
          Backend API Endpoint: <code className="text-[#0D6EFD] font-mono">{apiUrl}</code>
        </p>
      </div>
    </div>
  );
}
