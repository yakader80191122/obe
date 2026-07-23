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
    api.me()
      .then((user) => {
        if (!active) return;
        const isSuperAdmin = user.role?.toUpperCase() === "SUPER_ADMIN";
        if (isSuperAdmin && !pathname.startsWith("/colleges")) {
          router.replace("/colleges");
        } else if (!isSuperAdmin && (pathname.startsWith("/colleges") || pathname === "/")) {
          router.replace("/dashboard");
        }
      })
      .catch((e: unknown) => {
        if (active && e instanceof Error && e.message === "401") {
          router.replace("/login");
        }
      });

    return () => { active = false; };
  }, [pathname, router]);

  return <>{children}</>;
}
