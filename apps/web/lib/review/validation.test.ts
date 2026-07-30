import { describe, expect, it } from "vitest";
import { reviewConfirmationSchema } from "./validation";

const valid = {
  cp: "3274",
  displayedName: "5G",
  hpCurrent: "175",
  hpMax: "175",
  isBestBuddy: "unknown",
  isFavorite: "false",
  isLucky: "unknown",
  isPurified: "false",
  isShadow: "true",
  isShiny: "unknown",
  jobId: "7e4a571e-2a87-491c-82b8-848a19754d0a",
  speciesId: "1",
};

describe("review confirmation validation", () => {
  it("maps blank optional values to null instead of zero or false", () => {
    const parsed = reviewConfirmationSchema.parse({
      ...valid,
      cp: "",
      displayedName: "",
      hpCurrent: "",
      hpMax: "",
    });

    expect(parsed).toMatchObject({
      cp: null,
      displayedName: null,
      hpCurrent: null,
      hpMax: null,
      isShiny: "unknown",
    });
  });

  it("rejects invalid numeric ranges and missing species", () => {
    const parsed = reviewConfirmationSchema.safeParse({
      ...valid,
      cp: "0",
      speciesId: "",
    });

    expect(parsed.success).toBe(false);
  });

  it("rejects current HP above max HP", () => {
    const parsed = reviewConfirmationSchema.safeParse({
      ...valid,
      hpCurrent: "176",
      hpMax: "175",
    });

    expect(parsed.success).toBe(false);
    if (!parsed.success) {
      expect(parsed.error.issues[0]?.path).toEqual(["hpCurrent"]);
    }
  });

  it("rejects shadow and purified both true", () => {
    const parsed = reviewConfirmationSchema.safeParse({
      ...valid,
      isPurified: "true",
      isShadow: "true",
    });

    expect(parsed.success).toBe(false);
  });
});
