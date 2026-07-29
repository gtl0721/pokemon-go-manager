"use client";

import { useActionState } from "react";
import { AuthActionFeedback } from "./auth-action-feedback";
import { SubmitButton } from "./submit-button";
import { PasswordInput } from "@/components/ui/password-input";
import {
  initialAuthActionState,
  type AuthActionState,
} from "@/lib/auth/action-state";
import { updatePassword } from "@/lib/auth/actions";

type ResetPasswordAction = (
  previousState: AuthActionState,
  formData: FormData,
) => Promise<AuthActionState>;

type ResetPasswordFormProps = {
  action?: ResetPasswordAction;
};

export function ResetPasswordForm({
  action = updatePassword,
}: ResetPasswordFormProps) {
  const [state, formAction] = useActionState(action, initialAuthActionState);

  return (
    <form action={formAction} className="space-y-5" noValidate>
      <AuthActionFeedback state={state} />
      <PasswordInput
        autoComplete="new-password"
        description="至少 8 個字元，並包含英文字母與數字。"
        error={state.fieldErrors?.newPassword?.[0]}
        id="reset-password"
        label="新密碼"
        name="newPassword"
        required
      />
      <PasswordInput
        autoComplete="new-password"
        error={state.fieldErrors?.confirmPassword?.[0]}
        id="reset-confirm-password"
        label="確認新密碼"
        name="confirmPassword"
        required
      />
      <SubmitButton>更新密碼</SubmitButton>
    </form>
  );
}
