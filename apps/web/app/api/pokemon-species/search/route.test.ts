import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  getUser: vi.fn(),
  rpc: vi.fn(),
}));

vi.mock("@/lib/supabase/server", () => ({
  createClient: async () => ({
    auth: { getUser: mocks.getUser },
    rpc: mocks.rpc,
  }),
}));

import { GET } from "./route";

const row = {
  generation: 2,
  id: 248,
  name_en: "Tyranitar",
  name_ja: "バンギラス",
  name_zh_tw: "班基拉斯",
  national_dex_number: 248,
  slug: "tyranitar",
};

beforeEach(() => {
  vi.clearAllMocks();
  mocks.getUser.mockResolvedValue({
    data: { user: { id: "10000000-0000-4000-8000-000000000001" } },
    error: null,
  });
  mocks.rpc.mockResolvedValue({ data: [row], error: null });
});

describe("GET /api/pokemon-species/search", () => {
  it("searches through the authenticated, bounded RPC", async () => {
    const response = await GET(
      new Request("http://localhost/api/pokemon-species/search?q=0248&limit=25"),
    );

    expect(response.status).toBe(200);
    expect(mocks.rpc).toHaveBeenCalledWith("search_pokemon_species", {
      result_limit: 25,
      search_query: "0248",
    });
    await expect(response.json()).resolves.toEqual({
      items: [
        expect.objectContaining({
          id: 248,
          label: "#0248 班基拉斯 Tyranitar",
          slug: "tyranitar",
        }),
      ],
    });
  });

  it("rejects unauthenticated requests before calling the RPC", async () => {
    mocks.getUser.mockResolvedValue({
      data: { user: null },
      error: new Error("expired"),
    });

    const response = await GET(
      new Request("http://localhost/api/pokemon-species/search?q=pikachu"),
    );

    expect(response.status).toBe(401);
    expect(mocks.rpc).not.toHaveBeenCalled();
  });

  it("rejects oversized search text", async () => {
    const response = await GET(
      new Request(
        `http://localhost/api/pokemon-species/search?q=${"a".repeat(101)}`,
      ),
    );

    expect(response.status).toBe(400);
    expect(mocks.getUser).not.toHaveBeenCalled();
  });
});
