import Link from "next/link";

export default function AuthLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return (
    <main className="relative flex min-h-screen items-center justify-center overflow-hidden px-4 py-12">
      <div className="absolute inset-0 -z-10 bg-[radial-gradient(circle_at_top,_#e0e7ff,_transparent_52%),linear-gradient(to_bottom,_#f8fafc,_#eef2ff)]" />
      <div className="w-full max-w-md">
        <Link
          className="mb-6 block text-center text-lg font-black tracking-tight text-slate-950"
          href="/"
        >
          Pokémon GO Manager
        </Link>
        {children}
        <p className="mt-6 text-center text-xs leading-5 text-slate-500">
          僅支援 Email 與密碼登入。請勿在共用裝置保存密碼。
        </p>
      </div>
    </main>
  );
}
