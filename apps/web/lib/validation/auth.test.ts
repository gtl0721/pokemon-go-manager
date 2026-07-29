import { describe, expect, it } from "vitest";
import {
  forgotPasswordSchema,
  loginSchema,
  registerSchema,
  resetPasswordSchema,
} from "./auth";

const validPassword = "pokemon123";

describe("loginSchema", () => {
  it("接受合法 Email 與密碼並正規化 Email", () => {
    const result = loginSchema.parse({
      email: " Trainer@Example.com ",
      password: validPassword,
    });

    expect(result.email).toBe("trainer@example.com");
  });

  it("拒絕不合法的 Email", () => {
    expect(
      loginSchema.safeParse({
        email: "not-an-email",
        password: validPassword,
      }).success,
    ).toBe(false);
  });

  it("拒絕過短密碼", () => {
    expect(
      loginSchema.safeParse({
        email: "trainer@example.com",
        password: "short1",
      }).success,
    ).toBe(false);
  });
});

describe("registerSchema", () => {
  it("拒絕兩次密碼不一致", () => {
    expect(
      registerSchema.safeParse({
        confirmPassword: "different123",
        email: "trainer@example.com",
        password: validPassword,
      }).success,
    ).toBe(false);
  });

  it("接受合法註冊資料", () => {
    expect(
      registerSchema.safeParse({
        confirmPassword: validPassword,
        email: "trainer@example.com",
        password: validPassword,
      }).success,
    ).toBe(true);
  });
});

describe("forgotPasswordSchema", () => {
  it("拒絕不合法的 Email", () => {
    expect(
      forgotPasswordSchema.safeParse({ email: "invalid" }).success,
    ).toBe(false);
  });
});

describe("resetPasswordSchema", () => {
  it("拒絕兩次新密碼不一致", () => {
    expect(
      resetPasswordSchema.safeParse({
        confirmPassword: "different123",
        newPassword: validPassword,
      }).success,
    ).toBe(false);
  });

  it("接受合法的新密碼", () => {
    expect(
      resetPasswordSchema.safeParse({
        confirmPassword: validPassword,
        newPassword: validPassword,
      }).success,
    ).toBe(true);
  });
});
