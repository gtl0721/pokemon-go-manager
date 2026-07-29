export type AuthActionState = {
  fieldErrors?: Record<string, string[]>;
  formError?: string;
  message?: string;
  success: boolean;
};

export const initialAuthActionState: AuthActionState = {
  success: false,
};
