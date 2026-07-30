"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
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
  const pokemonData: Record<string, unknown> = {
    cp: input.cp,
    hp_current: input.hpCurrent,
    hp_max: input.hpMax,
    nickname: input.displayedName,
    status: "active",
  };
  const confirmedFields: Record<string, unknown> = {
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

  for (const [fieldName, fieldValue] of booleans) {
    const normalized = booleanValue(fieldValue);
    if (normalized !== null) {
      pokemonData[fieldName] = normalized;
      confirmedFields[fieldName] = normalized;
    }
  }

  return {
    p_confirmed_fields: confirmedFields,
    p_existing_pokemon_instance_id: null,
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
    cp: formData.get("cp"),
    displayedName: formData.get("displayedName"),
    hpCurrent: formData.get("hpCurrent"),
    hpMax: formData.get("hpMax"),
    isBestBuddy: formData.get("isBestBuddy"),
    isFavorite: formData.get("isFavorite"),
    isLucky: formData.get("isLucky"),
    isPurified: formData.get("isPurified"),
    isShadow: formData.get("isShadow"),
    isShiny: formData.get("isShiny"),
    jobId: formData.get("jobId"),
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
