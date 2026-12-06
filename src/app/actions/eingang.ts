"use server";

import type { InquiryCategory, InquiryUrgency } from "@/lib/inbox/modell";
import { clientIpAusHeadern } from "@/lib/eingang/kontingent";
import { MELDUNG_UNERWARTET } from "@/lib/eingang/meldungen";
import { loggeEingang, sichererFehlercode } from "@/lib/eingang/protokoll";
import { verarbeiteEingang } from "@/lib/eingang/verarbeiten";

export type EingangAktionErgebnis =
  | {
      ok: true;
      id: string;
      status: "neu";
      companyId: string;
      category: InquiryCategory;
      urgency: InquiryUrgency;
      summary: string;
      quelle: "attrappe" | "grok";
      modell?: string;
      hinweis: string;
    }
  | { ok: false; meldung: string };

function formularText(formData: FormData, name: string): string {
  const wert = formData.get(name);
  return typeof wert === "string" ? wert : "";
}

async function clientIpDerAnfrage(): Promise<string | null> {
  try {
    const { headers } = await import("next/headers");
    const kopf = await headers();
    return clientIpAusHeadern(kopf);
  } catch {
    return null;
  }
}

export async function reicheAnfrageEin(
  _vorher: EingangAktionErgebnis | null,
  formData: FormData,
): Promise<EingangAktionErgebnis> {
  try {
    const clientIp = await clientIpDerAnfrage();
    const ergebnis = await verarbeiteEingang(
      {
        origin: formularText(formData, "kanal"),
        customer_name: formularText(formData, "name"),
        customer_email: formularText(formData, "email"),
        customer_phone: formularText(formData, "telefon"),
        subject: formularText(formData, "betreff"),
        raw_text: formularText(formData, "nachricht"),
      },
      { clientIp },
    );
    if (!ergebnis.ok) return { ok: false, meldung: ergebnis.meldung };
    return {
      ok: true,
      id: ergebnis.id,
      status: "neu",
      companyId: ergebnis.companyId,
      category: ergebnis.category,
      urgency: ergebnis.urgency,
      summary: ergebnis.summary,
      quelle: ergebnis.quelle,
      modell: ergebnis.modell,
      hinweis: ergebnis.hinweis,
    };
  } catch (error) {
    loggeEingang({
      operation: "formular",
      anfrageId: "",
      firmaId: "",
      fehlercode: sichererFehlercode(error, "formular"),
    });
    return { ok: false, meldung: MELDUNG_UNERWARTET };
  }
}
