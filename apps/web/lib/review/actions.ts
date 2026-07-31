"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import type { Json } from "@/lib/supabase/database.types";
import type { ReviewActionState } from "./action-types";
import {
  reviewConfirmationSchema,
  type ReviewConfirmationInput,
} from "./validation";

function validationFailure(error: z.ZodError): ReviewActionState {
  const fieldErrors: Record<string, string> = {};
  for (const issue of error.issues) {
    const key = issue.path[0];
    if (typeof key === "string" && !fieldErrors[key]) {
      fieldErrors[key] = issue.message;
    }
  }
  return {
    fieldErrors,
    message: "請修正標示的欄位後再確認。",
    success: false,
  };
}

function booleanValue(
  value: ReviewConfirmationInput[
    | "isShiny"
    | "isLucky"
    | "isShadow"
    | "isPurified"
    | "isFavorite"
    | "isBestBuddy"
  ],
): boolean | null {
  return value === "unknown" ? null : value === "true";
}

function buildRpcPayload(input: ReviewConfirmationInput) {
  const pokemonData: Record<string, Json | undefined> = {
    cp: input.cp,
    hp_current: input.hpCurrent,
    hp_max: input.hpMax,
    nickname: input.displayedName,
    status: "active",
  };
  const confirmedFields: Record<string, Json | undefined> = {
    cp: input.cp,
    displayed_name: input.displayedName,
    hp_current: input.hpCurrent,
    hp_max: input.hpMax,
    pokemon_species_name: { species_id: input.speciesId },
  };
  const booleans = [
    ["is_shiny", input.isShiny],
    ["is_lucky", input.isLucky],
    ["is_shadow", input.isShadow],
    ["is_purified", input.isPurified],
    ["is_favorite", input.isFavorite],
    ["is_best_buddy", input.isBestBuddy],
  ] as const;
  const optionalFields = [
    ["attack_iv", input.attackIv],
    ["defense_iv", input.defenseIv],
    ["hp_iv", input.hpIv],
    ["estimated_level", input.estimatedLevel],
    ["level_confidence", input.levelConfidence],
    ["gender", input.gender === "unknown" ? null : input.gender],
    ["caught_country", input.caughtCountry],
    ["caught_city", input.caughtCity],
    ["caught_district", input.caughtDistrict],
  ] as const;

  for (const [fieldName, value] of optionalFields) {
    if (value !== null) {
      pokemonData[fieldName] = value;
      confirmedFields[fieldName] = value;
    }
  }
  if (input.caughtDate !== null) {
    pokemonData.caught_at = input.caughtDate;
    confirmedFields.caught_date = input.caughtDate;
  }
  if (input.caughtLocationRaw !== null) {
    pokemonData.caught_location = input.caughtLocationRaw;
    confirmedFields.caught_location_raw = input.caughtLocationRaw;
  }

  for (const [fieldName, fieldValue] of booleans) {
    const normalized = booleanValue(fieldValue);
    if (normalized !== null) {
      pokemonData[fieldName] = normalized;
      confirmedFields[fieldName] = normalized;
    }
  }

  return {
    p_confirmed_fields: confirmedFields,
    p_job_id: input.jobId,
    p_moves: [],
    p_pokemon_data: pokemonData,
    p_species_id: input.speciesId,
  };
}

export async function confirmRecognition(
  _previousState: ReviewActionState,
  formData: FormData,
): Promise<ReviewActionState> {
  const parsed = reviewConfirmationSchema.safeParse({
    attackIv: formData.get("attackIv"),
    caughtCity: formData.get("caughtCity"),
    caughtCountry: formData.get("caughtCountry"),
    caughtDate: formData.get("caughtDate"),
    caughtDistrict: formData.get("caughtDistrict"),
    caughtLocationRaw: formData.get("caughtLocationRaw"),
    cp: formData.get("cp"),
    defenseIv: formData.get("defenseIv"),
    displayedName: formData.get("displayedName"),
    hpCurrent: formData.get("hpCurrent"),
    hpIv: formData.get("hpIv"),
    hpMax: formData.get("hpMax"),
    estimatedLevel: formData.get("estimatedLevel"),
    gender: formData.get("gender"),
    isBestBuddy: formData.get("isBestBuddy"),
    isFavorite: formData.get("isFavorite"),
    isLucky: formData.get("isLucky"),
    isPurified: formData.get("isPurified"),
    isShadow: formData.get("isShadow"),
    isShiny: formData.get("isShiny"),
    jobId: formData.get("jobId"),
    levelConfidence: formData.get("levelConfidence"),
    speciesId: formData.get("speciesId"),
  });
  if (!parsed.success) return validationFailure(parsed.error);

  let result: { data: unknown; error: unknown };
  try {
    const supabase = await createClient();
    const {
      data: { user },
      error: userError,
    } = await supabase.auth.getUser();
    if (userError || !user) {
      return {
        message: "登入狀態已失效，請重新登入後再試。",
        success: false,
      };
    }
    result = await supabase.rpc(
      "confirm_recognition_job",
      buildRpcPayload(parsed.data),
    );
  } catch {
    return {
      message: "目前無法完成確認，請稍後再試。",
      success: false,
    };
  }

  if (result.error || !z.uuid().safeParse(result.data).success) {
    return {
      message:
        "無法確認這筆辨識結果。項目可能已處理、狀態已變更，或您沒有操作權限。",
      success: false,
    };
  }

  revalidatePath("/dashboard");
  revalidatePath("/dashboard/review");
  revalidatePath(`/dashboard/review/${parsed.data.jobId}`);
  revalidatePath("/uploads");
  redirect("/dashboard/review?confirmed=1");
}
