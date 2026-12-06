import { redirect } from "next/navigation";
import { getPublicSupabaseConfig } from "@/lib/supabase/env";
import { createClient } from "@/lib/supabase/server";

export async function angemeldeteSitzung() {
  if (!getPublicSupabaseConfig()) {
    redirect("/login");
  }

  const supabase = await createClient();
  const { data, error } = await supabase.auth.getUser();
  if (error || !data.user) {
    redirect("/login");
  }

  return { supabase, userId: data.user.id };
}
