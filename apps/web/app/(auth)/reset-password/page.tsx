import type { Metadata } from "next";
import Link from "next/link";
import { cookies } from "next/headers";
import { ResetPasswordForm } from "@/components/auth/reset-password-form";
import { Alert } from "@/components/ui/alert";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { AUTH_RECOVERY_COOKIE } from "@/lib/auth/recovery";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = {
  title: "重設密碼",
};

export default async function ResetPasswordPage() {
  const cookieStore = await cookies();
  const hasRecoveryMarker =
    cookieStore.get(AUTH_RECOVERY_COOKIE)?.value === "active";
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  const canResetPassword = Boolean(user && hasRecoveryMarker);

  return (
    <Card>
      <CardHeader>
        <CardTitle>重設密碼</CardTitle>
        <CardDescription>
          設定新密碼後，系統會登出並要求以新密碼重新登入。
        </CardDescription>
      </CardHeader>
      <CardContent>
        {canResetPassword ? (
          <ResetPasswordForm />
        ) : (
          <div className="space-y-4">
            <Alert variant="error">
              密碼重設連結無效或已過期，請重新申請密碼重設信。
            </Alert>
            <Link
              className="inline-flex font-semibold text-indigo-700 hover:text-indigo-900"
              href="/forgot-password"
            >
              重新申請密碼重設信
            </Link>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
