import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { LoginForm } from "./login-form";
import { RegisterForm } from "./register-form";
import type { AuthActionState } from "@/lib/auth/action-state";

vi.mock("@/lib/auth/actions", () => ({
  initialAuthActionState: { success: false },
  signIn: vi.fn(),
  signUp: vi.fn(),
}));

const inertAction = async (): Promise<AuthActionState> => ({ success: false });

describe("LoginForm", () => {
  it("顯示登入所需欄位與連結", () => {
    render(<LoginForm action={inertAction} />);

    expect(screen.getByLabelText(/Email/)).toBeInTheDocument();
    expect(
      screen.getByLabelText(/密碼/, { selector: "input" }),
    ).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "登入" })).toBeInTheDocument();
    expect(
      screen.getByRole("link", { name: "忘記密碼？" }),
    ).toHaveAttribute("href", "/forgot-password");
    expect(screen.getByRole("link", { name: "建立帳號" })).toHaveAttribute(
      "href",
      "/register",
    );
  });
});

describe("RegisterForm", () => {
  it("顯示註冊所需欄位", () => {
    render(<RegisterForm action={inertAction} />);

    expect(screen.getByLabelText(/Email/)).toBeInTheDocument();
    expect(
      screen.getByLabelText(/^密碼/, { selector: "input" }),
    ).toBeInTheDocument();
    expect(
      screen.getByLabelText(/確認密碼/, { selector: "input" }),
    ).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "註冊" })).toBeInTheDocument();
  });
});
