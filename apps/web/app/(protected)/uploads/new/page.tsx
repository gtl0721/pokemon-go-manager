import type { Metadata } from "next";
import Link from "next/link";
import { UploadForm } from "@/components/uploads/upload-form";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";

export const metadata: Metadata = {
  title: "上傳 Pokémon GO 截圖",
};

export default function NewUploadPage() {
  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <Link className="text-sm font-bold text-indigo-700 hover:text-indigo-900" href="/uploads">
        ← 返回上傳紀錄
      </Link>
      <Card>
        <CardHeader>
          <CardTitle>上傳 Pokémon GO 截圖</CardTitle>
          <CardDescription>
            圖片會由瀏覽器直接傳到 private Supabase Storage，不經過 Next.js 伺服器。
          </CardDescription>
        </CardHeader>
        <CardContent>
          <UploadForm />
        </CardContent>
      </Card>
    </div>
  );
}
