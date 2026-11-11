import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { UserTable, type UserRow } from "@/components/UserTable";

const users: UserRow[] = [
  { id: 1, email: "iqac@alpha.edu", role: "iqac", college_id: 1, is_active: true },
  {
    id: 2,
    email: "fac@alpha.edu",
    role: "faculty",
    college_id: 1,
    is_active: false,
    full_name: "Dr. Meera Nair",
    phone: "+91 9876543210",
    employee_code: "FAC-101",
    department_name: "Computer Science",
    designation: "Associate Professor",
    highest_qualification: "Ph.D (CSE)",
    specialization: "Artificial Intelligence",
    experience_years: 9.5,
    phd_awarded: true,
    net_set_qualified: true,
  },
];

describe("UserTable", () => {
  it("renders users with role and active state and a suspend/activate action", () => {
    render(<UserTable users={users} onToggle={vi.fn()} onReset={vi.fn()} canManage />);
    expect(screen.getByText("iqac@alpha.edu")).toBeInTheDocument();
    expect(screen.getByText("fac@alpha.edu")).toBeInTheDocument();
    expect(screen.getByText("Dr. Meera Nair")).toBeInTheDocument();
    expect(screen.getByText("+91 9876543210")).toBeInTheDocument();
    expect(screen.getByText("FAC-101")).toBeInTheDocument();
    expect(screen.getByText("Computer Science")).toBeInTheDocument();
    expect(screen.getByText("Ph.D (CSE)")).toBeInTheDocument();
    expect(screen.getByText(/Artificial Intelligence/)).toBeInTheDocument();
    expect(screen.getByText("Ph.D")).toBeInTheDocument();
    expect(screen.getByText("NET/SET")).toBeInTheDocument();
    expect(screen.getByText(/suspended/i)).toBeInTheDocument(); // user 2
    expect(screen.getAllByText("Reset Password").length).toBeGreaterThan(0);
  });

  it("hides Suspend/Reset/Edit actions when canManage is false (HOD read-only view)", () => {
    render(
      <UserTable
        users={users}
        onToggle={vi.fn()}
        onReset={vi.fn()}
        onEditDetails={vi.fn()}
        canManage={false}
      />
    );
    expect(screen.queryByText("Suspend")).not.toBeInTheDocument();
    expect(screen.queryByText("Activate")).not.toBeInTheDocument();
    expect(screen.queryByText("Reset Password")).not.toBeInTheDocument();
    expect(screen.queryByText("Edit Details")).not.toBeInTheDocument();
  });

  it("shows Suspend/Reset/Edit actions when canManage is true and triggers Edit Details", () => {
    const onEdit = vi.fn();
    render(
      <UserTable users={users} onToggle={vi.fn()} onReset={vi.fn()} onEditDetails={onEdit} canManage={true} />
    );
    expect(screen.getByText("Suspend")).toBeInTheDocument();
    expect(screen.getByText("Activate")).toBeInTheDocument();
    const editButtons = screen.getAllByText("Edit Details");
    expect(editButtons.length).toBe(2);
    fireEvent.click(editButtons[1]);
    expect(onEdit).toHaveBeenCalledWith(users[1]);
  });
});
