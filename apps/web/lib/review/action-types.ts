export type ReviewActionState = {
  fieldErrors?: Record<string, string>;
  message?: string;
  success: false;
};

export const initialReviewActionState: ReviewActionState = {
  success: false,
};
