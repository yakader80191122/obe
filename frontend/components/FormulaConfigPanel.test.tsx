import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const {
  getConfigMock,
  getPresetsMock,
  saveConfigMock,
  saveDefaultConfigMock,
  deleteOverrideMock,
  meMock,
} = vi.hoisted(() => ({
  getConfigMock: vi.fn(),
  getPresetsMock: vi.fn(),
  saveConfigMock: vi.fn(),
  saveDefaultConfigMock: vi.fn(),
  deleteOverrideMock: vi.fn(),
  meMock: vi.fn(),
}));

vi.mock("@/lib/api", () => ({
  api: {
    getAttainmentConfig: getConfigMock,
    getAttainmentFormulaPresets: getPresetsMock,
    saveAttainmentConfig: saveConfigMock,
    saveDefaultAttainmentConfig: saveDefaultConfigMock,
    deleteAttainmentConfigOverride: deleteOverrideMock,
    me: meMock,
  },
}));

import { DEFAULT_FORMULA_CONFIG, FormulaConfigPanel } from "./FormulaConfigPanel";

describe("FormulaConfigPanel", () => {
  beforeEach(() => {
    getConfigMock.mockReset();
    getPresetsMock.mockReset();
    saveConfigMock.mockReset();
    saveDefaultConfigMock.mockReset();
    deleteOverrideMock.mockReset();
    meMock.mockReset();

    getConfigMock.mockResolvedValue({
      regulation_id: 1,
      config_source: "college_default",
      ...DEFAULT_FORMULA_CONFIG,
    });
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
      config_source: "regulation_override",
      ...payload,
    }));
    saveDefaultConfigMock.mockImplementation(async (payload: Record<string, unknown>) => ({
      regulation_id: null,
      config_source: "college_default",
      ...payload,
    }));
    deleteOverrideMock.mockResolvedValue({
      regulation_id: 1,
      config_source: "college_default",
      ...DEFAULT_FORMULA_CONFIG,
    });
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
    expect(screen.getByText(/Inheriting College Default/i)).toBeInTheDocument();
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

    // Override badge & revert button now active
    expect(await screen.findByText(/Custom Override \(Only This Regulation\)/i)).toBeInTheDocument();
    fireEvent.click(screen.getByText(/↩ Revert to College Default/i));
    await waitFor(() => expect(deleteOverrideMock).toHaveBeenCalledWith(1));
    expect(await screen.findByText(/^Inheriting College Default$/i)).toBeInTheDocument();

    fireEvent.click(screen.getByText(/🏛️ Save as College Default/i));
    await waitFor(() => expect(saveDefaultConfigMock).toHaveBeenCalledTimes(1));
  });
});

