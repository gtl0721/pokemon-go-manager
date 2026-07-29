"use client";

import Link from "next/link";
import { useActionState } from "react";
import { AuthActionFeedback } from "./auth-action-feedback";
import { SubmitButton } from "./submit-button";
import { FormField, getFieldDescription } from "@/components/ui/form-field";
import { Input } from "@/components/ui/input";
import { PasswordInput } from "@/components/ui/password-input";
import {
  initialAuthActionState,
  type AuthActionState,
} from "@/lib/auth/action-state";
import { signUp } from "@/lib/auth/actions";

type RegisterAction = (
  previousState: AuthActionState,
  formData: FormData,
) => Promise<AuthActionState>;

type RegisterFormProps = {
  action?: RegisterAction;
};

export function RegisterForm({ action = signUp }: RegisterFormProps) {
  const [state, formAction] = useActionState(action, initialAuthActionState);
  const emailError = state.fieldErrors?.email?.[0];

  return (
    <form action={formAction} className="space-y-5" noValidate>
      <AuthActionFeedback state={state} />
      <FormField
        error={emailError}
        htmlFor="register-email"
        label="Email"
        required
      >
        <Input
          aria-describedby={getFieldDescription("register-email", {
            error: emailError,
          })}
          aria-invalid={Boolean(emailError)}
          autoComplete="email"
          id="register-email"
          inputMode="email"
          name="email"
          required
          type="email"
        />
      </FormField>
      <PasswordInput
        autoComplete="new-password"
        description="至少 8 個字元，並包含英文字母與數字。"
        error={state.fieldErrors?.password?.[0]}
        id="register-password"
        label="密碼"
        name="password"
        required
      />
      <PasswordInput
        autoComplete="new-password"
        error={state.fieldErrors?.confirmPassword?.[0]}
        id="register-confirm-password"
        label="確認密碼"
        name="confirmPassword"
        required
      />
      <p className="text-center text-sm text-slate-600">
        已經有帳號？{" "}
        <Link
          className="font-semibold text-indigo-700 hover:text-indigo-900"
          href="/login"
        >
          返回登入
        </Link>
      </p>
      <SubmitButton>註冊</SubmitButton>
    </form>
  );
}
