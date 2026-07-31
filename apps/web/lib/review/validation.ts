import { z } from "zod";

const nullableInteger = (minimum: number, maximum: number) =>
  z.preprocess(
    (value) =>
      value === null ||
      value === undefined ||
      (typeof value === "string" && value.trim() === "")
        ? null
        : value,
    z.coerce.number().int().min(minimum).max(maximum).nullable(),
  );
const nullableNumber = (minimum: number, maximum: number) =>
  z.preprocess(
    (value) =>
      value === null ||
      value === undefined ||
      (typeof value === "string" && value.trim() === "")
        ? null
        : value,
    z.coerce.number().min(minimum).max(maximum).nullable(),
  );
const nullableText = (maximum: number) =>
  z.preprocess(
    (value) =>
      value === null ||
      value === undefined ||
      (typeof value === "string" && value.trim() === "")
        ? null
        : value,
    z.string().trim().max(maximum).nullable(),
  );

export const reviewConfirmationSchema = z
  .object({
    attackIv: nullableInteger(0, 15),
    caughtCity: nullableText(100),
    caughtCountry: nullableText(100),
    caughtDate: z.preprocess(
      (value) =>
        value === null ||
        value === undefined ||
        (typeof value === "string" && value.trim() === "")
          ? null
          : value,
      z.iso.date().nullable(),
    ),
    caughtDistrict: nullableText(100),
    caughtLocationRaw: nullableText(500),
    cp: nullableInteger(1, 100_000),
    defenseIv: nullableInteger(0, 15),
    displayedName: z.preprocess(
      (value) =>
        typeof value === "string" && value.trim() === "" ? null : value,
      z.string().trim().min(1).max(40).nullable(),
    ),
    hpCurrent: nullableInteger(0, 10_000),
    hpIv: nullableInteger(0, 15),
    hpMax: nullableInteger(1, 10_000),
    estimatedLevel: nullableNumber(1, 50).refine(
      (level) => level === null || Number.isInteger(level * 2),
      { message: "Level 必須以 0.5 為間距。" },
    ),
    gender: z.preprocess(
      (value) => value ?? "unknown",
      z.enum(["male", "female", "genderless", "unknown"]),
    ),
    isBestBuddy: z.enum(["true", "false", "unknown"]),
    isFavorite: z.enum(["true", "false", "unknown"]),
    isLucky: z.enum(["true", "false", "unknown"]),
    isPurified: z.enum(["true", "false", "unknown"]),
    isShadow: z.enum(["true", "false", "unknown"]),
    isShiny: z.enum(["true", "false", "unknown"]),
    jobId: z.uuid(),
    levelConfidence: nullableNumber(0, 1),
    speciesId: z.coerce.number().int().positive(),
  })
  .superRefine((value, context) => {
    if (
      value.hpCurrent !== null &&
      value.hpMax !== null &&
      value.hpCurrent > value.hpMax
    ) {
      context.addIssue({
        code: "custom",
        message: "目前 HP 不可大於最大 HP。",
        path: ["hpCurrent"],
      });
    }
    if (value.isShadow === "true" && value.isPurified === "true") {
      context.addIssue({
        code: "custom",
        message: "暗影與淨化狀態不可同時為是。",
        path: ["isPurified"],
      });
    }
  });

export type ReviewConfirmationInput = z.infer<
  typeof reviewConfirmationSchema
>;
