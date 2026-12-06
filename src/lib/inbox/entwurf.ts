import { MELDUNG_ENTWURF_LEER, MELDUNG_ENTWURF_UNSINN } from "./meldungen";

export type EntwurfPruefung =
  | { ok: true; text: string }
  | { ok: false; meldung: string };

function istUnsinn(text: string): boolean {
  if (text.length < 12) return true;
  if (!/\p{L}/u.test(text)) return true;

  const compact = text.toLocaleLowerCase("de").replace(/[^a-zäöüß]/g, "");
  if (compact.length === 0) return true;
  if (/^(.)\1+$/u.test(compact)) return true;
  if (/^(asdf|qwerty|qwert|yxcv|jkl)+$/.test(compact)) return true;
  return false;
}

export function pruefeEntwurf(text: string): EntwurfPruefung {
  const trimmed = text.trim();
  if (!trimmed) {
    return { ok: false, meldung: MELDUNG_ENTWURF_LEER };
  }
  if (istUnsinn(trimmed)) {
    return { ok: false, meldung: MELDUNG_ENTWURF_UNSINN };
  }
  return { ok: true, text: trimmed };
}
