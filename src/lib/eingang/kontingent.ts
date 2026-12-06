import { createHmac } from "node:crypto";
import { createClient } from "@supabase/supabase-js";
import { istPlatzhalter } from "./geheimnis";
import { loggeEingang, sichererFehlercode } from "./protokoll";

export const STANDARD_TAGESLIMIT = 200;
export const STANDARD_IP_LIMIT = 10;
export const STANDARD_IP_FENSTER_SEKUNDEN = 600;

/** Festes, nicht geheimes Salz nur für den IP-Hash. Niemals der xAI-Schlüssel. */
export const KONTINGENT_PEPPER = "bachtal-shk-ki-kontingent-v1";

const MAX_GRENZE = 2_147_483_647;
const UNBEKANNT = "unbekannt";

export type KontingentEntscheidung = "ok" | "tageslimit" | "ip-limit";

export type KontingentGrenzen = {
  tageslimit: number;
  ipLimit: number;
  ipFensterSekunden: number;
};

export type KontingentAuftrag = {
  ipHash: string;
  jetzt: Date;
  grenzen: KontingentGrenzen;
};

export type KontingentSpeicher = {
  verbrauche(auftrag: KontingentAuftrag): Promise<KontingentEntscheidung>;
};

type GrenzeEnv = {
  XAI_TAGESLIMIT?: string;
  XAI_IP_LIMIT?: string;
  XAI_IP_FENSTER_SEKUNDEN?: string;
};

function positiveGanzzahl(roh: string | undefined, standard: number): number {
  if (roh === undefined) return standard;
  const text = roh.trim();
  if (!/^[1-9]\d*$/.test(text)) return standard;
  const wert = Number(text);
  if (!Number.isSafeInteger(wert) || wert < 1 || wert > MAX_GRENZE) return standard;
  return wert;
}

export function liesKontingentGrenzen(env: GrenzeEnv): KontingentGrenzen {
  return {
    tageslimit: positiveGanzzahl(env.XAI_TAGESLIMIT, STANDARD_TAGESLIMIT),
    ipLimit: positiveGanzzahl(env.XAI_IP_LIMIT, STANDARD_IP_LIMIT),
    ipFensterSekunden: positiveGanzzahl(
      env.XAI_IP_FENSTER_SEKUNDEN,
      STANDARD_IP_FENSTER_SEKUNDEN,
    ),
  };
}

export function salzAusUmgebung(env: {
  INGEST_API_SECRET?: string;
  XAI_API_KEY?: string;
}): string {
  const geheimnis = env.INGEST_API_SECRET?.trim() ?? "";
  if (!geheimnis || istPlatzhalter(geheimnis)) return KONTINGENT_PEPPER;
  return geheimnis;
}

function normalisiereIp(ip: string | null | undefined): string {
  const text = ip?.trim().toLowerCase() ?? "";
  return text.length > 0 ? text : UNBEKANNT;
}

export function ipHash(ip: string | null | undefined, salz: string): string {
  return createHmac("sha256", salz).update(normalisiereIp(ip), "utf8").digest("hex");
}

function erstes(wert: string | null): string {
  return wert?.split(",")[0]?.trim() ?? "";
}

export function clientIpAusHeadern(kopf: { get(name: string): string | null }): string | null {
  const forwarded = erstes(kopf.get("x-forwarded-for"));
  if (forwarded) return forwarded;
  const real = kopf.get("x-real-ip")?.trim() ?? "";
  if (real) return real;
  const vercel = erstes(kopf.get("x-vercel-forwarded-for"));
  if (vercel) return vercel;
  return null;
}

function berlinTag(jetzt: Date): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Europe/Berlin",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(jetzt);
}

type Reservierung = { tag: string; ipHash: string; zeitMs: number };

function entscheide(eintraege: Reservierung[], auftrag: KontingentAuftrag): KontingentEntscheidung {
  const zeitMs = auftrag.jetzt.getTime();
  if (!Number.isFinite(zeitMs)) {
    throw Object.assign(new Error("Zeit ungültig."), { code: "kontingent-zeit" });
  }
  const tag = berlinTag(auftrag.jetzt);
  const tageszahl = eintraege.filter((eintrag) => eintrag.tag === tag).length;
  if (tageszahl >= auftrag.grenzen.tageslimit) return "tageslimit";

  const fensterMs = auftrag.grenzen.ipFensterSekunden * 1000;
  const ipZahl = eintraege.filter(
    (eintrag) =>
      eintrag.ipHash === auftrag.ipHash &&
      zeitMs >= eintrag.zeitMs &&
      zeitMs - eintrag.zeitMs < fensterMs,
  ).length;
  if (ipZahl >= auftrag.grenzen.ipLimit) return "ip-limit";

  eintraege.push({ tag, ipHash: auftrag.ipHash, zeitMs });
  return "ok";
}

