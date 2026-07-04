import { render, screen } from "@testing-library/react";
import { describe, it, expect, vi } from "vitest";
import { MarksGrid } from "./MarksGrid";

describe("MarksGrid", () => {
  it("renders a mark input per student×question with the stored value", () => {
    render(
      <MarksGrid
        questions={[{ id: 10, number: "1", max_marks: 5 }]}
        students={[{ id: 1, roll_no: "22CS001", name: "Asha" }]}
        marks={[{ question_id: 10, student_id: 1, marks: 4 }]}
        onChange={vi.fn()}
      />
    );
    const cell = screen.getByLabelText("22CS001-1") as HTMLInputElement;
    expect(cell.value).toBe("4");
    expect(cell.max).toBe("5");
  });
});
