import { fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { FileDropzone } from "./file-dropzone";

describe("FileDropzone", () => {
  it("supports keyboard file selection and accessible guidance", async () => {
    const user = userEvent.setup();
    const onFile = vi.fn();
    render(<FileDropzone onFile={onFile} />);

    const button = screen.getByRole("button", {
      name: "拖放 Pokémon GO 截圖到這裡或按 Enter／Space 選擇檔案",
    });
    expect(button).toHaveAccessibleDescription(
      "支援 JPEG、PNG、WebP，最大 10 MB；目前不支援 HEIC／HEIF。",
    );

    const input = document.querySelector('input[type="file"]');
    expect(input).not.toBeNull();
    await user.upload(
      input as HTMLInputElement,
      new File(["image"], "shot.png", { type: "image/png" }),
    );
    expect(onFile).toHaveBeenCalledOnce();
  });

  it("accepts a dropped file and displays errors", () => {
    const onFile = vi.fn();
    render(<FileDropzone error="格式不支援" onFile={onFile} />);
    const button = screen.getByRole("button");
    fireEvent.drop(button, {
      dataTransfer: {
        files: [new File(["image"], "shot.webp", { type: "image/webp" })],
      },
    });
    expect(onFile).toHaveBeenCalledOnce();
    expect(screen.getByRole("alert")).toHaveTextContent("格式不支援");
  });
});
