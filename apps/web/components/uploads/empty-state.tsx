import Link from "next/link";

export function EmptyState() {
  return (
    <div className="rounded-3xl border border-dashed border-slate-300 bg-white p-10 text-center">
      <h2 className="text-xl font-bold text-slate-950">還沒有上傳紀錄</h2>
      <p className="mt-2 text-sm text-slate-600">選擇第一張 Pokémon GO 截圖開始。</p>
      <Link
        className="mt-5 inline-flex min-h-11 items-center rounded-xl bg-indigo-600 px-5 text-sm font-semibold text-white hover:bg-indigo-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 focus-visible:ring-offset-2"
        href="/uploads/new"
      >
        上傳截圖
      </Link>
    </div>
  );
}
