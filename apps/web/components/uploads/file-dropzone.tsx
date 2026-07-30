"use client";

import { useRef } from "react";
import { cn } from "@/lib/utils";

type FileDropzoneProps = {
  disabled?: boolean;
  error?: string;
  onFile: (file: File) => void;
};

export function FileDropzone({
  disabled = false,
  error,
  onFile,
}: FileDropzoneProps) {
  const inputRef = useRef<HTMLInputElement>(null);

  function acceptFiles(files: FileList | null) {
    const file = files?.[0];
    if (file) onFile(file);
  }

  return (
    <div>
      <button
        aria-describedby={error ? "upload-dropzone-error" : "upload-dropzone-help"}
        className={cn(
          "flex min-h-48 w-full flex-col items-center justify-center rounded-3xl border-2 border-dashed border-slate-300 bg-slate-50 px-6 text-center transition hover:border-indigo-400 hover:bg-indigo-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 focus-visible:ring-offset-2",
          disabled && "cursor-not-allowed opacity-60",
        )}
        disabled={disabled}
        onClick={() => inputRef.current?.click()}
        onDragOver={(event) => event.preventDefault()}
        onDrop={(event) => {
          event.preventDefault();
          if (!disabled) acceptFiles(event.dataTransfer.files);
        }}
        type="button"
      >
        <span className="text-base font-bold text-slate-900">
          拖放 Pokémon GO 截圖到這裡
        </span>
        <span className="mt-2 text-sm text-slate-600">或按 Enter／Space 選擇檔案</span>
      </button>
      <input
        accept=".jpg,.jpeg,.png,.webp,image/jpeg,image/png,image/webp"
        className="sr-only"
        disabled={disabled}
        onChange={(event) => acceptFiles(event.target.files)}
        ref={inputRef}
        type="file"
      />
      <p className="mt-3 text-sm text-slate-500" id="upload-dropzone-help">
        支援 JPEG、PNG、WebP，最大 10 MB；目前不支援 HEIC／HEIF。
      </p>
      {error ? (
        <p
          className="mt-2 text-sm font-semibold text-red-700"
          id="upload-dropzone-error"
          role="alert"
        >
          {error}
        </p>
      ) : null}
    </div>
  );
}
