import { render, screen } from "@testing-library/react";
import { describe, it, expect, vi } from "vitest";
import { CorrelationMatrix } from "./CorrelationMatrix";

describe("CorrelationMatrix", () => {
  it("renders a weight select per CO×outcome cell with the mapped value", () => {
    render(
      <CorrelationMatrix
        rowHead="CO \ PO"
        cos={[{ id: 1, code: "CO1" }]}
        cols={[{ id: 10, code: "PO1" }, { id: 11, code: "PO2" }]}
        cells={[{ co_id: 1, col_id: 10, weight: 2 }]}
        onChange={vi.fn()}
      />
    );
    const co1po1 = screen.getByLabelText("CO1-PO1") as HTMLSelectElement;
    const co1po2 = screen.getByLabelText("CO1-PO2") as HTMLSelectElement;
    expect(co1po1.value).toBe("2");
    expect(co1po2.value).toBe("0");
  });
});
