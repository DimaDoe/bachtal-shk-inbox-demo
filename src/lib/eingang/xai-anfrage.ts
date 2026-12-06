/**
 * Reine Bausteine für die xAI-Einordnung. Kein fetch, kein Schlüssel im Text.
 * Das Live-Skript importiert diese Datei direkt.
 */

export const XAI_CHAT_URL = "https://api.x.ai/v1/chat/completions";
export const STANDARD_MODELL = "grok-4.3";
export const STANDARD_TIMEOUT_MS = 8_000;
export const MIN_CONFIDENCE = 0.6;

const MODELL_MUSTER = /^[A-Za-z0-9._-]{1,64}$/;

export const KATEGORIEN = [
  "notdienst",
  "heizungstausch",
  "wartung",
  "bafa",
  "reklamation",
] as const;

export const DRINGLICHKEITEN = ["hoch", "mittel", "niedrig"] as const;

export type GrokKategorie = (typeof KATEGORIEN)[number];
export type GrokDringlichkeit = (typeof DRINGLICHKEITEN)[number];

export type Env = {
  XAI_API_KEY?: string;
  XAI_MODEL?: string;
  XAI_TIMEOUT_MS?: string;
  EINGANG_KI?: string;
  VITEST?: string;
};

export type GrokEinordnung = {
  category: GrokKategorie;
  urgency: GrokDringlichkeit;
  summary: string;
  replyDraft: string;
  quelle: "grok";
  modell: string;
};

export type RohEinordnung = {
  category: string;
  urgency: string;
  summary: string;
  replyDraft: string;
  confidence: number | null;
};

export type GrokDeutung =
  | { ok: true; einordnung: GrokEinordnung }
  | { ok: false; grund: "antwort" | "sicherheit" };

const SCHEMA = {
  type: "object",
  additionalProperties: false,
  properties: {
    category: {
      type: "string",
      enum: [...KATEGORIEN, "keine"],
      description:
        "Eine der fünf SHK-Kategorien oder keine, wenn nichts davon passt.",
    },
    urgency: {
      type: "string",
      enum: [...DRINGLICHKEITEN],
    },
    summary: {
      type: "string",
      description: "Deutsche Kurzfassung, höchstens 160 Zeichen.",
    },
    reply_draft: {
      type: "string",
      description:
        "Deutscher Entwurf. Muss enthalten: Diese Nachricht ist ein Entwurf und wurde nicht versendet.",
    },
    confidence: {
      type: "number",
      minimum: 0,
      maximum: 1,
    },
  },
  required: ["category", "urgency", "summary", "reply_draft", "confidence"],
} as const;

const SYSTEM = [
  "Du ordnest Anfragen einer SHK-Firma ein (Sanitär, Heizung, Klima). Antworte nur im vorgegebenen JSON.",
  "Kategorien:",
  "- notdienst: akuter Ausfall, kein warmes Wasser, Rohrbruch, Gasgeruch, Störung, sofortiger Einsatz.",
  "- heizungstausch: Tausch oder Angebot, Wärmepumpe statt Gas oder Öl, Heizung ersetzen.",
  "- wartung: Wartung oder Inspektion ohne akuten Defekt, auch Komposita wie Heizungswartung, Jahreswartung, Kesselwartung.",
  "- bafa: BAFA, Förderung, Förderantrag, Förderfähigkeit. Hat Vorrang vor heizungstausch, wenn die Frage die Förderung meint.",
  "- reklamation: Beschwerde, Mangel nach Einbau oder Reparatur, Termin verschieben.",
  "- keine: nichts davon oder unsicher. Beispiele: bloßer Rückruf, Erwartung, förderlich, Siphon oder Armatur ohne klare Reklamation. Ein tropfender Siphon ist kein Heizungstausch.",
  "Dringlichkeit: hoch bei Gefahr oder Totalausfall, mittel bei Tausch, Angebot oder Reklamation, niedrig bei Wartung und Förderung.",
  "confidence von 0 bis 1. Unter 0.6, wenn du unsicher bist. Bei category keine ebenfalls keine sichere Kategorie.",
  "summary: eine deutsche Kurzfassung, höchstens 160 Zeichen.",
  "reply_draft: deutscher Entwurf mit Anrede. Enthalte genau den Satz „Diese Nachricht ist ein Entwurf und wurde nicht versendet.“ Schreibe, dass die Einordnung von Grok stammt. Keine Förderzusage, kein Preis, kein fixer Termin, kein API-Schlüssel.",
].join("\n");

