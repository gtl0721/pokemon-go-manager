import type { Metadata } from "next";
import Link from "next/link";
import { EmptyState } from "@/components/uploads/empty-state";
import { UploadStatusBadge } from "@/components/uploads/upload-status-badge";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { listCurrentUserUploads } from "@/lib/uploads/data";
import { RECOGNITION_STATUS_LABELS } from "@/lib/uploads/status";

export const metadata: Metadata = {
  title: "上傳紀錄",
};

const dateFormatter = new Intl.DateTimeFormat("zh-TW", {
  dateStyle: "medium",
  timeStyle: "short",
});

export default async function UploadsPage() {
  const uploads = await listCurrentUserUploads();

  return (
    <div className="space-y-8">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-sm font-bold uppercase tracking-[0.18em] text-indigo-700">
            Uploads
          </p>
          <h1 className="mt-2 text-3xl font-black tracking-tight text-slate-950">
            上傳紀錄
          </h1>
          <p className="mt-2 text-slate-600">只會顯示你自己的 Pokémon GO 截圖。</p>
        </div>
        <Link
          className="inline-flex min-h-11 items-center rounded-xl bg-indigo-600 px-5 text-sm font-semibold text-white hover:bg-indigo-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 focus-visible:ring-offset-2"
          href="/uploads/new"
        >
          上傳新截圖
        </Link>
      </header>

      {uploads.length === 0 ? (
        <EmptyState />
      ) : (
        <div className="grid gap-4">
          {uploads.map((upload) => (
            <Card className="shadow-sm" key={upload.id}>
              <CardHeader className="flex-row items-start justify-between gap-4">
                <div>
                  <h2 className="font-bold text-slate-950">
                    {upload.originalFilename ?? "未命名圖片"}
                  </h2>
                  <p className="mt-1 text-sm text-slate-500">
                    {dateFormatter.format(new Date(upload.createdAt))}
                  </p>
                </div>
                <UploadStatusBadge status={upload.status} />
              </CardHeader>
              <CardContent className="flex flex-wrap items-center justify-between gap-3">
                <p className="text-sm text-slate-600">
                  辨識工作：
                  {upload.recognitionStatus
                    ? RECOGNITION_STATUS_LABELS[upload.recognitionStatus]
                    : "尚未建立"}
                </p>
                <Link
                  className="text-sm font-bold text-indigo-700 hover:text-indigo-900"
                  href={`/uploads/${upload.id}`}
                >
                  查看詳情
                </Link>
              </CardContent>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
