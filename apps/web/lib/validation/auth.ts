import { z } from "zod";

const emailSchema = z
  .string({ error: "請輸入 Email。" })
  .trim()
  .min(1, "請輸入 Email。")
  .email("請輸入有效的 Email。")
  .transform((email) => email.toLowerCase());

const passwordSchema = z
  .string({ error: "請輸入密碼。" })
  .min(8, "密碼至少需要 8 個字元。")
  .max(128, "密碼最多 128 個字元。")
  .regex(/[A-Za-z]/, "密碼需包含至少一個英文字母。")
  .regex(/\d/, "密碼需包含至少一個數字。");

export const loginSchema = z.object({
  email: emailSchema,
  password: passwordSchema,
});

export const registerSchema = z
  .object({
    confirmPassword: z.string({ error: "請再次輸入密碼。" }),
    email: emailSchema,
    password: passwordSchema,
  })
  .refine((values) => values.password === values.confirmPassword, {
    message: "兩次輸入的密碼不一致。",
    path: ["confirmPassword"],
  });

export const forgotPasswordSchema = z.object({
  email: emailSchema,
});

export const resetPasswordSchema = z
  .object({
    confirmPassword: z.string({ error: "請再次輸入新密碼。" }),
    newPassword: passwordSchema,
  })
  .refine((values) => values.newPassword === values.confirmPassword, {
    message: "兩次輸入的新密碼不一致。",
    path: ["confirmPassword"],
  });

export type LoginInput = z.infer<typeof loginSchema>;
export type RegisterInput = z.infer<typeof registerSchema>;
