import { z } from "zod";

const nullableInteger = (minimum: number, maximum: number) =>
  z.preprocess(
    (value) =>
      typeof value === "string" && value.trim() === "" ? null : value,
    z.coerce.number().int().min(minimum).max(maximum).nullable(),
  );

export const reviewConfirmationSchema = z
  .object({
    cp: nullableInteger(1, 100_000),
    displayedName: z.preprocess(
      (value) =>
        typeof value === "string" && value.trim() === "" ? null : value,
      z.string().trim().min(1).max(40).nullable(),
    ),
    hpCurrent: nullableInteger(0, 10_000),
    hpMax: nullableInteger(1, 10_000),
    isBestBuddy: z.enum(["true", "false", "unknown"]),
    isFavorite: z.enum(["true", "false", "unknown"]),
    isLucky: z.enum(["true", "false", "unknown"]),
    isPurified: z.enum(["true", "false", "unknown"]),
    isShadow: z.enum(["true", "false", "unknown"]),
    isShiny: z.enum(["true", "false", "unknown"]),
    jobId: z.uuid(),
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
