import { describe, expect, it } from "vitest";
import { reviewConfirmationSchema } from "./validation";

const valid = {
  attackIv: "14",
  caughtCity: "高雄市",
  caughtCountry: "台灣",
  caughtDate: "2019-01-03",
  caughtDistrict: "旗津區",
  caughtLocationRaw: "台灣，高雄市旗津區附近",
  cp: "3274",
  defenseIv: "15",
  displayedName: "5G",
  hpCurrent: "175",
  hpIv: "15",
  hpMax: "175",
  estimatedLevel: "30",
  gender: "female",
  isBestBuddy: "unknown",
  isFavorite: "false",
  isLucky: "unknown",
  isPurified: "false",
  isShadow: "true",
  isShiny: "unknown",
  jobId: "7e4a571e-2a87-491c-82b8-848a19754d0a",
  levelConfidence: "0.82",
  speciesId: "1",
};

describe("review confirmation validation", () => {
  it("maps blank optional values to null instead of zero or false", () => {
    const parsed = reviewConfirmationSchema.parse({
      ...valid,
      cp: "",
      attackIv: "",
      defenseIv: "",
      estimatedLevel: "",
      displayedName: "",
      hpCurrent: "",
      hpMax: "",
      hpIv: "",
      levelConfidence: "",
    });

    expect(parsed).toMatchObject({
      cp: null,
      attackIv: null,
      defenseIv: null,
      displayedName: null,
      hpCurrent: null,
      hpMax: null,
      hpIv: null,
      isShiny: "unknown",
      levelConfidence: null,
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

  it.each(["30", "30.5"])("accepts level %s", (estimatedLevel) => {
    expect(
      reviewConfirmationSchema.safeParse({ ...valid, estimatedLevel }).success,
    ).toBe(true);
  });

  it.each(["30.1", "30.25"])(
    "rejects level %s because levels use 0.5 increments",
    (estimatedLevel) => {
      const parsed = reviewConfirmationSchema.safeParse({
        ...valid,
        estimatedLevel,
      });

      expect(parsed.success).toBe(false);
      if (!parsed.success) {
        expect(parsed.error.issues[0]?.path).toEqual(["estimatedLevel"]);
      }
    },
  );
});
