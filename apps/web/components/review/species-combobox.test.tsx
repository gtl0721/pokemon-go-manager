import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { SpeciesCombobox } from "./species-combobox";
import type { PokemonSpeciesOption } from "@/lib/review/types";

const tyranitar: PokemonSpeciesOption = {
  canonicalName: "Tyranitar",
  dexNumber: 248,
  generation: 2,
  id: 248,
  label: "#0248 班基拉斯 Tyranitar",
  nameEn: "Tyranitar",
  nameJa: "バンギラス",
  nameZhTw: "班基拉斯",
  slug: "tyranitar",
};

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("SpeciesCombobox", () => {
  it("debounces server search and supports keyboard selection", async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      json: async () => ({ items: [tyranitar] }),
      ok: true,
    });
    vi.stubGlobal("fetch", fetchMock);
    const { container } = render(
      <SpeciesCombobox
        initialOption={null}
        initialQuery=""
      />,
    );
    const input = screen.getByRole("combobox");

    fireEvent.focus(input);
    fireEvent.change(input, { target: { value: "班基" } });

    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(1));
    expect(fetchMock).toHaveBeenCalledWith(
      "/api/pokemon-species/search?q=%E7%8F%AD%E5%9F%BA&limit=50",
      expect.objectContaining({ signal: expect.any(AbortSignal) }),
    );
    expect(await screen.findByRole("option", { name: tyranitar.label })).toBeVisible();

    fireEvent.keyDown(input, { key: "ArrowDown" });
    fireEvent.keyDown(input, { key: "Enter" });

    expect(input).toHaveValue(tyranitar.label);
    expect(container.querySelector('input[name="speciesId"]')).toHaveValue(
      "248",
    );
    expect(input).toHaveAttribute("aria-expanded", "false");
  });

  it("shows empty and error states without guessing a species", async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce({ json: async () => ({ items: [] }), ok: true })
      .mockResolvedValueOnce({ ok: false });
    vi.stubGlobal("fetch", fetchMock);
    const { container } = render(
      <SpeciesCombobox initialOption={null} initialQuery="" />,
    );
    const input = screen.getByRole("combobox");

    fireEvent.focus(input);
    fireEvent.change(input, { target: { value: "不存在" } });
    expect(await screen.findByText("找不到完全或部分符合的正式物種。")).toBeVisible();
    expect(container.querySelector('input[name="speciesId"]')).toHaveValue("");

    fireEvent.change(input, { target: { value: "still-not-found" } });
    expect(await screen.findByText("搜尋失敗，請稍後再試。")).toBeVisible();
    fireEvent.keyDown(input, { key: "Escape" });
    expect(input).toHaveAttribute("aria-expanded", "false");
  });
});
