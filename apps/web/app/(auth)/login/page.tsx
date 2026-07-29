import type { Metadata } from "next";
import { LoginForm } from "@/components/auth/login-form";
import { Alert } from "@/components/ui/alert";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { getSafeRedirectPath } from "@/lib/auth/redirects";

export const metadata: Metadata = {
  title: "登入",
};

type LoginPageProps = {
  searchParams: Promise<{
    error?: string;
    passwordUpdated?: string;
    redirectTo?: string;
  }>;
};

export default async function LoginPage({ searchParams }: LoginPageProps) {
  const parameters = await searchParams;
  const redirectTo = getSafeRedirectPath(parameters.redirectTo);

  return (
    <Card>
      <CardHeader>
        <CardTitle>登入</CardTitle>
        <CardDescription>
          使用已完成信箱驗證的 Email 與密碼登入。
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-5">
        {parameters.passwordUpdated === "1" ? (
          <Alert variant="success">密碼已更新，請使用新密碼重新登入。</Alert>
        ) : null}
        {parameters.error ? (
          <Alert variant="error">驗證連結無效或已過期，請重新操作。</Alert>
        ) : null}
        <LoginForm redirectTo={redirectTo} />
      </CardContent>
    </Card>
  );
}
