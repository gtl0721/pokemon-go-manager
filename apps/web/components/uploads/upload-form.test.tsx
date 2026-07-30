import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { UploadForm } from "./upload-form";

const mocks = vi.hoisted(() => ({
  finalizeUpload: vi.fn(),
  markUploadFailed: vi.fn(),
  reserveUpload: vi.fn(),
  uploadToSignedUrl: vi.fn(),
}));

vi.mock("@/lib/uploads/actions", () => ({
  finalizeUpload: mocks.finalizeUpload,
  markUploadFailed: mocks.markUploadFailed,
  reserveUpload: mocks.reserveUpload,
}));

vi.mock("@/lib/supabase/client", () => ({
  createClient: () => ({
    storage: {
      from: () => ({ uploadToSignedUrl: mocks.uploadToSignedUrl }),
    },
  }),
}));

beforeEach(() => {
  vi.clearAllMocks();
  vi.stubGlobal(
    "createImageBitmap",
    vi.fn().mockResolvedValue({ close: vi.fn(), height: 2532, width: 1170 }),
  );
  Object.defineProperties(URL, {
    createObjectURL: {
      configurable: true,
      value: vi.fn(() => "blob:preview"),
    },
    revokeObjectURL: {
      configurable: true,
      value: vi.fn(),
    },
  });
});

async function selectValidFile(user: ReturnType<typeof userEvent.setup>) {
  const input = document.querySelector('input[type="file"]');
  await user.upload(
    input as HTMLInputElement,
    new File(["valid"], "pokemon.png", { type: "image/png" }),
  );
  await screen.findByAltText("待上傳預覽：pokemon.png");
}

describe("UploadForm", () => {
  it("previews and removes a selected file", async () => {
    const user = userEvent.setup();
    render(<UploadForm />);
    await selectValidFile(user);
    expect(screen.getByText("1170 × 2532px")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "移除圖片" }));
    expect(screen.getByRole("button", { name: /拖放 Pokémon GO 截圖/ })).toBeVisible();
  });

  it("shows invalid type feedback", async () => {
    render(<UploadForm />);
    const input = document.querySelector('input[type="file"]');
    fireEvent.change(input as HTMLInputElement, {
      target: {
        files: [new File(["bad"], "pokemon.heic", { type: "image/heic" })],
      },
    });
    expect(await screen.findByText("僅支援 JPEG、PNG 與 WebP 圖片。")).toBeVisible();
  });

  it("uploads once, finalizes, and shows success", async () => {
    const user = userEvent.setup();
    mocks.reserveUpload.mockResolvedValue({
      reservation: {
        bucket: "pokemon-screenshots",
        path: "user/upload/pokemon.png",
        token: "short-lived-token",
        uploadId: "30000000-0000-4000-8000-000000000001",
      },
      success: true,
    });
    mocks.uploadToSignedUrl.mockResolvedValue({ data: { path: "ok" }, error: null });
    mocks.finalizeUpload.mockResolvedValue({
      idempotent: false,
      jobId: "40000000-0000-4000-8000-000000000001",
      success: true,
      uploadId: "30000000-0000-4000-8000-000000000001",
    });
    render(<UploadForm />);
    await selectValidFile(user);
    const submit = screen.getByRole("button", { name: "開始上傳" });
    await user.dblClick(submit);
    await screen.findByText("上傳完成，已建立等待後續辨識的工作。");
    expect(mocks.reserveUpload).toHaveBeenCalledOnce();
    expect(mocks.uploadToSignedUrl).toHaveBeenCalledOnce();
    expect(mocks.finalizeUpload).toHaveBeenCalledOnce();
  });

  it("keeps the file and offers retry after upload failure", async () => {
    const user = userEvent.setup();
    mocks.reserveUpload.mockResolvedValue({
      reservation: {
        bucket: "pokemon-screenshots",
        path: "user/upload/pokemon.png",
        token: "short-lived-token",
        uploadId: "30000000-0000-4000-8000-000000000001",
      },
      success: true,
    });
    mocks.uploadToSignedUrl.mockResolvedValue({
      data: null,
      error: new Error("network"),
    });
    mocks.markUploadFailed.mockResolvedValue({ success: true });
    render(<UploadForm />);
    await selectValidFile(user);
    await user.click(screen.getByRole("button", { name: "開始上傳" }));
    await waitFor(() =>
      expect(screen.getByRole("button", { name: "重試上傳" })).toBeEnabled(),
    );
    expect(screen.getByRole("alert")).toHaveTextContent("圖片上傳失敗");
  });

  it("sanitizes a rejected upload request and keeps retry available", async () => {
    const user = userEvent.setup();
    mocks.reserveUpload.mockResolvedValue({
      reservation: {
        bucket: "pokemon-screenshots",
        path: "user/upload/pokemon.png",
        token: "short-lived-token",
        uploadId: "30000000-0000-4000-8000-000000000001",
      },
      success: true,
    });
    mocks.uploadToSignedUrl.mockRejectedValue(new Error("raw network detail"));
    mocks.markUploadFailed.mockResolvedValue({ success: true });
    render(<UploadForm />);
    await selectValidFile(user);
    await user.click(screen.getByRole("button", { name: "開始上傳" }));
    await waitFor(() =>
      expect(screen.getByRole("button", { name: "重試上傳" })).toBeEnabled(),
    );
    expect(screen.getByRole("alert")).toHaveTextContent("上傳連線中斷");
    expect(screen.getByRole("alert")).not.toHaveTextContent("raw network detail");
  });
});
