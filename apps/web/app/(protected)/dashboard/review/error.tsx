"use client";

import { Button } from "@/components/ui/button";

export default function ReviewListError({
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <div className="rounded-3xl border border-red-200 bg-red-50 p-8">
      <h2 className="text-xl font-bold text-red-900">無法載入待確認項目</h2>
      <p className="mt-2 text-sm text-red-800">
        請確認 Supabase 連線後再試一次。系統不會在錯誤頁顯示資料庫細節。
      </p>
      <Button className="mt-5" onClick={reset} type="button">
        重新載入
      </Button>
    </div>
  );
}
