import { redirect } from "next/navigation";
import { SiteHeader } from "@/components/layout/site-header";
import { getCurrentUser } from "@/lib/auth/session";
import { countCurrentUserReviewJobs } from "@/lib/review/data";

export default async function ProtectedLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  const user = await getCurrentUser();

  if (!user) {
    redirect("/login?redirectTo=/dashboard");
  }

  const reviewCount = await countCurrentUserReviewJobs();

  return (
    <div className="min-h-screen">
      <SiteHeader
        reviewCount={reviewCount}
        userEmail={user.email ?? "已登入使用者"}
      />
      <main className="mx-auto max-w-6xl px-4 py-10 sm:px-6">{children}</main>
    </div>
  );
}
