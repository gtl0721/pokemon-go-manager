import { Alert } from "@/components/ui/alert";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import Link from "next/link";
import { getCurrentUser } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";

const FUTURE_FEATURES = [
  {
    description: "從 iPhone 截圖建立待確認資料。",
    href: "/uploads/new",
    title: "上傳 Pokémon 截圖",
  },
  {
    description: "查看辨識流程與歷史結果。",
    href: "/uploads",
    title: "辨識紀錄",
  },
  {
    description: "整理已確認的 Pokémon 資料。",
    href: null,
    title: "我的收藏",
  },
];

export default async function DashboardPage() {
  const user = await getCurrentUser();
  const supabase = await createClient();
  const { data: profile, error } = await supabase
    .from("profiles")
    .select("display_name, locale")
    .eq("id", user?.id ?? "")
    .maybeSingle();

  return (
    <div className="space-y-8">
      <section>
        <p className="text-sm font-bold uppercase tracking-[0.18em] text-indigo-700">
          Dashboard
        </p>
        <h1 className="mt-2 text-3xl font-black tracking-tight text-slate-950">
          歡迎回來，{profile?.display_name || user?.email || "訓練家"}
        </h1>
        <p className="mt-3 text-slate-600">
          登入帳號：{user?.email ?? "無法取得 Email"}
        </p>
      </section>

      {error || !profile ? (
        <Alert variant="error">
          使用者資料初始化失敗，請重新登入或聯絡管理員。
        </Alert>
      ) : (
        <Alert variant="success">
          Profile 已成功載入，語系為 {profile.locale}。
        </Alert>
      )}

      <section aria-labelledby="future-features">
        <h2 className="text-xl font-bold text-slate-950" id="future-features">
          後續功能
        </h2>
        <p className="mt-2 text-sm text-slate-600">
          以下功能將於後續步驟實作。
        </p>
        <div className="mt-5 grid gap-4 md:grid-cols-3">
          {FUTURE_FEATURES.map((feature) => (
            <Card className="shadow-sm" key={feature.title}>
              <CardHeader>
                <h3 className="text-lg font-bold tracking-tight text-slate-950">
                  {feature.title}
                </h3>
              </CardHeader>
              <CardContent>
                <p className="text-sm leading-6 text-slate-600">
                  {feature.description}
                </p>
                <p className="mt-4 text-xs font-semibold uppercase tracking-wide text-slate-400">
                  {feature.href ? (
                    <Link className="text-indigo-700 hover:text-indigo-900" href={feature.href}>
                      開啟功能
                    </Link>
                  ) : (
                    "功能將於後續步驟實作"
                  )}
                </p>
              </CardContent>
            </Card>
          ))}
        </div>
      </section>
    </div>
  );
}
