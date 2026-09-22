import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { CQIActionCard, type CQIAction } from "./CQIActionCard";

const draft: CQIAction = {
  id: 1, regulation_id: 1, term: "T", target_kind: "co", target_id: 2,
  target_code: "CO2", course_id: 5, observed_level: 1.0, target_level: 2.0,
  diagnosis: "weak on K3", action: "run a tutorial", status: "draft",
  provider: "groq", approved_by: null,
};

describe("CQIActionCard", () => {
  it("renders the gap and calls onApprove with edited text", () => {
    const onDecision = vi.fn();
    render(<CQIActionCard action={draft} onDecision={onDecision} />);
    expect(screen.getByText(/CO2/)).toBeInTheDocument();
    expect(screen.getByText(/1\.00/)).toBeInTheDocument();  // observed level
    expect(screen.getByText(/2\.00/)).toBeInTheDocument();  // target level
    const diagnosisField = screen.getByDisplayValue("weak on K3");
    fireEvent.change(diagnosisField, { target: { value: "EDITED DIAGNOSIS" } });
    fireEvent.click(screen.getByRole("button", { name: /approve/i }));
    expect(onDecision).toHaveBeenCalledWith(1, "approved", expect.objectContaining({
      diagnosis: "EDITED DIAGNOSIS", action: "run a tutorial",
    }));
  });

  it("shows a status badge for a decided action", () => {
    render(<CQIActionCard action={{ ...draft, status: "approved" }} onDecision={vi.fn()} />);
    expect(screen.getByText(/approved/i)).toBeInTheDocument();
  });

  it("calls onEscalateToBoS when escalate button is clicked", () => {
    const onEscalate = vi.fn();
    render(<CQIActionCard action={draft} onDecision={vi.fn()} onEscalateToBoS={onEscalate} />);
    const btn = screen.getByRole("button", { name: /escalate to bos/i });
    expect(btn).toBeInTheDocument();
    fireEvent.click(btn);
    expect(onEscalate).toHaveBeenCalledWith(draft);
  });
});
