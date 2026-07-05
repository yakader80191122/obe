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

  it("redirects to /login when api.me() rejects with a 401 on another route", async () => {
    pathnameMock.mockReturnValue("/org");
    meMock.mockRejectedValue(new Error("401"));
    render(<AuthGuard><div>child</div></AuthGuard>);
    await waitFor(() => expect(replace).toHaveBeenCalledWith("/login"));
  });
});
