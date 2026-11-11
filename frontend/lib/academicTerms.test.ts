import { describe, expect, it } from "vitest";
import {
  buildTermCode,
  formatSemesterLabel,
  formatStudyYearLabel,
  formatTermLabel,
  parseTermCode,
} from "@/lib/academicTerms";

describe("academicTerms helpers", () => {
  it("formats study years dynamically for 2-year, 3-year, and 4-year programs", () => {
    expect(formatStudyYearLabel(2, 2)).toBe("2nd / Final Year (Sem 3 & 4)");
    expect(formatStudyYearLabel(2, 3)).toBe("2nd Year (Sem 3 & 4)");
    expect(formatStudyYearLabel(3, 3)).toBe("3rd / Final Year (Sem 5 & 6)");
    expect(formatStudyYearLabel(4, 4)).toBe("4th / Final Year (Sem 7 & 8)");
  });

  it("formats semesters and Odd/Even term labels in plain language", () => {
    expect(formatSemesterLabel(1)).toBe("Semester 1 (Jul–Dec • Sem Cycle 1)");
    expect(formatSemesterLabel(4)).toBe("Semester 4 (Jan–Jun • Sem Cycle 2)");
    expect(formatTermLabel("2026-Odd")).toBe("2026–27 • Jul–Dec (Odd Term: Sem 1, 3, 5, 7)");
    expect(formatTermLabel("2026-Even")).toBe("2026–27 • Jan–Jun (Even Term: Sem 2, 4, 6, 8)");
    expect(formatTermLabel("2026-2027")).toBe("2026–2027 (Full Academic Year)");
  });

  it("builds and parses backend term codes consistently", () => {
    expect(buildTermCode("2026", "Odd")).toBe("2026-Odd");
    expect(buildTermCode("2026", "Even")).toBe("2026-Even");
    expect(buildTermCode("2026", "Full")).toBe("2026-2027");
    expect(parseTermCode("2026-Odd")).toEqual({ startYear: "2026", cycle: "Odd" });
    expect(parseTermCode("2026-2027")).toEqual({ startYear: "2026", cycle: "Full" });
  });
});

