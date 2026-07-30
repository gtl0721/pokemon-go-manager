import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  cookieSet: vi.fn(),
  exchangeCodeForSession: vi.fn(),
}));

vi.mock("next/headers", () => ({
  cookies: async () => ({ set: mocks.cookieSet }),
}));

vi.mock("@/lib/supabase/server", () => ({
  createClient: async () => ({
    auth: { exchangeCodeForSession: mocks.exchangeCodeForSession },
  }),
}));

import { GET } from "./route";

beforeEach(() => {
  vi.clearAllMocks();
});

describe("auth callback", () => {
  it("exchanges a valid confirmation code and redirects locally", async () => {
    mocks.exchangeCodeForSession.mockResolvedValue({ error: null });
    const response = await GET(
      new Request(
        "http://localhost:3000/auth/callback?code=valid&flow=signup&next=/dashboard",
      ),
    );
    expect(response.headers.get("location")).toBe("http://localhost:3000/dashboard");
  });

  it("fails safely for an invalid code", async () => {
    mocks.exchangeCodeForSession.mockResolvedValue({ error: new Error("invalid") });
    const response = await GET(
      new Request("http://localhost:3000/auth/callback?code=invalid"),
    );
    expect(response.headers.get("location")).toBe(
      "http://localhost:3000/login?error=callback_exchange_failed",
    );
  });

  it("blocks open redirects", async () => {
    mocks.exchangeCodeForSession.mockResolvedValue({ error: null });
    const response = await GET(
      new Request(
        "http://localhost:3000/auth/callback?code=valid&next=https://evil.example",
      ),
    );
    expect(response.headers.get("location")).toBe("http://localhost:3000/dashboard");
  });

  it("marks a valid recovery callback", async () => {
    mocks.exchangeCodeForSession.mockResolvedValue({ error: null });
    const response = await GET(
      new Request(
        "http://localhost:3000/auth/callback?code=valid&flow=recovery&next=/reset-password",
      ),
    );
    expect(response.headers.get("location")).toBe(
      "http://localhost:3000/reset-password",
    );
    expect(mocks.cookieSet).toHaveBeenCalledOnce();
  });
});
