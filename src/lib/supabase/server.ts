import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";
import { getPublicSupabaseConfig } from "@/lib/supabase/env";

export async function createClient() {
  const config = getPublicSupabaseConfig();
  if (!config) {
    throw new Error("Supabase ist nicht konfiguriert.");
  }

  const cookieStore = await cookies();
  return createServerClient(config.url, config.anonKey, {
    cookies: {
      getAll() {
        return cookieStore.getAll();
      },
      setAll(cookiesToSet) {
        try {
          for (const { name, value, options } of cookiesToSet) {
            cookieStore.set(name, value, options);
          }
        } catch {
          // In einer Server Component sind Cookies nur lesbar.
          // Der Proxy schreibt eine erneuerte Sitzung.
        }
      },
    },
  });
}
