import { describe, expect, it } from "vitest";
import { mapAuthError } from "./error-messages";

describe("mapAuthError", () => {
  it("映射已知 Supabase error code", () => {
    expect(mapAuthError({ code: "email_not_confirmed" })).toBe(
      "請先完成信箱驗證後再登入。",
    );
  });

  it("未知錯誤使用通用訊息", () => {
    expect(mapAuthError({ code: "future_error_code" })).toBe(
      "驗證服務發生未預期錯誤，請稍後再試。",
    );
  });
});
