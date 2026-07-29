import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import { PasswordInput } from "./password-input";

describe("PasswordInput", () => {
  it("預設隱藏密碼並可切換顯示狀態", async () => {
    const user = userEvent.setup();
    render(
      <PasswordInput
        autoComplete="current-password"
        id="password"
        label="密碼"
        name="password"
      />,
    );

    const input = screen.getByLabelText("密碼");
    const toggle = screen.getByRole("button", { name: "顯示密碼" });

    expect(input).toHaveAttribute("type", "password");
    await user.click(toggle);
    expect(input).toHaveAttribute("type", "text");
    expect(
      screen.getByRole("button", { name: "隱藏密碼" }),
    ).toBeInTheDocument();
  });
});
