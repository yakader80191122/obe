import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { UserTable, type UserRow } from "@/components/UserTable";

const users: UserRow[] = [
  { id: 1, email: "iqac@alpha.edu", role: "iqac", college_id: 1, is_active: true },
  { id: 2, email: "fac@alpha.edu", role: "faculty", college_id: 1, is_active: false },
];

describe("UserTable", () => {
  it("renders users with role and active state and a deactivate/activate action", () => {
    render(<UserTable users={users} onToggle={vi.fn()} onReset={vi.fn()} canManage />);
    expect(screen.getByText("iqac@alpha.edu")).toBeInTheDocument();
    expect(screen.getByText("fac@alpha.edu")).toBeInTheDocument();
    expect(screen.getByText(/inactive/i)).toBeInTheDocument();  // user 2
    expect(screen.getAllByText("Reset password").length).toBeGreaterThan(0);
  });

  it("hides Deactivate/Reset actions when canManage is false (HOD read-only view)", () => {
    render(<UserTable users={users} onToggle={vi.fn()} onReset={vi.fn()} canManage={false} />);
    expect(screen.queryByText("Deactivate")).not.toBeInTheDocument();
    expect(screen.queryByText("Activate")).not.toBeInTheDocument();
    expect(screen.queryByText("Reset password")).not.toBeInTheDocument();
  });

  it("shows Deactivate/Reset actions when canManage is true (IQAC caller)", () => {
    render(<UserTable users={users} onToggle={vi.fn()} onReset={vi.fn()} canManage={true} />);
    expect(screen.getByText("Deactivate")).toBeInTheDocument();
    expect(screen.getByText("Activate")).toBeInTheDocument();
  });
});
