import Link from "next/link";
import { UserMenu } from "./user-menu";

type SiteHeaderProps = {
  userEmail?: string;
};

export function SiteHeader({ userEmail }: SiteHeaderProps) {
  return (
    <header className="border-b border-slate-200/80 bg-white/90 backdrop-blur">
      <div className="mx-auto flex min-h-16 max-w-6xl items-center justify-between gap-4 px-4 sm:px-6">
        <Link
          className="font-bold tracking-tight text-slate-950"
          href={userEmail ? "/dashboard" : "/"}
        >
          Pokémon GO Manager
        </Link>
        {userEmail ? (
          <div className="flex items-center gap-4">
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