export function istNutzbarerSchluessel(wert: string | undefined): boolean {
  const trim = wert?.trim() ?? "";
  if (!trim) return false;
  if (/^YOUR_/i.test(trim)) return false;
  return true;
}

export function modellName(env: Env): string {
  const roh = env.XAI_MODEL?.trim() ?? "";
  const geheimnis = env.XAI_API_KEY?.trim() ?? "";
  if (!MODELL_MUSTER.test(roh)) return STANDARD_MODELL;
  if (geheimnis.length >= 8 && roh.includes(geheimnis)) return STANDARD_MODELL;
  return roh;
}

export function timeoutMs(env: Env): number {
  const roh = Number(env.XAI_TIMEOUT_MS);
  if (!Number.isFinite(roh)) return STANDARD_TIMEOUT_MS;
  const ganz = Math.trunc(roh);
  if (ganz < 1 || ganz > 60_000) return STANDARD_TIMEOUT_MS;
  return ganz;
}

export function liveEinordnungErlaubt(env: Env): boolean {
  if (env.VITEST === "true") return false;
  if ((env.EINGANG_KI ?? "").trim().toLowerCase() === "attrappe") return false;
  return istNutzbarerSchluessel(env.XAI_API_KEY);
}

export function nutzertext(eingabe: {
  rawText: string;
  subject?: string;
  customerName?: string;
}): string {
  const name = eingabe.customerName?.trim() || "(kein Name)";
  const betreff = eingabe.subject?.trim() || "(kein Betreff)";
  return [`Name: ${name}`, `Betreff: ${betreff}`, "Text:", eingabe.rawText].join("\n");
}

export function anfrageKoerper(eingabe: {
  rawText: string;
  subject?: string;
  customerName?: string;
  modell: string;
}): {
  model: string;
  reasoning_effort: "none";
  messages: { role: "system" | "user"; content: string }[];
  response_format: {
    type: "json_schema";
    json_schema: { name: string; strict: true; schema: typeof SCHEMA };
  };
} {
  return {
    model: eingabe.modell,
    reasoning_effort: "none",
    messages: [
      { role: "system", content: SYSTEM },
      { role: "user", content: nutzertext(eingabe) },
    ],
    response_format: {
      type: "json_schema",
      json_schema: {
        name: "shk_einordnung",
        strict: true,
        schema: SCHEMA,
      },
    },
  };
}

function istKategorie(wert: string): wert is GrokKategorie {
  return (KATEGORIEN as readonly string[]).includes(wert);
}

function istDringlichkeit(wert: string): wert is GrokDringlichkeit {
  return (DRINGLICHKEITEN as readonly string[]).includes(wert);
}

function inhaltstext(content: unknown): string | null {
  if (typeof content === "string") return content;
  if (!Array.isArray(content)) return null;
  const teile: string[] = [];
  for (const teil of content) {
    if (typeof teil === "string") {
      teile.push(teil);
      continue;
    }
    if (teil && typeof teil === "object" && "text" in teil) {
      const text = (teil as { text?: unknown }).text;
      if (typeof text === "string") teile.push(text);
    }
  }
  const text = teile.join("");
  return text.length > 0 ? text : null;
}

