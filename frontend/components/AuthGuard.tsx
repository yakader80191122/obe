"use client";
import { usePathname, useRouter } from "next/navigation";
import { useEffect } from "react";
import { api } from "@/lib/api";
import { isPublicAppRoute } from "@/lib/publicRoutes";

const isSelfServiceAllowed = (path: string, linkedStudentId?: number | null) => {
  if (path === "/dashboard") return true;
  if (linkedStudentId && (path === `/students/${linkedStudentId}` || path.startsWith(`/students/${linkedStudentId}/`))) {
    return true;
  }
  const selfPrefixes = ["/timetable", "/lms", "/examinations", "/library", "/hostel", "/transport", "/campus-services", "/welfare"];
  return selfPrefixes.some((prefix) => path === prefix || path.startsWith(prefix + "/"));
};

const hasPermInList = (perms: string[] | undefined, reqKey: string) => {
  if (!perms || perms.length === 0) return false;
  if (perms.includes("*")) return true;
  if (perms.includes(reqKey)) return true;
  const prefix = reqKey.split(".")[0];
  return perms.includes(`${prefix}.*`);
};

const isRestrictedForFaculty = (path: string, perms?: string[], portalScope?: string) => {
  const isCustom = portalScope === "CUSTOM_STAFF";
  const check = (prefix: string, permKey: string) => {
    const matches = path === prefix || path.startsWith(prefix + "/");
    if (!matches) return false;
    return isCustom ? !hasPermInList(perms, permKey) : true;
  };
  return (
    check("/org", "institution.config.manage") ||
    check("/students", "sis.profiles.view") ||
    check("/users", "institution.roles.manage")
  );
};

export function AuthGuard({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();

  useEffect(() => {
    if (isPublicAppRoute(pathname)) return;
    let active = true;
    api.me()
      .then((user) => {
        if (!active) return;
        const roleUpper = user.role?.toUpperCase();
        const portalScope = user.portal_scope?.toUpperCase();
        const linkedStudentId: number | null | undefined = user.linked_student_id;
        const isSuperAdmin = roleUpper === "SUPER_ADMIN";
        const isSelfPortal = portalScope === "STUDENT" || portalScope === "PARENT";

        if (isSuperAdmin) {
          const isAllowedSuperAdminRoute =
            pathname === "/colleges" ||
            pathname.startsWith("/colleges/") ||
            pathname === "/guide" ||
            pathname.startsWith("/guide/");
          if (!isAllowedSuperAdminRoute) {
            router.replace("/colleges");
          }
        } else {
          // Tenant-scoped user (IQAC, HOD, FACULTY, Custom Staff, Student, Parent)
          const isCollegesRoute = pathname === "/colleges" || pathname.startsWith("/colleges/");
          const isGuideRoute = pathname === "/guide" || pathname.startsWith("/guide/");
          const fallbackRoute =
            isSelfPortal && linkedStudentId ? `/students/${linkedStudentId}` : "/dashboard";

          if (isCollegesRoute || isGuideRoute || pathname === "/") {
            router.replace(fallbackRoute);
          } else if (isSelfPortal) {
            if (!isSelfServiceAllowed(pathname, linkedStudentId)) {
              router.replace(fallbackRoute);
            }
          } else if (
            roleUpper === "FACULTY" &&
            isRestrictedForFaculty(pathname, user.permissions, portalScope)
          ) {
            router.replace("/dashboard");
          }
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

