import { createServerClient } from "@supabase/ssr";
import { type NextRequest, NextResponse } from "next/server";
import { getSafeRedirectPath } from "@/lib/auth/redirects";
import { getSupabasePublicEnvironment } from "./env";
import type { Database } from "./database.types";

const PRIVATE_PATHS = ["/dashboard", "/app"];
const PUBLIC_AUTH_PATHS = ["/login", "/register", "/forgot-password"];

function matchesPath(pathname: string, route: string): boolean {
  return pathname === route || pathname.startsWith(`${route}/`);
}

function copyAuthResponse(
  source: NextResponse,
  destination: NextResponse,
): NextResponse {
  source.cookies.getAll().forEach((cookie) => destination.cookies.set(cookie));

  ["cache-control", "expires", "pragma"].forEach((headerName) => {
    const value = source.headers.get(headerName);
    if (value) {
      destination.headers.set(headerName, value);
    }
  });

  return destination;
}

export async function updateSession(
  request: NextRequest,
): Promise<NextResponse> {
  let response = NextResponse.next({ request });
  const { anonKey, url } = getSupabasePublicEnvironment();

  const supabase = createServerClient<Database>(url, anonKey, {
    cookies: {
      getAll() {
        return request.cookies.getAll();
      },
      setAll(cookiesToSet, headers) {
        cookiesToSet.forEach(({ name, value }) => {
          request.cookies.set(name, value);
        });

        response = NextResponse.next({ request });
        cookiesToSet.forEach(({ name, options, value }) => {
          response.cookies.set(name, value, options);
        });
        Object.entries(headers).forEach(([name, value]) => {
          response.headers.set(name, value);
        });
      },
    },
  });

  const { data } = await supabase.auth.getClaims();
  const isAuthenticated = Boolean(data?.claims.sub);
  const { pathname, search } = request.nextUrl;

  if (
    !isAuthenticated &&
    PRIVATE_PATHS.some((route) => matchesPath(pathname, route))
  ) {
    const loginUrl = new URL("/login", request.url);
    loginUrl.searchParams.set(
      "redirectTo",
      getSafeRedirectPath(`${pathname}${search}`),
    );
    return copyAuthResponse(response, NextResponse.redirect(loginUrl));
  }

  if (
    isAuthenticated &&
    PUBLIC_AUTH_PATHS.some((route) => matchesPath(pathname, route))
  ) {
    return copyAuthResponse(
      response,
      NextResponse.redirect(new URL("/dashboard", request.url)),
    );
  }

  return response;
}
