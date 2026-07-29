import { describe, expect, it } from "vitest";
import { getSafeRedirectPath, isSafeRedirectPath } from "./redirects";

describe("isSafeRedirectPath", () => {
  it.each(["/dashboard", "/app/test"])("接受站內路徑 %s", (path) => {
    expect(isSafeRedirectPath(path)).toBe(true);
  });

  it.each([
    "https://evil.com",
    "//evil.com",
    "\\evil.com",
    "",
    "/%2F%2Fevil.com",
    "/line\nbreak",
  ])("拒絕不安全路徑 %s", (path) => {
    expect(isSafeRedirectPath(path)).toBe(false);
  });

  it("不安全路徑使用預設 dashboard", () => {
    expect(getSafeRedirectPath("https://evil.com")).toBe("/dashboard");
  });
});
