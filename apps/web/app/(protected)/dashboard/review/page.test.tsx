import { render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  listCurrentUserReviewJobs: vi.fn(),
}));

vi.mock("@/lib/review/data", () => ({
  listCurrentUserReviewJobs: mocks.listCurrentUserReviewJobs,
}));

import ReviewListPage from "./page";

beforeEach(() => {
  vi.clearAllMocks();
  mocks.listCurrentUserReviewJobs.mockResolvedValue([]);
});

describe("ReviewListPage", () => {
  it("renders the required empty state", async () => {
    const page = await ReviewListPage({
      searchParams: Promise.resolve({}),
    });

    render(page);

    expect(
      screen.getByRole("heading", {
        name: "目前沒有待確認的辨識結果",
      }),
    ).toBeInTheDocument();
    expect(screen.getByText("0 筆待確認")).toBeInTheDocument();
  });

  it("shows a confirmation success message after redirect", async () => {
    const page = await ReviewListPage({
      searchParams: Promise.resolve({ confirmed: "1" }),
    });

    render(page);

    expect(
      screen.getByText("辨識結果已確認並加入收藏。"),
    ).toBeInTheDocument();
  });
});
