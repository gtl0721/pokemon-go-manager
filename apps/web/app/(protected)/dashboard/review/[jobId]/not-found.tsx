import Link from "next/link";

export default function ReviewJobNotFound() {
  return (
    <div className="rounded-3xl border border-slate-200 bg-white p-10 text-center">
      <h1 className="text-2xl font-black text-slate-950">找不到待確認項目</h1>
      <p className="mt-3 text-sm leading-6 text-slate-600">
        此項目不存在、不屬於目前帳號，或已經完成確認。
      </p>
      <Link
        className="mt-6 inline-flex min-h-11 items-center rounded-xl bg-indigo-600 px-5 text-sm font-bold text-white"
        href="/dashboard/review"
      >
        返回待確認清單
      </Link>
    </div>
  );
}
