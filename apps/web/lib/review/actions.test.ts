import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  getUser: vi.fn(),
  redirect: vi.fn(),
  revalidatePath: vi.fn(),
  rpc: vi.fn(),
}));

vi.mock("next/cache", () => ({
  revalidatePath: mocks.revalidatePath,
}));

vi.mock("next/navigation", () => ({
  redirect: mocks.redirect,
}));

vi.mock("@/lib/supabase/server", () => ({
  createClient: async () => ({
    auth: { getUser: mocks.getUser },
    rpc: mocks.rpc,
  }),
}));

import { confirmRecognition } from "./actions";
import { initialReviewActionState } from "./action-types";

const jobId = "7e4a571e-2a87-491c-82b8-848a19754d0a";
const instanceId = "20000000-0000-4000-8000-000000000001";

function validForm(): FormData {
  const form = new FormData();
  form.set("jobId", jobId);
  form.set("speciesId", "1");
  form.set("displayedName", "5G");
  form.set("cp", "3274");
  form.set("hpCurrent", "175");
  form.set("hpMax", "175");
  form.set("attackIv", "14");
  form.set("defenseIv", "15");
  form.set("hpIv", "15");
  form.set("estimatedLevel", "30");
  form.set("levelConfidence", "0.82");
  form.set("gender", "female");
  form.set("caughtDate", "2019-01-03");
  form.set("caughtLocationRaw", "台灣，高雄市旗津區附近");
  form.set("caughtCountry", "台灣");
  form.set("caughtCity", "高雄市");
  form.set("caughtDistrict", "旗津區");
  form.set("isShiny", "true");
  form.set("isLucky", "unknown");
  form.set("isShadow", "false");
  form.set("isPurified", "false");
  form.set("isFavorite", "unknown");
  form.set("isBestBuddy", "unknown");
  return form;
}

beforeEach(() => {
  vi.clearAllMocks();
  mocks.getUser.mockResolvedValue({
    data: { user: { id: "10000000-0000-4000-8000-000000000001" } },
    error: null,
  });
});

describe("confirmRecognition", () => {
  it("sends the exact existing RPC signature and redirects after success", async () => {
    mocks.rpc.mockResolvedValue({ data: instanceId, error: null });

    await confirmRecognition(initialReviewActionState, validForm());

    expect(mocks.rpc).toHaveBeenCalledWith("confirm_recognition_job", {
      p_confirmed_fields: {
        attack_iv: 14,
        caught_city: "高雄市",
        caught_country: "台灣",
        caught_date: "2019-01-03",
        caught_district: "旗津區",
        caught_location_raw: "台灣，高雄市旗津區附近",
        cp: 3274,
        defense_iv: 15,
        displayed_name: "5G",
        estimated_level: 30,
        level_confidence: 0.82,
        gender: "female",
        hp_current: 175,
        hp_iv: 15,
        hp_max: 175,
        is_purified: false,
        is_shadow: false,
        is_shiny: true,
        pokemon_species_name: { species_id: 1 },
      },
      p_job_id: jobId,
      p_moves: [],
      p_pokemon_data: {
        attack_iv: 14,
        caught_at: "2019-01-03",
        caught_city: "高雄市",
        caught_country: "台灣",
        caught_district: "旗津區",
        caught_location: "台灣，高雄市旗津區附近",
        cp: 3274,
        defense_iv: 15,
        estimated_level: 30,
        level_confidence: 0.82,
        gender: "female",
        hp_current: 175,
        hp_iv: 15,
        hp_max: 175,
        is_purified: false,
        is_shadow: false,
        is_shiny: true,
        nickname: "5G",
        status: "active",
      },
      p_species_id: 1,
    });
    expect(mocks.revalidatePath).toHaveBeenCalledWith("/dashboard/review");
    expect(mocks.redirect).toHaveBeenCalledWith(
      "/dashboard/review?confirmed=1",
    );
  });

  it("does not call RPC when validation fails", async () => {
    const form = validForm();
    form.set("speciesId", "");

    await expect(
      confirmRecognition(initialReviewActionState, form),
    ).resolves.toMatchObject({
      success: false,
      fieldErrors: { speciesId: expect.any(String) },
    });
    expect(mocks.rpc).not.toHaveBeenCalled();
  });

  it("omits invalidated level and confidence from the RPC payload", async () => {
    mocks.rpc.mockResolvedValue({ data: instanceId, error: null });
    const form = validForm();
    form.set("estimatedLevel", "");
    form.set("levelConfidence", "");

    await confirmRecognition(initialReviewActionState, form);

    const payload = mocks.rpc.mock.calls[0]?.[1];
    expect(payload.p_confirmed_fields).not.toHaveProperty("estimated_level");
    expect(payload.p_confirmed_fields).not.toHaveProperty("level_confidence");
    expect(payload.p_pokemon_data).not.toHaveProperty("estimated_level");
    expect(payload.p_pokemon_data).not.toHaveProperty("level_confidence");
  });

  it("rejects unauthenticated callers", async () => {
    mocks.getUser.mockResolvedValue({
      data: { user: null },
      error: new Error("expired"),
    });

    await expect(
      confirmRecognition(initialReviewActionState, validForm()),
    ).resolves.toMatchObject({
      message: expect.stringContaining("重新登入"),
      success: false,
    });
    expect(mocks.rpc).not.toHaveBeenCalled();
  });

  it("returns a public error without exposing database details", async () => {
    mocks.rpc.mockResolvedValue({
      data: null,
      error: {
        message:
          "Recognition job was not found or is not owned by current user SECRET",
      },
    });

    const result = await confirmRecognition(
      initialReviewActionState,
      validForm(),
    );

    expect(result.message).not.toContain("SECRET");
    expect(result.message).toContain("無法確認");
    expect(mocks.redirect).not.toHaveBeenCalled();
  });
});
