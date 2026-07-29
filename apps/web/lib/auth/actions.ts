"use server";

import { revalidatePath } from "next/cache";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import type { ZodError } from "zod";
import { createClient } from "@/lib/supabase/server";
import {
  forgotPasswordSchema,
  loginSchema,
  registerSchema,
  resetPasswordSchema,
} from "@/lib/validation/auth";
import type { AuthActionState } from "./action-state";
import { mapAuthError, type AuthErrorLike } from "./error-messages";
import { AUTH_RECOVERY_COOKIE } from "./recovery";
import { getSafeRedirectPath } from "./redirects";
import { getSiteUrl } from "./site-url";

function toFieldErrors(error: ZodError): Record<string, string[]> {
  const fieldErrors: Record<string, string[]> = {};

  error.issues.forEach((issue) => {
    const field = String(issue.path[0] ?? "form");
    fieldErrors[field] = [...(fieldErrors[field] ?? []), issue.message];
  });

  return fieldErrors;
}

function validationFailure(error: ZodError): AuthActionState {
  return {
    fieldErrors: toFieldErrors(error),
    formError: "請修正表單中的錯誤。",
    success: false,
  };
}

function errorLike(error: {
  code?: string;
  status?: number;
}): AuthErrorLike {
  return {
    code: error.code,
    status: error.status,
  };
}

function networkFailure(): AuthActionState {
  return {
    formError: mapAuthError({ code: "network_error" }),
    success: false,
  };
}

export async function signIn(
  _previousState: AuthActionState,
  formData: FormData,
): Promise<AuthActionState> {
  const parsed = loginSchema.safeParse({
    email: formData.get("email"),
    password: formData.get("password"),
  });

  if (!parsed.success) {
    return validationFailure(parsed.error);
  }

  const redirectTo = getSafeRedirectPath(
    formData.get("redirectTo")?.toString(),
  );

  try {
    const supabase = await createClient();
    const { error } = await supabase.auth.signInWithPassword(parsed.data);

    if (error) {
      return {
        formError: mapAuthError(errorLike(error)),
        success: false,
      };
    }
  } catch {
    return networkFailure();
  }

  revalidatePath("/", "layout");
  redirect(redirectTo);
}

export async function signUp(
  _previousState: AuthActionState,
  formData: FormData,
): Promise<AuthActionState> {
  const parsed = registerSchema.safeParse({
    confirmPassword: formData.get("confirmPassword"),
    email: formData.get("email"),
    password: formData.get("password"),
  });

  if (!parsed.success) {
    return validationFailure(parsed.error);
  }

  const callbackUrl = new URL("/auth/callback", getSiteUrl());
  callbackUrl.searchParams.set("flow", "signup");
  callbackUrl.searchParams.set("next", "/dashboard");

  try {
    const supabase = await createClient();
    const { error } = await supabase.auth.signUp({
      email: parsed.data.email,
      options: {
        emailRedirectTo: callbackUrl.toString(),
      },
      password: parsed.data.password,
    });

    if (error && error.code !== "user_already_exists") {
      return {
        formError: mapAuthError(errorLike(error)),
        success: false,
      };
    }
  } catch {
    return networkFailure();
  }

  return {
    message: "註冊成功，請至信箱完成驗證。",
    success: true,
  };
}

export async function requestPasswordReset(
  _previousState: AuthActionState,
  formData: FormData,
): Promise<AuthActionState> {
  const parsed = forgotPasswordSchema.safeParse({
    email: formData.get("email"),
  });

  if (!parsed.success) {
    return validationFailure(parsed.error);
  }

  const callbackUrl = new URL("/auth/callback", getSiteUrl());
  callbackUrl.searchParams.set("flow", "recovery");
  callbackUrl.searchParams.set("next", "/reset-password");

  try {
    const supabase = await createClient();
    const { error } = await supabase.auth.resetPasswordForEmail(
      parsed.data.email,
      { redirectTo: callbackUrl.toString() },
    );

    if (error) {
      return {
        formError: mapAuthError(errorLike(error)),
        success: false,
      };
    }
  } catch {
    return networkFailure();
  }

  return {
    message: "若此信箱已註冊，我們將寄送密碼重設信。",
    success: true,
  };
}

export async function updatePassword(
  _previousState: AuthActionState,
  formData: FormData,
): Promise<AuthActionState> {
  const parsed = resetPasswordSchema.safeParse({
    confirmPassword: formData.get("confirmPassword"),
    newPassword: formData.get("newPassword"),
  });

  if (!parsed.success) {
    return validationFailure(parsed.error);
  }

  const cookieStore = await cookies();
  if (cookieStore.get(AUTH_RECOVERY_COOKIE)?.value !== "active") {
    return {
      formError: "密碼重設連結無效或已過期，請重新申請。",
      success: false,
    };
  }

  try {
    const supabase = await createClient();
    const {
      data: { user },
      error: userError,
    } = await supabase.auth.getUser();

    if (userError || !user) {
      return {
        formError: mapAuthError({
          code: userError?.code ?? "session_not_found",
          status: userError?.status,
        }),
        success: false,
      };
    }

    const { error } = await supabase.auth.updateUser({
      password: parsed.data.newPassword,
    });

    if (error) {
      return {
        formError: mapAuthError(errorLike(error)),
        success: false,
      };
    }

    await supabase.auth.signOut();
    cookieStore.delete(AUTH_RECOVERY_COOKIE);
  } catch {
    return networkFailure();
  }

  revalidatePath("/", "layout");
  redirect("/login?passwordUpdated=1");
}

export async function signOut(): Promise<void> {
  const supabase = await createClient();
  await supabase.auth.signOut();
  revalidatePath("/", "layout");
  redirect("/login");
}
