import type { InquiryCategory, InquiryUrgency } from "@/lib/inbox/modell";
import { liveVersuchErlaubt } from "./kontingent";
import { MELDUNG_KEINE_KATEGORIE } from "./meldungen";
import { liveErlaubt, ordneMitGrok } from "./xai";

export type EinordnungQuelle = "attrappe" | "grok";

export type Einordnung = {
  category: InquiryCategory;
  urgency: InquiryUrgency;
  summary: string;
  replyDraft: string;
  quelle: EinordnungQuelle;
  modell?: string;
};

export type EinordnungErgebnis =
  | { ok: true; einordnung: Einordnung }
  | { ok: false; meldung: string };

type Regel = {
  category: InquiryCategory;
  urgency: InquiryUrgency;
  muster: RegExp;
};

// Wortgrenzen, sonst trifft „wartung“ „Erwartung“, „foerder“ „förderlich“
// und bloßes „tauschen“ jeden Tausch.
const regeln: readonly Regel[] = [
  {
    category: "notdienst",
    urgency: "hoch",
    muster:
      /\bnotdienst\b|\bausgefallen\b|\bkein warmes wasser\b|\bkein warmwasser\b|\brohrbruch\b|\bgasgeruch\b|\bstoerung\b/,
  },
  {
    category: "reklamation",
    urgency: "mittel",
    muster: /\breklamation\b|\bbeschwerde\b|\btermin verschieb/,
  },
  {
    category: "bafa",
    urgency: "niedrig",
    muster: /\bbafa\b|\bfoerder(?:ung|antrag|mittel|programm|faehig|geld)\w*/,
  },
  {
    category: "heizungstausch",
    urgency: "mittel",
    muster:
      /\bwaermepumpe\b|\bheizungstausch\b|\b(?:gas)?heizung\w{0,24}\b(?:\s+\S+){0,8}\s+(?:aus|um)?tauschen\b|\b(?:aus|um)?tauschen\b(?:\s+\S+){0,8}\s+(?:gas)?heizung\w{0,24}\b/,
  },
  {
    category: "wartung",
    urgency: "niedrig",
    // Wartung als Wort oder als Kern eines Kompositums. „erwartung“ nicht.
    muster: /\b(?!erwartung\b)[a-z0-9]*wartung\b|\binspektion\b/,
  },
];

const kategorieWort: Record<InquiryCategory, string> = {
  notdienst: "Notdienst",
  heizungstausch: "Heizungstausch",
  wartung: "Wartung",
  bafa: "BAFA-Förderfrage",
  reklamation: "Reklamation",
};

const entwurfKern: Record<InquiryCategory, string> = {
  notdienst:
    "wir haben Ihre Störung aufgenommen und melden uns aus dem Notdienst mit einem Terminvorschlag.",
  heizungstausch:
    "vielen Dank für Ihre Anfrage zum Heizungstausch. Wir melden uns mit einem Terminvorschlag zur Besichtigung.",
  wartung:
    "vielen Dank für Ihre Wartungsanfrage. Wir schlagen Ihnen einen Termin vor.",
  bafa:
    "vielen Dank für Ihre Frage zur Förderung. Wir sehen uns die Angaben an und melden uns. Eine Zusage zur Förderhöhe ist das nicht.",
  reklamation:
    "wir haben Ihre Reklamation aufgenommen und sehen uns den Vorgang an.",
};

function norm(text: string): string {
  return text
    .toLocaleLowerCase("de")
    .replace(/ä/g, "ae")
    .replace(/ö/g, "oe")
    .replace(/ü/g, "ue")
    .replace(/ß/g, "ss");
}

function ordneMitAttrappe(eingabe: {
  rawText: string;
  subject?: string;
  customerName?: string;
}): EinordnungErgebnis {
  const text = norm(`${eingabe.subject ?? ""}\n${eingabe.rawText}`);
  const treffer = regeln.find((regel) => regel.muster.test(text));
  if (!treffer) {
    return { ok: false, meldung: MELDUNG_KEINE_KATEGORIE };
  }

  const kurz = eingabe.rawText.replace(/\s+/g, " ").trim();
  const gekuerzt = kurz.length > 160 ? `${kurz.slice(0, 157).trimEnd()}…` : kurz;
  const name = eingabe.customerName?.trim() ?? "";
  const anrede = name ? `Guten Tag ${name},` : "Guten Tag,";
  const replyDraft = [
    anrede,
    "",
    entwurfKern[treffer.category],
    "Diese Nachricht ist ein Entwurf und wurde nicht versendet.",
    "Einordnung per Attrappe, kein Live-Modell.",
  ].join("\n");

  return {
    ok: true,
    einordnung: {
      category: treffer.category,
      urgency: treffer.urgency,
      summary: `${kategorieWort[treffer.category]}: ${gekuerzt} Quelle: Attrappe.`,
      replyDraft,
      quelle: "attrappe",
    },
  };
}

export async function ordneAnfrageEin(eingabe: {
  rawText: string;
  subject?: string;
  customerName?: string;
  clientIp?: string | null;
}): Promise<EinordnungErgebnis> {
  if (liveErlaubt()) {
    const erlaubt = await liveVersuchErlaubt(eingabe.clientIp);
    if (erlaubt) {
      const live = await ordneMitGrok({
        rawText: eingabe.rawText,
        subject: eingabe.subject,
        customerName: eingabe.customerName,
      });
      if (live) return { ok: true, einordnung: live };
    }
  }
  return ordneMitAttrappe(eingabe);
}
