import Link from "next/link";

const SUPPORTED_SCREENS = [
  "Pokémon GO iPhone 截圖",
  "繁體中文介面",
  "Pokémon 詳細資訊頁",
  "隊長評價頁",
];

export default function HomePage() {
  return (
    <main>
      <section className="relative overflow-hidden">
        <div className="absolute inset-0 -z-10 bg-[radial-gradient(circle_at_top_left,_#e0e7ff,_transparent_45%),radial-gradient(circle_at_bottom_right,_#d1fae5,_transparent_40%)]" />
        <div className="mx-auto grid min-h-[calc(100vh-4rem)] max-w-6xl items-center gap-12 px-4 py-16 sm:px-6 lg:grid-cols-[1.15fr_0.85fr]">
          <div>
            <p className="mb-4 text-sm font-bold uppercase tracking-[0.2em] text-indigo-700">
              Authentication Foundation
            </p>
            <h1 className="max-w-3xl text-4xl font-black tracking-tight text-slate-950 sm:text-6xl">
              讓每一張 Pokémon GO 截圖，成為可整理的收藏紀錄。
            </h1>
            <p className="mt-6 max-w-2xl text-lg leading-8 text-slate-600">
              Pokémon GO Manager
              是以繁體中文玩家為核心的個人收藏管理工具。目前已完成安全登入與資料基礎，辨識與收藏功能將在後續步驟逐步推出。
            </p>
            <div className="mt-8 flex flex-wrap gap-3">
              <Link
                className="rounded-xl bg-indigo-600 px-5 py-3 font-semibold text-white shadow-lg shadow-indigo-200 hover:bg-indigo-700"
                href="/register"
              >
                建立帳號
              </Link>
              <Link
                className="rounded-xl border border-slate-300 bg-white px-5 py-3 font-semibold text-slate-800 hover:bg-slate-50"
                href="/login"
              >
                登入
              </Link>
            </div>
          </div>
          <div className="rounded-3xl border border-white/70 bg-white/80 p-7 shadow-2xl shadow-indigo-200/50 backdrop-blur">
            <h2 className="text-lg font-bold text-slate-950">目前規劃支援</h2>
            <ul className="mt-5 space-y-3">
              {SUPPORTED_SCREENS.map((item) => (
                <li
                  className="flex items-center gap-3 rounded-2xl bg-slate-50 px-4 py-3 text-slate-700"
                  key={item}
                >
                  <span
                    aria-hidden="true"
                    className="flex size-7 items-center justify-center rounded-full bg-emerald-100 text-sm font-bold text-emerald-700"
                  >
                    ✓
                  </span>
                  {item}
                </li>
              ))}
            </ul>
            <p className="mt-5 text-sm leading-6 text-slate-500">
              本頁不承諾尚未完成的 OCR
              準確率；實際辨識能力將於後續階段驗證。
            </p>
          </div>
        </div>
      </section>
    </main>
  );
}
