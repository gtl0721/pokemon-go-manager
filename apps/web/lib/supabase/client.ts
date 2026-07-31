import "client-only";

import { createBrowserClient } from "@supabase/ssr";
import { getSupabasePublicEnvironment } from "./env";
import type { Database } from "./database.types";

export function createClient() {
  const { anonKey, url } = getSupabasePublicEnvironment();

  return createBrowserClient<Database>(url, anonKey);
}
