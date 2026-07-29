import "client-only";

import { createBrowserClient } from "@supabase/ssr";
import { getSupabasePublicEnvironment } from "./env";

export function createClient() {
  const { anonKey, url } = getSupabasePublicEnvironment();

  return createBrowserClient(url, anonKey);
}