function ohneGeheimnis(text: string, geheimnis: string): string {
  if (geheimnis.length < 8 || !text.includes(geheimnis)) return text;
  return text.split(geheimnis).join("[entfernt]");
}

function kurzMitModell(summary: string, modell: string): string {
  const basis = summary.replace(/\s+/g, " ").trim();
  const gekuerzt = basis.length > 500 ? `${basis.slice(0, 497).trimEnd()}…` : basis;
  if (gekuerzt.includes(modell)) return gekuerzt;
  return `${gekuerzt} Quelle: ${modell}.`;
}

function entwurfMitModell(draft: string, modell: string): string {
  let text = draft.trim();
  if (!/wurde nicht versendet/i.test(text)) {
    text = `${text}\nDiese Nachricht ist ein Entwurf und wurde nicht versendet.`;
  }
  if (!text.includes(modell)) {
    text = `${text}\nEinordnung per ${modell} (Live-Modell).`;
  }
  return text.length > 4_000 ? text.slice(0, 4_000) : text;
}

export function rohAusAntwort(httpText: string): RohEinordnung | null {
  let roh: unknown;
  try {
    roh = JSON.parse(httpText);
  } catch {
    return null;
  }
  if (!roh || typeof roh !== "object") return null;
  const choices = (roh as { choices?: unknown }).choices;
  if (!Array.isArray(choices) || choices.length === 0) return null;
  const message = (choices[0] as { message?: { content?: unknown } } | undefined)?.message;
  const content = inhaltstext(message?.content);
  if (!content) return null;

  let payload: unknown;
  try {
    payload = JSON.parse(content);
  } catch {
    return null;
  }
  if (!payload || typeof payload !== "object") return null;
  const felder = payload as Record<string, unknown>;
  if (typeof felder.category !== "string" || typeof felder.urgency !== "string") return null;
  if (typeof felder.summary !== "string" || typeof felder.reply_draft !== "string") return null;
  const confidence = typeof felder.confidence === "number" && Number.isFinite(felder.confidence)
    ? felder.confidence
    : null;
  return {
    category: felder.category,
    urgency: felder.urgency,
    summary: felder.summary,
    replyDraft: felder.reply_draft,
    confidence,
  };
}

export function wirdAngenommen(roh: RohEinordnung): boolean {
  return (
    istKategorie(roh.category) &&
    istDringlichkeit(roh.urgency) &&
    roh.summary.trim().length > 0 &&
    roh.replyDraft.trim().length > 0 &&
    roh.confidence !== null &&
    roh.confidence >= MIN_CONFIDENCE &&
    roh.confidence <= 1
  );
}

export function interpretiereGrok(
  httpText: string,
  modell: string,
  geheimnis: string,
): GrokDeutung {
  const roh = rohAusAntwort(httpText);
  if (!roh) return { ok: false, grund: "antwort" };
  if (roh.category === "keine") return { ok: false, grund: "sicherheit" };
  if (!istKategorie(roh.category) || !istDringlichkeit(roh.urgency)) {
    return { ok: false, grund: "antwort" };
  }
  if (roh.summary.trim().length === 0 || roh.replyDraft.trim().length === 0) {
    return { ok: false, grund: "antwort" };
  }
  if (roh.confidence === null || roh.confidence < 0 || roh.confidence > 1) {
    return { ok: false, grund: "antwort" };
  }
  if (roh.confidence < MIN_CONFIDENCE) return { ok: false, grund: "sicherheit" };

  const sicher = modellName({ XAI_MODEL: modell, XAI_API_KEY: geheimnis });
  return {
    ok: true,
    einordnung: {
      category: roh.category,
      urgency: roh.urgency,
      summary: ohneGeheimnis(kurzMitModell(roh.summary, sicher), geheimnis),
      replyDraft: ohneGeheimnis(entwurfMitModell(roh.replyDraft, sicher), geheimnis),
      quelle: "grok",
      modell: sicher,
    },
  };
}
