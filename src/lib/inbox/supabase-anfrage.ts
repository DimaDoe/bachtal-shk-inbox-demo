import type { SupabaseClient } from "@supabase/supabase-js";
import { AktionFehler, type AnfrageAenderung, type AnfrageSpeicher } from "./aktionen";
import type { AnfrageZustand, ProtokollAktion, ProtokollEintrag } from "./freigabe";
import {
  inquiryCategories,
  inquiryOrigins,
  inquiryStatuses,
  inquiryUrgencies,
  istEinerVon,
  type InquiryCategory,
  type InquiryOrigin,
  type InquiryStatus,
  type InquiryUrgency,
} from "./modell";

const protokollAktionen = [
  "angelegt",
  "entwurf_geaendert",
  "freigegeben",
  "status_geaendert",
  "sendung_simuliert",
] as const satisfies readonly ProtokollAktion[];

export type GeladenesEreignis = ProtokollEintrag & { createdAt: string };

export type GeladeneAnfrage = {
  zustand: AnfrageZustand;
  subject: string;
  rawText: string;
  summary: string;
  category: InquiryCategory;
  urgency: InquiryUrgency;
  origin: InquiryOrigin;
  customerName: string;
  ereignisse: GeladenesEreignis[];
};

export type LadeErgebnis =
  | { ok: true; anfrage: GeladeneAnfrage }
  | { ok: false; grund: "nicht_gefunden" }
  | { ok: false; grund: "fehler"; errorCode: string };

function nurFehlercode(code: unknown): string {
  if (typeof code !== "string") return "unbekannt";
  if (!/^[A-Za-z0-9_]{1,32}$/.test(code)) return "unbekannt";
  return code;
}

export function aktionFehlerAusDatenbank(
  error: { code?: string | null; message?: string | null },
  operation: string,
  inquiryId: string,
): AktionFehler {
  const errorCode = nurFehlercode(error.code);
  const message = typeof error.message === "string" ? error.message : "";
  const keineFreigabe =
    /nur nach Freigabe/i.test(message) ||
    ((errorCode === "23514" || errorCode === "check_violation") && /freigabe/i.test(message));
  return new AktionFehler({
    code: keineFreigabe ? "keine_freigabe" : "speichern",
    operation,
    inquiryId,
    errorCode,
  });
}

function datensatz(value: unknown): Record<string, unknown> | null {
  if (!value || typeof value !== "object") return null;
  return value as Record<string, unknown>;
}

function parseEreignis(value: unknown): GeladenesEreignis | null {
  const row = datensatz(value);
  if (!row || typeof row.action !== "string") return null;
  if (!istEinerVon(protokollAktionen, row.action)) return null;
  const actorUserId = typeof row.actor_user_id === "string" ? row.actor_user_id : "";
  const detail = typeof row.detail === "string" ? row.detail : "";
  const createdAt = typeof row.created_at === "string" ? row.created_at : "";
  return { action: row.action, actorUserId, detail, createdAt };
}

function parseAnfrage(zeile: unknown, ereignisse: unknown): GeladeneAnfrage | null {
  const row = datensatz(zeile);
  if (!row) return null;
  if (
    typeof row.id !== "string" ||
    typeof row.company_id !== "string" ||
    typeof row.category !== "string" ||
    typeof row.urgency !== "string" ||
    typeof row.status !== "string" ||
    typeof row.origin !== "string" ||
    typeof row.customer_name !== "string" ||
    typeof row.subject !== "string" ||
    typeof row.raw_text !== "string" ||
    typeof row.summary !== "string" ||
    typeof row.reply_draft !== "string" ||
    !istEinerVon(inquiryCategories, row.category) ||
    !istEinerVon(inquiryUrgencies, row.urgency) ||
    !istEinerVon(inquiryStatuses, row.status) ||
    !istEinerVon(inquiryOrigins, row.origin) ||
    !Array.isArray(ereignisse)
  ) {
    return null;
  }

  const geladen = ereignisse.flatMap((eintrag) => {
    const event = parseEreignis(eintrag);
    return event ? [event] : [];
  });

  const status: InquiryStatus = row.status;
  return {
    subject: row.subject,
    rawText: row.raw_text,
    summary: row.summary,
    category: row.category,
    urgency: row.urgency,
    origin: row.origin,
    customerName: row.customer_name,
    ereignisse: geladen,
    zustand: {
      id: row.id,
      companyId: row.company_id,
      status,
      replyDraft: row.reply_draft,
      events: geladen.map(({ action, actorUserId, detail }) => ({
        action,
        actorUserId,
        detail,
      })),
    },
  };
}

export async function ladeAnfrage(
  supabase: SupabaseClient,
  id: string,
): Promise<LadeErgebnis> {
  const anfrage = await supabase
    .from("inquiries")
    .select(
      "id, company_id, origin, category, urgency, status, customer_name, subject, raw_text, summary, reply_draft",
    )
    .eq("id", id)
    .maybeSingle();

  if (anfrage.error) {
    return { ok: false, grund: "fehler", errorCode: nurFehlercode(anfrage.error.code) };
  }
  if (!anfrage.data) return { ok: false, grund: "nicht_gefunden" };

  const ereignisse = await supabase
    .from("inquiry_events")
    .select("action, actor_user_id, detail, created_at")
    .eq("inquiry_id", id)
    .order("created_at", { ascending: true });

  if (ereignisse.error) {
    return { ok: false, grund: "fehler", errorCode: nurFehlercode(ereignisse.error.code) };
  }

  const geparst = parseAnfrage(anfrage.data, ereignisse.data);
  if (!geparst) return { ok: false, grund: "fehler", errorCode: "parse" };
  return { ok: true, anfrage: geparst };
}

export function supabaseAnfrageSpeicher(supabase: SupabaseClient): AnfrageSpeicher {
  return {
    async lesen(id) {
      const geladen = await ladeAnfrage(supabase, id);
      if (!geladen.ok) {
        if (geladen.grund === "fehler") {
          throw new AktionFehler({
            code: "speichern",
            operation: "lesen",
            inquiryId: id,
            errorCode: geladen.errorCode,
          });
        }
        return null;
      }
      return geladen.anfrage.zustand;
    },
    async aenderungSchreiben(id, companyId, aenderung: AnfrageAenderung) {
      const antwort = await supabase.rpc("schreibe_anfrage_aenderung", {
        p_inquiry_id: id,
        p_company_id: companyId,
        p_reply_draft: aenderung.replyDraft,
        p_status: aenderung.status,
        p_action: aenderung.eintrag?.action ?? null,
        p_detail: aenderung.eintrag?.detail ?? null,
        p_event_id: aenderung.eintrag ? crypto.randomUUID() : null,
      });
      if (antwort.error) {
        throw aktionFehlerAusDatenbank(antwort.error, aenderung.operation, id);
      }
    },
  };
}
