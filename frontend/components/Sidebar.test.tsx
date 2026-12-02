import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const { pathnameMock, pushMock, meMock } = vi.hoisted(() => ({
  pathnameMock: vi.fn(() => "/dashboard"),
  pushMock: vi.fn(),
  meMock: vi.fn(),
}));

vi.mock("next/navigation", () => ({
  usePathname: () => pathnameMock(),
  useRouter: () => ({ push: pushMock, replace: vi.fn(), prefetch: vi.fn() }),
}));

vi.mock("next/link", () => ({
  default: ({
    href,
    children,
    className,
    title,
  }: {
    href: string;
    children: React.ReactNode;
    className?: string;
    title?: string;
  }) => (
    <a href={href} className={className} title={title}>
      {children}
    </a>
  ),
}));

vi.mock("@/lib/api", () => ({
  api: {
    me: meMock,
    logout: vi.fn(),
  },
}));

vi.mock("./ExcelSyncModal", () => ({
  ExcelSyncModal: () => null,
}));

import { Sidebar } from "./Sidebar";

const adminUser = {
  id: 1,
  email: "iqac@demo.edu",
  role: "IQAC",
  college_id: 1,
  college_name: "Demo Engineering College",
  college_code: "DEC",
};

describe("Sidebar dropdown navigation", () => {
  beforeEach(() => {
    pushMock.mockClear();
    meMock.mockReset();
    meMock.mockResolvedValue(adminUser);
  });

  it("keeps category dropdowns collapsed on /dashboard and expands one accordion group at a time", async () => {
    pathnameMock.mockReturnValue("/dashboard");
    render(
      <Sidebar>
        <div>workspace</div>
      </Sidebar>
    );

    const academicsBtn = await screen.findByRole("button", { name: /Academics & Timetable/i });
    const financeGroupBtn = screen.getByRole("button", { name: /Campus & Finance/i });

    expect(screen.getByText("Dashboard Hub")).toBeInTheDocument();
    expect(academicsBtn).toHaveAttribute("aria-expanded", "false");
    expect(screen.queryByText("Timetable & Course Reg")).not.toBeInTheDocument();

    fireEvent.click(academicsBtn);
    expect(academicsBtn).toHaveAttribute("aria-expanded", "true");
    expect(screen.getByText("Timetable & Course Reg")).toBeInTheDocument();

    fireEvent.click(financeGroupBtn);
    expect(financeGroupBtn).toHaveAttribute("aria-expanded", "true");
    expect(academicsBtn).toHaveAttribute("aria-expanded", "false");
    expect(screen.getByText("Fees & Finance")).toBeInTheDocument();
    expect(screen.queryByText("Timetable & Course Reg")).not.toBeInTheDocument();
  });

  it("auto-expands the active dropdown group for the current route and supports quick search", async () => {
    pathnameMock.mockReturnValue("/timetable");
    render(
      <Sidebar>
        <div>timetable</div>
      </Sidebar>
    );

    const academicsBtn = await screen.findByRole("button", { name: /Academics & Timetable/i });
    await waitFor(() => expect(academicsBtn).toHaveAttribute("aria-expanded", "true"));
    expect(screen.getByText("Timetable & Course Reg")).toBeInTheDocument();

    const searchInput = screen.getByPlaceholderText("Quick find module...");
    fireEvent.change(searchInput, { target: { value: "payroll" } });

    expect(screen.getByText("HR, Leave & Payroll")).toBeInTheDocument();
    expect(screen.queryByText("Timetable & Course Reg")).not.toBeInTheDocument();
  });

  it("renders direct Sidebar links for PO / PEO / YoY Trends and BoS Curriculum Log", async () => {
    pathnameMock.mockReturnValue("/attainment/trends");
    render(
      <Sidebar>
        <div>trends</div>
      </Sidebar>
    );

    const trendsLink = await screen.findByRole("link", { name: /PO \/ PEO \/ YoY Trends/i });
    expect(trendsLink).toHaveAttribute("href", "/attainment/trends");

    const qualityGroupBtn = screen.getByRole("button", { name: /Quality, NAAC & Research/i });
    fireEvent.click(qualityGroupBtn);
    const bosLink = await screen.findByRole("link", { name: /BoS Curriculum Log/i });
    expect(bosLink).toHaveAttribute("href", "/cqi/bos");

    const structureGroupBtn = screen.getByRole("button", { name: /Structure & Users/i });
    fireEvent.click(structureGroupBtn);
    const facultyLink = await screen.findByRole("link", { name: /Faculty Directory/i });
    expect(facultyLink).toHaveAttribute("href", "/faculty");
  });
});

