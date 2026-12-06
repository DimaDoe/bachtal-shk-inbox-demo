import { randomUUID } from "node:crypto";
import type { InquiryCategory, InquiryOrigin, InquiryUrgency } from "@/lib/inbox/modell";
import { ordneAnfrageEin } from "./einordnung";
import { FirmaUngueltig, konfigurierteFirmaId } from "./firma";
import { hinweisAufgenommen, MELDUNG_SPEICHERN } from "./meldungen";
import { istProgrammfehler, loggeEingang, sichererFehlercode } from "./protokoll";
import { pruefeEingang } from "./pruefen";
import { SpeicherFehler, speichereAnfrage } from "./speichern";

export type Verarbeitet =
  | {
      ok: true;
      id: string;
      companyId: string;
      origin: InquiryOrigin;
      category: InquiryCategory;
      urgency: InquiryUrgency;
      summary: string;
      replyDraft: string;
      quelle: "attrappe" | "grok";
      modell?: string;
      hinweis: string;
    }
  | { ok: false; status: 400 | 503; meldung: string };

export async function verarbeiteEingang(
  body: unknown,
  kontext: { clientIp?: string | null } = {},
): Promise<Verarbeitet> {
  const geprueft = pruefeEingang(body);
  if (!geprueft.ok) return { ok: false, status: 400, meldung: geprueft.meldung };

  const einordnung = await ordneAnfrageEin({
    rawText: geprueft.eingang.rawText,
    subject: geprueft.eingang.subject,
    customerName: geprueft.eingang.customerName,
    clientIp: kontext.clientIp,
  });
  if (!einordnung.ok) return { ok: false, status: 400, meldung: einordnung.meldung };

  const id = randomUUID();
  let companyId: string;
  try {
    companyId = konfigurierteFirmaId();
  } catch (error) {
    if (!(error instanceof FirmaUngueltig)) throw error;
    loggeEingang({
      operation: "firma",
      anfrageId: id,
      firmaId: "",
      fehlercode: error.fehlercode,
    });
    return { ok: false, status: 503, meldung: MELDUNG_SPEICHERN };
  }

  const eventId = randomUUID();
  try {
    await speichereAnfrage({
      id,
      eventId,
      companyId,
      origin: geprueft.eingang.origin,
      category: einordnung.einordnung.category,
      urgency: einordnung.einordnung.urgency,
      customerName: geprueft.eingang.customerName,
      customerEmail: geprueft.eingang.customerEmail,
      customerPhone: geprueft.eingang.customerPhone,
      subject: geprueft.eingang.subject,
      rawText: geprueft.eingang.rawText,
      summary: einordnung.einordnung.summary,
      replyDraft: einordnung.einordnung.replyDraft,
    });
  } catch (error) {
    if (istProgrammfehler(error)) throw error;
    loggeEingang({
      operation: "speichern",
      anfrageId: error instanceof SpeicherFehler ? error.anfrageId : id,
      firmaId: error instanceof SpeicherFehler ? error.firmaId : companyId,
      fehlercode:
        error instanceof SpeicherFehler
          ? error.fehlercode
          : sichererFehlercode(error, "speichern"),
    });
    return { ok: false, status: 503, meldung: MELDUNG_SPEICHERN };
  }

  return {
    ok: true,
    id,
    companyId,
    origin: geprueft.eingang.origin,
    category: einordnung.einordnung.category,
    urgency: einordnung.einordnung.urgency,
    summary: einordnung.einordnung.summary,
    replyDraft: einordnung.einordnung.replyDraft,
    quelle: einordnung.einordnung.quelle,
    modell: einordnung.einordnung.modell,
    hinweis: hinweisAufgenommen(
      einordnung.einordnung.quelle,
      einordnung.einordnung.modell,
    ),
  };
}
