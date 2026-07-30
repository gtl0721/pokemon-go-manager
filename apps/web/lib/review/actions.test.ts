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
        cp: 3274,
        displayed_name: "5G",
        hp_current: 175,
        hp_max: 175,
        is_purified: false,
        is_shadow: false,
        is_shiny: true,
        pokemon_species_name: { species_id: 1 },
      },
      p_existing_pokemon_instance_id: null,
      p_job_id: jobId,
      p_moves: [],
      p_pokemon_data: {
        cp: 3274,
        hp_current: 175,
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
