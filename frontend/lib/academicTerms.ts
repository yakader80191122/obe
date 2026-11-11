export type TermCycle = "Odd" | "Even" | "Full";

export function formatOrdinalYear(year: number): string {
  if (year === 1) return "1st";
  if (year === 2) return "2nd";
  if (year === 3) return "3rd";
  return `${year}th`;
}

export function formatStudyYearLabel(year: number, totalYears?: number | null): string {
  const s1 = year * 2 - 1;
  const s2 = year * 2;
  const ord = formatOrdinalYear(year);
  const finalTag = totalYears && year === totalYears ? " / Final Year" : " Year";
  return `${ord}${finalTag} (Sem ${s1} & ${s2})`;
}

export function formatSemesterLabel(sem: number): string {
  const cycleHint = sem % 2 === 1 ? "Jul–Dec • Sem Cycle 1" : "Jan–Jun • Sem Cycle 2";
  return `Semester ${sem} (${cycleHint})`;
}

export function formatTermLabel(term?: string | null): string {
  if (!term) return "All Terms / Sessions";
  const trimmed = term.trim();
  const match = /^(\d{4})-(Odd|Even)$/i.exec(trimmed);
  if (match) {
    const startYear = Number(match[1]);
    const shortNext = String((startYear + 1) % 100).padStart(2, "0");
    if (match[2].toLowerCase() === "odd") {
      return `${startYear}–${shortNext} • Jul–Dec (Odd Term: Sem 1, 3, 5, 7)`;
    }
    return `${startYear}–${shortNext} • Jan–Jun (Even Term: Sem 2, 4, 6, 8)`;
  }
  const annual = /^(\d{4})-(\d{4})$/.exec(trimmed);
  if (annual) {
    return `${annual[1]}–${annual[2]} (Full Academic Year)`;
  }
  return trimmed;
}

export function buildTermCode(startYear: string, cycle: TermCycle): string {
  const yr = Number(startYear) || 2026;
  if (cycle === "Odd") return `${yr}-Odd`;
  if (cycle === "Even") return `${yr}-Even`;
  return `${yr}-${yr + 1}`;
}

export function parseTermCode(term: string): { startYear: string; cycle: TermCycle } {
  const m = /^(\d{4})-(Odd|Even)$/i.exec(term.trim());
  if (m) {
    return {
      startYear: m[1],
      cycle: m[2].toLowerCase() === "odd" ? "Odd" : "Even",
    };
  }
  const annual = /^(\d{4})-(\d{4})$/.exec(term.trim());
  if (annual) {
    return { startYear: annual[1], cycle: "Full" };
  }
  return { startYear: "2026", cycle: "Odd" };
}

