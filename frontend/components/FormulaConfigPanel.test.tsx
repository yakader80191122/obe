import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const { getConfigMock, getPresetsMock, saveConfigMock, meMock } = vi.hoisted(() => ({
  getConfigMock: vi.fn(),
  getPresetsMock: vi.fn(),
  saveConfigMock: vi.fn(),
  meMock: vi.fn(),
}));

vi.mock("@/lib/api", () => ({
  api: {
    getAttainmentConfig: getConfigMock,
    getAttainmentFormulaPresets: getPresetsMock,
    saveAttainmentConfig: saveConfigMock,
    me: meMock,
  },
}));

import { DEFAULT_FORMULA_CONFIG, FormulaConfigPanel } from "./FormulaConfigPanel";

describe("FormulaConfigPanel", () => {
  beforeEach(() => {
    getConfigMock.mockReset();
    getPresetsMock.mockReset();
    saveConfigMock.mockReset();
    meMock.mockReset();

    getConfigMock.mockResolvedValue({ regulation_id: 1, ...DEFAULT_FORMULA_CONFIG });
    getPresetsMock.mockResolvedValue([
      {
        key: "nba_default",
        label: "Default NBA Standard (Currently Active)",
        description: "Standard default preset",
        config: { ...DEFAULT_FORMULA_CONFIG },
      },
      {
        key: "nba_scaled_po",
        label: "NBA Scaled 3-Point Matrix (w/3)",
        description: "Scaled PO mapping",
        config: { ...DEFAULT_FORMULA_CONFIG, po_formula: "nba_scaled" },
      },
    ]);
    saveConfigMock.mockImplementation(async (_regId: number, payload: Record<string, unknown>) => ({
      regulation_id: 1,
      ...payload,
    }));
    meMock.mockResolvedValue({ role: "iqac" });
  });

  it("loads current formulas, applies a preset, resets to default, and saves custom formulas", async () => {
    const onSaved = vi.fn();
    render(
      <FormulaConfigPanel
        regulationId={1}
        regulations={[{ id: 1, code: "R2026", year: 2026 }]}
        onSaved={onSaved}
      />
    );

    const presetBtn = await screen.findByText("NBA Scaled 3-Point Matrix (w/3)");
    fireEvent.click(presetBtn);
    expect(screen.getByText(/Loaded preset/)).toBeInTheDocument();

    fireEvent.click(screen.getByText(/↺ Reset to Default Formulas/i));
    expect(screen.getByText(/Reset fields to Standard NBA Default/)).toBeInTheDocument();

    fireEvent.click(screen.getByText(/💾 Save Formula Settings/i));
    await waitFor(() => expect(saveConfigMock).toHaveBeenCalledTimes(1));
    expect(onSaved).toHaveBeenCalledTimes(1);
    expect(saveConfigMock).toHaveBeenCalledWith(
      1,
      expect.objectContaining({
        method: "band",
        direct_scale: "discrete",
        po_formula: "weighted_avg",
        indirect_method: "band_mean",
      })
    );
  });
});

