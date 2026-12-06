import { createBrowserClient } from "@supabase/ssr";
import { getPublicSupabaseConfig } from "@/lib/supabase/env";

export function createClient() {
  const config = getPublicSupabaseConfig();
  if (!config) {
    throw new Error("Supabase ist nicht konfiguriert.");
  }
  return createBrowserClient(config.url, config.anonKey);
}
