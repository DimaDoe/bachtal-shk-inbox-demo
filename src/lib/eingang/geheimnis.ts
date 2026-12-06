import { createHash, timingSafeEqual } from "node:crypto";

export function istPlatzhalter(value: string): boolean {
  const trimmed = value.trim();
  if (!trimmed) return true;
  if (trimmed.includes("YOUR_")) return true;
  return false;
}

export function geheimnisErlaubt(
  header: string | null,
  erwartet: string | undefined,
): boolean {
  const erwartetTrim = erwartet?.trim() ?? "";
  if (!erwartetTrim || istPlatzhalter(erwartetTrim)) return false;
  if (!header) return false;
  const match = /^Bearer\s+(\S+)\s*$/i.exec(header.trim());
  const gegeben = match?.[1];
  if (!gegeben) return false;
  const links = createHash("sha256").update(gegeben).digest();
  const rechts = createHash("sha256").update(erwartetTrim).digest();
  return timingSafeEqual(links, rechts);
}
