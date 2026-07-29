import { Alert } from "@/components/ui/alert";
import type { AuthActionState } from "@/lib/auth/action-state";

type AuthActionFeedbackProps = {
  state: AuthActionState;
};

export function AuthActionFeedback({ state }: AuthActionFeedbackProps) {
  if (state.formError) {
    return <Alert variant="error">{state.formError}</Alert>;
  }

  if (state.success && state.message) {
    return <Alert variant="success">{state.message}</Alert>;
  }

  return null;
}
