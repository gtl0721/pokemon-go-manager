"use client";

import Link from "next/link";
import { Button } from "@/components/ui/button";

export default function ReviewDetailError({
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <div className="rounded-3xl border border-red-200 bg-red-50 p-8">
      <h2 className="text-xl font-bold text-red-900">無法載入辨識確認頁</h2>
      <p className="mt-2 text-sm text-red-800">
        截圖或欄位可能暫時無法讀取。請重試或返回清單。
      </p>
      <div className="mt-5 flex flex-wrap gap-3">
        <Button onClick={reset} type="button">
          重新載入
        </Button>
        <Link
          className="inline-flex min-h-11 items-center rounded-xl border border-red-300 bg-white px-5 text-sm font-semibold text-red-900"
          href="/dashboard/review"
        >
          返回清單
        </Link>
      </div>
    </div>
  );
}
