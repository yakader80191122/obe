"use client";
import { usePathname, useRouter } from "next/navigation";
import { useEffect } from "react";
import { api } from "@/lib/api";

export function AuthGuard({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();
  useEffect(() => {
    if (pathname === "/login") return;
    let active = true;
    api.me().catch((e: unknown) => {
      if (active && e instanceof Error && e.message === "401") router.replace("/login");
    });
    return () => { active = false; };
  }, [pathname, router]);
  return <>{children}</>;
}
