import { render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const { replace, pathnameMock, meMock } = vi.hoisted(() => ({
  replace: vi.fn(),
  pathnameMock: vi.fn(() => "/org"),
  meMock: vi.fn(),
}));

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn(), replace, prefetch: vi.fn() }),
  usePathname: () => pathnameMock(),
}));

vi.mock("@/lib/api", () => ({
  api: { me: meMock },
}));

import { AuthGuard } from "./AuthGuard";

describe("AuthGuard", () => {
  beforeEach(() => {
    replace.mockClear();
    meMock.mockReset();
  });

  it("skips the auth check and does not redirect when already on /login", () => {
    pathnameMock.mockReturnValue("/login");
    render(<AuthGuard><div>child</div></AuthGuard>);
    expect(screen.getByText("child")).toBeInTheDocument();
    expect(meMock).not.toHaveBeenCalled();
    expect(replace).not.toHaveBeenCalled();
  });

  it("skips the auth check and does not redirect when already on /signup", () => {
    pathnameMock.mockReturnValue("/signup");
    render(<AuthGuard><div>child</div></AuthGuard>);
    expect(screen.getByText("child")).toBeInTheDocument();
    expect(meMock).not.toHaveBeenCalled();
    expect(replace).not.toHaveBeenCalled();
  });

  it("skips the auth check on public landing, password reset, guide, and legal routes", () => {
    for (const publicPath of ["/", "/forgot-password", "/terms", "/privacy", "/security", "/guide"]) {
      meMock.mockClear();
      replace.mockClear();
      pathnameMock.mockReturnValue(publicPath);
      render(<AuthGuard><div>{publicPath}</div></AuthGuard>);
      expect(screen.getByText(publicPath)).toBeInTheDocument();
      expect(meMock).not.toHaveBeenCalled();
      expect(replace).not.toHaveBeenCalled();
    }
  });

  it("redirects to /login when api.me() rejects with a 401 on another route", async () => {
    pathnameMock.mockReturnValue("/org");
    meMock.mockRejectedValue(new Error("401"));
    render(<AuthGuard><div>child</div></AuthGuard>);
    await waitFor(() => expect(replace).toHaveBeenCalledWith("/login"));
  });

  it("redirects SUPER_ADMIN to /colleges when on a tenant route", async () => {
    pathnameMock.mockReturnValue("/dashboard");
    meMock.mockResolvedValue({ role: "SUPER_ADMIN" });
    render(<AuthGuard><div>child</div></AuthGuard>);
    await waitFor(() => expect(replace).toHaveBeenCalledWith("/colleges"));
  });

  it("does not redirect SUPER_ADMIN when already on /colleges", async () => {
    pathnameMock.mockReturnValue("/colleges");
    meMock.mockResolvedValue({ role: "SUPER_ADMIN" });
    render(<AuthGuard><div>child</div></AuthGuard>);
    await new Promise((resolve) => setTimeout(resolve, 50));
    expect(replace).not.toHaveBeenCalled();
  });

  it("redirects tenant users to /dashboard when accessing /colleges", async () => {
    pathnameMock.mockReturnValue("/colleges");
    meMock.mockResolvedValue({ role: "IQAC" });
    render(<AuthGuard><div>child</div></AuthGuard>);
    await waitFor(() => expect(replace).toHaveBeenCalledWith("/dashboard"));
  });

  it("does not redirect IQAC or HOD when on /org, /students, or /users", async () => {
    const roles = ["IQAC", "HOD"];
    const paths = ["/org", "/students", "/users"];

    for (const role of roles) {
      for (const path of paths) {
        replace.mockClear();
        pathnameMock.mockReturnValue(path);
        meMock.mockResolvedValue({ role });
        render(<AuthGuard><div>child</div></AuthGuard>);
        await new Promise((resolve) => setTimeout(resolve, 10));
        expect(replace).not.toHaveBeenCalled();
      }
    }
  });

  it("redirects FACULTY to /dashboard when accessing /org, /students, or /users", async () => {
    const paths = ["/org", "/students", "/users", "/org/departments", "/students/roster", "/users/settings"];

    for (const path of paths) {
      replace.mockClear();
      pathnameMock.mockReturnValue(path);
      meMock.mockResolvedValue({ role: "FACULTY" });
      render(<AuthGuard><div>child</div></AuthGuard>);
      await waitFor(() => expect(replace).toHaveBeenCalledWith("/dashboard"));
    }
  });

  it("does not redirect FACULTY when accessing permitted routes", async () => {
    const paths = ["/dashboard", "/courses", "/assessments", "/attainment", "/remediation", "/cqi"];

    for (const path of paths) {
      replace.mockClear();
      pathnameMock.mockReturnValue(path);
      meMock.mockResolvedValue({ role: "FACULTY" });
      render(<AuthGuard><div>child</div></AuthGuard>);
      await new Promise((resolve) => setTimeout(resolve, 10));
      expect(replace).not.toHaveBeenCalled();
    }
  });

  it("allows STUDENT_PORTAL / PARENT_PORTAL users on their own /students/[id] profile and self-service pages", async () => {
    const allowedPaths = ["/dashboard", "/students/42", "/timetable", "/lms", "/examinations", "/library", "/library/catalog", "/hostel", "/transport", "/campus-services", "/welfare"];
    for (const path of allowedPaths) {
      replace.mockClear();
      pathnameMock.mockReturnValue(path);
      meMock.mockResolvedValue({
        role: "faculty",
        portal_scope: "STUDENT",
        linked_student_id: 42,
      });
      render(<AuthGuard><div>child</div></AuthGuard>);
      await new Promise((resolve) => setTimeout(resolve, 10));
      expect(replace).not.toHaveBeenCalled();
    }
  });

  it("blocks STUDENT_PORTAL / PARENT_PORTAL users from other students or staff/admin pages", async () => {
    const blockedPaths = ["/students/99", "/students", "/org", "/users", "/hr", "/finance"];
    for (const path of blockedPaths) {
      replace.mockClear();
      pathnameMock.mockReturnValue(path);
      meMock.mockResolvedValue({
        role: "faculty",
        portal_scope: "PARENT",
        linked_student_id: 42,
      });
      render(<AuthGuard><div>child</div></AuthGuard>);
      await waitFor(() => expect(replace).toHaveBeenCalledWith("/students/42"));
    }
  });

  it("allows CUSTOM_STAFF on /students when sis.profiles.view permission is granted", async () => {
    replace.mockClear();
    pathnameMock.mockReturnValue("/students");
    meMock.mockResolvedValue({
      role: "faculty",
      portal_scope: "CUSTOM_STAFF",
      permissions: ["library.catalog.manage", "sis.profiles.view"],
    });
    render(<AuthGuard><div>child</div></AuthGuard>);
    await new Promise((resolve) => setTimeout(resolve, 10));
    expect(replace).not.toHaveBeenCalled();
  });
});

