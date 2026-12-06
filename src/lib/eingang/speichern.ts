import { createClient } from "@supabase/supabase-js";
import pg from "pg";
import type { InquiryCategory, InquiryOrigin, InquiryUrgency } from "@/lib/inbox/modell";
import { istPlatzhalter } from "./geheimnis";
import { istProgrammfehler, loggeEingang, sichererFehlercode } from "./protokoll";

export class SpeicherFehler extends Error {
  readonly anfrageId: string;
  readonly firmaId: string;
  readonly fehlercode: string;

  constructor(anfrageId: string, firmaId: string, fehlercode: string) {
    super("Speichern ist fehlgeschlagen.");
    this.name = "SpeicherFehler";
    this.anfrageId = anfrageId;
    this.firmaId = firmaId;
    this.fehlercode = fehlercode;
  }
}

export type NeueAnfrage = {
  id: string;
  eventId: string;
  companyId: string;
  origin: InquiryOrigin;
  category: InquiryCategory;
  urgency: InquiryUrgency;
  customerName: string;
  customerEmail: string;
  customerPhone: string;
  subject: string;
  rawText: string;
  summary: string;
  replyDraft: string;
};

const EINFUEGEN = `
  SELECT public.lege_anfrage_an(
    $1::uuid,
    $2::uuid,
    $3::text,
    $4::text,
    $5::text,
    $6::text,
    $7::text,
    $8::text,
    $9::text,
    $10::text,
    $11::text,
    $12::text,
    $13::uuid
  )
`;

function werte(anfrage: NeueAnfrage): unknown[] {
  return [
    anfrage.id,
    anfrage.companyId,
    anfrage.origin,
    anfrage.category,
    anfrage.urgency,
    anfrage.customerName,
    anfrage.customerEmail,
    anfrage.customerPhone,
    anfrage.subject,
    anfrage.rawText,
    anfrage.summary,
    anfrage.replyDraft,
    anfrage.eventId,
  ];
}

function istLokaleDatenbank(url: string): boolean {
  if (/^postgres(?:ql)?:\/\/\/[A-Za-z_][A-Za-z0-9_]*$/i.test(url)) return true;
  try {
    const host = new URL(url).hostname;
    return host === "localhost" || host === "127.0.0.1" || host === "::1";
  } catch {
    return false;
  }
}

function pgConfig(connectionString: string): pg.ClientConfig {
  const socket = connectionString.match(
    /^postgres(?:ql)?:\/\/\/([^/?]+)(?:\?.*)?$/i,
  );
  if (!socket) return { connectionString };
  const database = decodeURIComponent(socket[1] ?? "");
  if (!/^[A-Za-z_][A-Za-z0-9_]*$/.test(database)) {
    throw Object.assign(new Error("Der Datenbankname ist ungültig."), { code: "datenbankname" });
  }
  return {
    host: process.env.PGHOST || "/var/run/postgresql",
    database,
    user: process.env.PGUSER || process.env.USER,
  };
}

function datenbankUrl(): string | null {
  const configured = process.env.DATABASE_URL?.trim() ?? "";
  if (process.env.VITEST === "true") {
    return configured || "postgresql:///bachtal_test";
  }
  if (configured && istLokaleDatenbank(configured)) return configured;
  return null;
}

function dienstKonfiguration(): { url: string; key: string } | null {
  if (process.env.VITEST === "true") return null;
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim() ?? "";
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim() ?? "";
  if (!url.startsWith("https://") || !key) return null;
  if (istPlatzhalter(url) || istPlatzhalter(key)) return null;
  return { url, key };
}

async function speichereUeberPg(url: string, anfrage: NeueAnfrage): Promise<void> {
  const client = new pg.Client(pgConfig(url));
  try {
    await client.connect();
    await client.query(EINFUEGEN, werte(anfrage));
  } finally {
    try {
      await client.end();
    } catch (endError) {
      loggeEingang({
        operation: "verbindung_schliessen",
        anfrageId: anfrage.id,
        firmaId: anfrage.companyId,
        fehlercode: sichererFehlercode(endError, "verbindung"),
      });
    }
  }
}

async function speichereUeberDienst(
  dienst: { url: string; key: string },
  anfrage: NeueAnfrage,
): Promise<void> {
  const supabase = createClient(dienst.url, dienst.key, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const { error } = await supabase.rpc("lege_anfrage_an", {
    p_inquiry_id: anfrage.id,
    p_company_id: anfrage.companyId,
    p_origin: anfrage.origin,
    p_category: anfrage.category,
    p_urgency: anfrage.urgency,
    p_customer_name: anfrage.customerName,
    p_customer_email: anfrage.customerEmail,
    p_customer_phone: anfrage.customerPhone,
    p_subject: anfrage.subject,
    p_raw_text: anfrage.rawText,
    p_summary: anfrage.summary,
    p_reply_draft: anfrage.replyDraft,
    p_event_id: anfrage.eventId,
  });
  if (error) {
    throw Object.assign(new Error("Speichern ist fehlgeschlagen."), {
      code: sichererFehlercode(error, "speichern"),
    });
  }
}

export async function speichereAnfrage(anfrage: NeueAnfrage): Promise<void> {
  try {
    const dienst = dienstKonfiguration();
    if (dienst) {
      await speichereUeberDienst(dienst, anfrage);
      return;
    }
    const url = datenbankUrl();
    if (!url) {
      throw new SpeicherFehler(anfrage.id, anfrage.companyId, "nicht_konfiguriert");
    }
    await speichereUeberPg(url, anfrage);
  } catch (error) {
    if (error instanceof SpeicherFehler || istProgrammfehler(error)) throw error;
    throw new SpeicherFehler(
      anfrage.id,
      anfrage.companyId,
      sichererFehlercode(error, "speichern"),
    );
  }
}
