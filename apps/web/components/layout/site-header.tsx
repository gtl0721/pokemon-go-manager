import Link from "next/link";
import { UserMenu } from "./user-menu";

type SiteHeaderProps = {
  reviewCount?: number;
  userEmail?: string;
};

export function SiteHeader({
  reviewCount = 0,
  userEmail,
}: SiteHeaderProps) {
  return (
    <header className="border-b border-slate-200/80 bg-white/90 backdrop-blur">
      <div className="mx-auto flex min-h-16 max-w-6xl flex-wrap items-center justify-between gap-3 px-4 py-2 sm:px-6">
        <Link
          className="font-bold tracking-tight text-slate-950"
          href={userEmail ? "/dashboard" : "/"}
        >
          Pokémon GO Manager
        </Link>
        {userEmail ? (
          <div className="flex flex-wrap items-center justify-end gap-2 sm:gap-4">
            <Link
              className="text-sm font-semibold text-indigo-700 hover:text-indigo-900"
              href="/dashboard"
            >
              Dashboard
            </Link>
            <Link
              className="text-sm font-semibold text-indigo-700 hover:text-indigo-900"
              href="/uploads"
            >
              上傳紀錄
            </Link>
            <Link
              className="inline-flex items-center gap-1.5 text-sm font-semibold text-indigo-700 hover:text-indigo-900"
              href="/dashboard/review"
            >
              OCR 待確認
              {reviewCount > 0 ? (
                <span className="inline-flex min-w-5 items-center justify-center rounded-full bg-amber-100 px-1.5 py-0.5 text-xs font-black text-amber-900">
                  {reviewCount > 99 ? "99+" : reviewCount}
                </span>
              ) : null}
            </Link>
            <UserMenu email={userEmail} />
          </div>
        ) : (
          <nav aria-label="主要導覽" className="flex items-center gap-2">
            <Link
              className="rounded-lg px-3 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-100"
              href="/login"
            >
              登入
            </Link>
            <Link
              className="rounded-lg bg-indigo-600 px-3 py-2 text-sm font-semibold text-white hover:bg-indigo-700"
              href="/register"
            >
              註冊
            </Link>
          </nav>
        )}
      </div>
    </header>
  );
}
