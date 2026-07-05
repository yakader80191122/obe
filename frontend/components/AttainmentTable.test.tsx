import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { AttainmentTable } from "./AttainmentTable";

describe("AttainmentTable", () => {
  it("renders CO rows with level and a dash for null", () => {
    render(<AttainmentTable rows={[
      { co_id: 1, code: "CO1", level: 2.0, internal_level: 2, external_level: 2,
        internal_pct: 66.7, external_pct: 66.7, students_internal: 3, students_external: 3 },
      { co_id: 2, code: "CO2", level: null, internal_level: null, external_level: null,
        internal_pct: null, external_pct: null, students_internal: 0, students_external: 0 },
    ]} />);
    expect(screen.getByText("CO1")).toBeInTheDocument();
    expect(screen.getAllByText("2.00").length).toBeGreaterThan(0);
    expect(screen.getByText("CO2")).toBeInTheDocument();
    expect(screen.getAllByText("—").length).toBeGreaterThan(0);
  });
});