function speicherAus(eintraege: Reservierung[]): KontingentSpeicher {
  return {
    verbrauche(auftrag) {
      return Promise.resolve(entscheide(eintraege, auftrag));
    },
  };
}

const gemeinsameEintraege: Reservierung[] = [];
const gemeinsamerSpeicher = speicherAus(gemeinsameEintraege);
let ersatz: KontingentSpeicher | null = null;

export function erzeugeKontingentSpeicher(): KontingentSpeicher {
  return speicherAus([]);
}

export function leereKontingentSpeicher(): void {
  gemeinsameEintraege.length = 0;
}

/** Nur für Tests. `null` stellt die normale Wahl wieder her. */
export function setzeKontingentSpeicher(speicher: KontingentSpeicher | null): void {
  ersatz = speicher;
}

function supabaseDienst(): { url: string; key: string } | null {
  if (process.env.VITEST === "true") return null;
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim() ?? "";
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim() ?? "";
  if (!url.startsWith("https://") || !key) return null;
  if (istPlatzhalter(url) || istPlatzhalter(key)) return null;
  return { url, key };
}

function supabaseSpeicher(dienst: { url: string; key: string }): KontingentSpeicher {
  return {
    async verbrauche(auftrag) {
      const supabase = createClient(dienst.url, dienst.key, {
        auth: { persistSession: false, autoRefreshToken: false },
      });
      const { data, error } = await supabase.rpc("verbrauche_ki_kontingent", {
        p_ip_hash: auftrag.ipHash,
        p_tageslimit: auftrag.grenzen.tageslimit,
        p_ip_limit: auftrag.grenzen.ipLimit,
        p_ip_fenster_sekunden: auftrag.grenzen.ipFensterSekunden,
      });
      if (error) throw error;
      if (data === "ok" || data === "tageslimit" || data === "ip-limit") return data;
      throw Object.assign(new Error("Kontingentantwort ungültig."), {
        code: "kontingent-antwort",
      });
    },
  };
}

function waehleSpeicher(): KontingentSpeicher {
  if (ersatz) return ersatz;
  const dienst = supabaseDienst();
  if (dienst) return supabaseSpeicher(dienst);
  // Ohne Service-Role gibt es keinen gemeinsamen Zähler. Jede Instanz zählt allein.
  return gemeinsamerSpeicher;
}

export async function reserviereLiveVersuch(
  ip: string | null | undefined,
  optionen: {
    speicher: KontingentSpeicher;
    jetzt: Date;
    grenzen: KontingentGrenzen;
    salz: string;
  },
): Promise<KontingentEntscheidung> {
  return optionen.speicher.verbrauche({
    ipHash: ipHash(ip, optionen.salz),
    jetzt: optionen.jetzt,
    grenzen: optionen.grenzen,
  });
}

function protokolliere(fehlercode: string): void {
  loggeEingang({
    operation: "kontingent",
    anfrageId: "",
    firmaId: "",
    fehlercode,
  });
}

export async function liveVersuchErlaubt(clientIp: string | null | undefined): Promise<boolean> {
  try {
    const ergebnis = await reserviereLiveVersuch(clientIp, {
      speicher: waehleSpeicher(),
      jetzt: new Date(),
      grenzen: liesKontingentGrenzen({
        XAI_TAGESLIMIT: process.env.XAI_TAGESLIMIT,
        XAI_IP_LIMIT: process.env.XAI_IP_LIMIT,
        XAI_IP_FENSTER_SEKUNDEN: process.env.XAI_IP_FENSTER_SEKUNDEN,
      }),
      salz: salzAusUmgebung({
        INGEST_API_SECRET: process.env.INGEST_API_SECRET,
        XAI_API_KEY: process.env.XAI_API_KEY,
      }),
    });
    if (ergebnis === "ok") return true;
    protokolliere(ergebnis);
    return false;
  } catch (error) {
    protokolliere(sichererFehlercode(error, "kontingent-fehler"));
    return false;
  }
}
