import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { FileMetadata } from "@/components/uploads/file-metadata";
import { ImagePreview } from "@/components/uploads/image-preview";
import { UploadStatusBadge } from "@/components/uploads/upload-status-badge";
import { Alert } from "@/components/ui/alert";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { getCurrentUserUploadDetail } from "@/lib/uploads/data";
import { RECOGNITION_STATUS_LABELS } from "@/lib/uploads/status";

type UploadDetailPageProps = {
  params: Promise<{ id: string }>;
};

export const metadata: Metadata = {
  title: "上傳詳情",
};

const dateFormatter = new Intl.DateTimeFormat("zh-TW", {
  dateStyle: "long",
  timeStyle: "short",
});

export default async function UploadDetailPage({ params }: UploadDetailPageProps) {
  const { id } = await params;
  const detail = await getCurrentUserUploadDetail(id);
  if (!detail) notFound();

  const { item, previewUrl } = detail;

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <Link className="text-sm font-bold text-indigo-700 hover:text-indigo-900" href="/uploads">
        ← 返回上傳紀錄
      </Link>
      <header className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <p className="text-sm font-bold uppercase tracking-[0.18em] text-indigo-700">
            Upload Detail
          </p>
          <h1 className="mt-2 break-all text-3xl font-black tracking-tight text-slate-950">
            {item.originalFilename ?? "未命名圖片"}
          </h1>
          <p className="mt-2 text-sm text-slate-500">
            建立於 {dateFormatter.format(new Date(item.createdAt))}
          </p>
        </div>
        <UploadStatusBadge status={item.status} />
      </header>

      {previewUrl && item.width && item.height ? (
        <ImagePreview
          alt={`上傳預覽：${item.originalFilename ?? "Pokémon GO 截圖"}`}
          height={item.height}
          src={previewUrl}
          width={item.width}
        />
      ) : (
        <Alert variant="info">圖片尚未完成上傳，因此目前沒有預覽。</Alert>
      )}

      <FileMetadata
        contentType={item.contentType}
        fileSizeBytes={item.fileSizeBytes}
        height={item.height}
        width={item.width}
      />

      <Card className="shadow-sm">
        <CardHeader>
          <h2 className="text-lg font-bold text-slate-950">處理狀態</h2>
        </CardHeader>
        <CardContent className="space-y-3 text-sm text-slate-700">
          <p>
            辨識工作：
            {item.recognitionStatus
              ? RECOGNITION_STATUS_LABELS[item.recognitionStatus]
              : "尚未建立"}
          </p>
          {item.failureCode ? (
            <Alert variant="error">上傳未完成，請返回上傳頁重新嘗試。</Alert>
          ) : null}
          <p className="text-slate-500">
            OCR Worker 會在背景處理圖片；辨識成功後狀態會變成等待確認。
            Review UI 將在後續 Step 實作。
          </p>
        </CardContent>
      </Card>
    </div>
  );
}
