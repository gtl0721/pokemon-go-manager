"use client";

import Link from "next/link";
import { useActionState } from "react";
import { AuthActionFeedback } from "./auth-action-feedback";
import { SubmitButton } from "./submit-button";
import { FormField, getFieldDescription } from "@/components/ui/form-field";
import { Input } from "@/components/ui/input";
import {
  initialAuthActionState,
  type AuthActionState,
} from "@/lib/auth/action-state";
import { requestPasswordReset } from "@/lib/auth/actions";

type ForgotPasswordAction = (
  previousState: AuthActionState,
  formData: FormData,
) => Promise<AuthActionState>;

type ForgotPasswordFormProps = {
  action?: ForgotPasswordAction;
};

export function ForgotPasswordForm({
  action = requestPasswordReset,
}: ForgotPasswordFormProps) {
  const [state, formAction] = useActionState(action, initialAuthActionState);
  const emailError = state.fieldErrors?.email?.[0];

  return (
    <form action={formAction} className="space-y-5" noValidate>
      <AuthActionFeedback state={state} />
      <FormField
        error={emailError}
        htmlFor="forgot-email"
        label="Email"
        required
      >
        <Input
          aria-describedby={getFieldDescription("forgot-email", {
            error: emailError,
          })}
          aria-invalid={Boolean(emailError)}
          autoComplete="email"
          id="forgot-email"
          inputMode="email"
          name="email"
          required
          type="email"
        />
      </FormField>
      <SubmitButton>寄送重設信</SubmitButton>
      <p className="text-center text-sm">
        <Link
          className="font-semibold text-indigo-700 hover:text-indigo-900"
          href="/login"
        >
          返回登入
        </Link>
      </p>
    </form>
  );
}
