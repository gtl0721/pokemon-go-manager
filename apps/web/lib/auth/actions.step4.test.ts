import { beforeEach, describe, expect, it, vi } from "vitest";
import { initialAuthActionState } from "./action-state";

const mocks = vi.hoisted(() => ({
  redirect: vi.fn(),
  resetPasswordForEmail: vi.fn(),
  signInWithPassword: vi.fn(),
  signUp: vi.fn(),
}));

vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("next/headers", () => ({ cookies: vi.fn() }));
vi.mock("next/navigation", () => ({ redirect: mocks.redirect }));
vi.mock("@/lib/supabase/server", () => ({
  createClient: async () => ({
    auth: {
      resetPasswordForEmail: mocks.resetPasswordForEmail,
      signInWithPassword: mocks.signInWithPassword,
      signUp: mocks.signUp,
    },
  }),
}));

import { requestPasswordReset, signIn, signUp } from "./actions";

function registrationData() {
  const formData = new FormData();
  formData.set("email", "new@example.invalid");
  formData.set("password", "Password123");
  formData.set("confirmPassword", "Password123");
  return formData;
}

beforeEach(() => {
  vi.clearAllMocks();
});

describe("Step 4 Auth behavior", () => {
  it("shows email verification guidance after registration", async () => {
    mocks.signUp.mockResolvedValue({ data: { session: null }, error: null });
    await expect(signUp(initialAuthActionState, registrationData())).resolves.toEqual({
      message: "註冊成功，請至信箱完成驗證。",
      success: true,
    });
  });

  it("uses the same neutral response for an existing email", async () => {
    mocks.signUp.mockResolvedValue({
      data: { session: null },
      error: { code: "user_already_exists", status: 422 },
    });
    const result = await signUp(initialAuthActionState, registrationData());
    expect(result).toMatchObject({
      message: "註冊成功，請至信箱完成驗證。",
      success: true,
    });
  });

  it("rejects unverified login with friendly copy", async () => {
    mocks.signInWithPassword.mockResolvedValue({
      data: { session: null },
      error: { code: "email_not_confirmed", status: 400 },
    });
    const formData = new FormData();
    formData.set("email", "new@example.invalid");
    formData.set("password", "Password123");
    const result = await signIn(initialAuthActionState, formData);
    expect(result).toMatchObject({
      formError: "請先完成信箱驗證後再登入。",
      success: false,
    });
  });

  it("keeps password recovery response neutral", async () => {
    mocks.resetPasswordForEmail.mockResolvedValue({ data: {}, error: null });
    const formData = new FormData();
    formData.set("email", "unknown@example.invalid");
    const result = await requestPasswordReset(initialAuthActionState, formData);
    expect(result).toMatchObject({
      message: "若此信箱已註冊，我們將寄送密碼重設信。",
      success: true,
    });
  });
});
