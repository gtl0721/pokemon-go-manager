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
import { signIn } from "@/lib/auth/actions";

type LoginAction = (
  previousState: AuthActionState,
  formData: FormData,
) => Promise<AuthActionState>;

type LoginFormProps = {
  action?: LoginAction;
  redirectTo?: string;
};

export function LoginForm({
  action = signIn,
  redirectTo = "/dashboard",
}: LoginFormProps) {
  const [state, formAction] = useActionState(action, initialAuthActionState);
  const emailError = state.fieldErrors?.email?.[0];
  const passwordError = state.fieldErrors?.password?.[0];

  return (
    <form action={formAction} className="space-y-5" noValidate>
      <input name="redirectTo" type="hidden" value={redirectTo} />
      <AuthActionFeedback state={state} />
      <FormField
        error={emailError}
        htmlFor="login-email"
        label="Email"
        required
      >
        <Input
          aria-describedby={getFieldDescription("login-email", {
            error: emailError,
          })}
          aria-invalid={Boolean(emailError)}
          autoComplete="email"
          id="login-email"
          inputMode="email"
          name="email"
          required
          type="email"
        />
      </FormField>
      <PasswordInput
        autoComplete="current-password"
        error={passwordError}
        id="login-password"
        label="密碼"
        name="password"
        required
      />
      <div className="flex items-center justify-between gap-4 text-sm">
        <Link
          className="font-semibold text-indigo-700 hover:text-indigo-900"
          href="/forgot-password"
        >
          忘記密碼？
        </Link>
        <Link
          className="font-semibold text-indigo-700 hover:text-indigo-900"
          href="/register"
        >
          建立帳號
        </Link>
      </div>
      <SubmitButton>登入</SubmitButton>
    </form>
  );
}
