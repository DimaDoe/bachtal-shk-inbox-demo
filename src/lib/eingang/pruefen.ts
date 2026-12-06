import {
  inquiryOrigins,
  istEinerVon,
  type InquiryOrigin,
} from "@/lib/inbox/modell";
import {
  MELDUNG_BETREFF,
  MELDUNG_EMAIL,
  MELDUNG_KANAL,
  MELDUNG_KONTAKT,
  MELDUNG_LEER,
  MELDUNG_NAME,
  MELDUNG_NAME_UNSINN,
  MELDUNG_TELEFON,
  MELDUNG_UNGUELTIG,
  MELDUNG_UNSINN,
  MELDUNG_ZU_LANG,
} from "./meldungen";

const MAX_TEXT = 8000;

export type GepruefterEingang = {
  origin: InquiryOrigin;
  customerName: string;
  customerEmail: string;
  customerPhone: string;
  subject: string;
  rawText: string;
};

export type PruefErgebnis =
  | { ok: true; eingang: GepruefterEingang }
  | { ok: false; meldung: string };

function datensatz(value: unknown): Record<string, unknown> | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  return value as Record<string, unknown>;
}

function lese(body: Record<string, unknown>, keys: readonly string[]): string {
  for (const key of keys) {
    const value = body[key];
    if (typeof value === "string") return value.trim();
  }
  return "";
}

function kompakt(text: string): string {
  return text.toLocaleLowerCase("de").replace(/[^a-zäöüß]/g, "");
}

function istTastatur(text: string): boolean {
  const compact = kompakt(text);
  if (!compact) return true;
  if (/^(.)\1+$/u.test(compact)) return true;
  if (/^(asdf|qwerty|qwert|yxcv|jkl)+$/.test(compact)) return true;
  return false;
}

function istUnbrauchbarerText(text: string): boolean {
  if (text.length < 12) return true;
  if (!/\p{L}/u.test(text)) return true;
  return istTastatur(text);
}

function emailGueltig(email: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
}

function telefonGueltig(telefon: string): boolean {
  return telefon.replace(/\D/g, "").length >= 6;
}

export function pruefeEingang(body: unknown): PruefErgebnis {
  const daten = datensatz(body);
  if (!daten) return { ok: false, meldung: MELDUNG_UNGUELTIG };

  const originRoh = lese(daten, ["origin", "kanal"]).toLocaleLowerCase("de");
  if (!istEinerVon(inquiryOrigins, originRoh)) {
    return { ok: false, meldung: MELDUNG_KANAL };
  }

  const customerName = lese(daten, ["customer_name", "name"]);
  if (!customerName || !/\p{L}/u.test(customerName)) {
    return { ok: false, meldung: MELDUNG_NAME };
  }
  if (istTastatur(customerName)) {
    return { ok: false, meldung: MELDUNG_NAME_UNSINN };
  }

  let rawText = lese(daten, ["raw_text", "nachricht", "text"]);
  if (!rawText && originRoh === "telefon") {
    rawText = lese(daten, ["protokoll"]);
  }
  if (!rawText) return { ok: false, meldung: MELDUNG_LEER };
  if (rawText.length > MAX_TEXT) return { ok: false, meldung: MELDUNG_ZU_LANG };
  if (istUnbrauchbarerText(rawText)) return { ok: false, meldung: MELDUNG_UNSINN };

  const customerEmail = lese(daten, ["customer_email", "email"]);
  const customerPhone = lese(daten, ["customer_phone", "telefon", "phone"]);
  if (customerEmail && !emailGueltig(customerEmail)) {
    return { ok: false, meldung: MELDUNG_EMAIL };
  }
  if (customerPhone && !telefonGueltig(customerPhone)) {
    return { ok: false, meldung: MELDUNG_TELEFON };
  }
  if (!customerEmail && !customerPhone) {
    return { ok: false, meldung: MELDUNG_KONTAKT };
  }

  let subject = lese(daten, ["subject", "betreff"]);
  if (subject && (istTastatur(subject) || !/\p{L}/u.test(subject))) {
    return { ok: false, meldung: MELDUNG_BETREFF };
  }
  if (!subject) {
    subject = rawText.replace(/\s+/g, " ").slice(0, 120).trim();
  }
  if (subject.length > 160) subject = subject.slice(0, 160).trim();

  return {
    ok: true,
    eingang: {
      origin: originRoh,
      customerName,
      customerEmail,
      customerPhone,
      subject,
      rawText,
    },
  };
}
