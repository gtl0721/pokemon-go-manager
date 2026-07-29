import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import {
  AUTH_RECOVERY_COOKIE,
  AUTH_RECOVERY_MAX_AGE_SECONDS,
} from "@/lib/auth/recovery";
import { getSafeRedirectPath } from "@/lib/auth/redirects";
import { createClient } from "@/lib/supabase/server";

export async function GET(request: Request) {
  const requestUrl = new URL(request.url);
  const code = requestUrl.searchParams.get("code");
  const flow = requestUrl.searchParams.get("flow");
  const nextPath = getSafeRedirectPath(
    requestUrl.searchParams.get("next"),
    "/dashboard",
  );

  if (!code) {
    return NextResponse.redirect(
      new URL("/login?error=callback_code_missing", request.url),
    );
  }

  const supabase = await createClient();
  const { error } = await supabase.auth.exchangeCodeForSession(code);

  if (error) {
    return NextResponse.redirect(
      new URL("/login?error=callback_exchange_failed", request.url),
    );
  }

  if (flow === "recovery" && nextPath === "/reset-password") {
    const cookieStore = await cookies();
    cookieStore.set(AUTH_RECOVERY_COOKIE, "active", {
      httpOnly: true,
      maxAge: AUTH_RECOVERY_MAX_AGE_SECONDS,
      path: "/",
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production",
    });
  }

  return NextResponse.redirect(new URL(nextPath, request.url));
}
