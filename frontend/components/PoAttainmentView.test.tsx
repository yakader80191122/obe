import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { PoAttainmentView } from "./PoAttainmentView";

describe("PoAttainmentView", () => {
  it("shows an empty-state when no POs or PSOs are defined", () => {
    render(<PoAttainmentView data={{ pos: [], psos: [] }} />);
    expect(screen.getByText(/no program outcomes defined/i)).toBeInTheDocument();
    expect(screen.queryByText("Program Outcomes")).toBeNull();
  });

  it("renders PO/PSO rows with level and a dash for null", () => {
    render(<PoAttainmentView data={{
      pos: [{ id: 1, code: "PO1", level: 2.1666 }, { id: 2, code: "PO2", level: null }],
      psos: [{ id: 5, code: "PSO1", level: 1.5 }],
    }} />);
    expect(screen.getByText("PO1")).toBeInTheDocument();
    expect(screen.getAllByText(/2\.17/)[0]).toBeInTheDocument();
    expect(screen.getAllByText(/—/)[0]).toBeInTheDocument();
    expect(screen.getByText("PSO1")).toBeInTheDocument();
    expect(screen.getAllByText(/1\.50/)[0]).toBeInTheDocument();
  });

  it("shows a per-section empty note when only one of PO/PSO is defined", () => {
    render(<PoAttainmentView data={{
      pos: [{ id: 1, code: "PO1", level: 2.0 }],
      psos: [],
    }} />);
    // Both section headers render; the PSO section shows its own empty note.
    expect(screen.getByText(/Program Outcomes \(PO\)/)).toBeInTheDocument();
    expect(screen.getByText(/Program-Specific Outcomes \(PSO\)/)).toBeInTheDocument();
    expect(screen.getByText(/none defined for this regulation yet/i)).toBeInTheDocument();
  });
});
