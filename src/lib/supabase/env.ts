export type PublicSupabaseConfig = {
  url: string;
  anonKey: string;
};

function isPlaceholder(value: string): boolean {
  if (value.trim() === "") return true;
  if (value.includes("YOUR_PROJECT_REF")) return true;
  if (value.includes("YOUR_")) return true;
  if (value === "your-anon-key") return true;
  return false;
}

export function getPublicSupabaseConfig(): PublicSupabaseConfig | null {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !anonKey) return null;
  if (isPlaceholder(url) || isPlaceholder(anonKey)) return null;
  return { url, anonKey };
}
