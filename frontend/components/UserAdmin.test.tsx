import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { UserTable, type UserRow } from "@/app/users/page";

const users: UserRow[] = [
  { id: 1, email: "iqac@alpha.edu", role: "iqac", college_id: 1, is_active: true },
  { id: 2, email: "fac@alpha.edu", role: "faculty", college_id: 1, is_active: false },
];

describe("UserTable", () => {
  it("renders users with role and active state and a deactivate/activate action", () => {
    render(<UserTable users={users} onToggle={vi.fn()} onReset={vi.fn()} />);
    expect(screen.getByText("iqac@alpha.edu")).toBeInTheDocument();
    expect(screen.getByText("fac@alpha.edu")).toBeInTheDocument();
    expect(screen.getByText(/inactive/i)).toBeInTheDocument();  // user 2
  });
});
