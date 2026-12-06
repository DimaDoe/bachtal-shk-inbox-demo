// @vitest-environment node
import { afterEach, expect, test, vi } from "vitest";
import { MELDUNG_ZU_LANG } from "./meldungen";
import { pruefeEingang } from "./pruefen";
import {
  KONTINGENT_PEPPER,
  STANDARD_IP_FENSTER_SEKUNDEN,
  STANDARD_IP_LIMIT,
  STANDARD_TAGESLIMIT,
  clientIpAusHeadern,
  erzeugeKontingentSpeicher,
  ipHash,
  leereKontingentSpeicher,
  liesKontingentGrenzen,
  liveVersuchErlaubt,
  reserviereLiveVersuch,
  salzAusUmgebung,
  setzeKontingentSpeicher,
  type KontingentSpeicher,
} from "./kontingent";

const TEST_SCHLUESSEL = "xai-test-kein-echter-schluessel";
const IP = "203.0.113.10";
const ANDERE_IP = "198.51.100.8";
const WARTUNG =
  "Bitte um einen Termin für die jährliche Wartung der bestehenden Gastherme. Es eilt nicht.";
const SALZ = "ingest-test-salz";
const JETZT = new Date("2026-11-27T21:00:00.000Z");

const rpc = vi.hoisted(() => vi.fn());

vi.mock("@supabase/supabase-js", () => ({
  createClient: () => ({ rpc }),
}));

afterEach(() => {
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
  setzeKontingentSpeicher(null);
  leereKontingentSpeicher();
  rpc.mockReset();
});

function grenzen(ueber: Partial<{ tageslimit: number; ipLimit: number; ipFensterSekunden: number }> = {}) {
  return {
    tageslimit: STANDARD_TAGESLIMIT,
    ipLimit: STANDARD_IP_LIMIT,
    ipFensterSekunden: STANDARD_IP_FENSTER_SEKUNDEN,
    ...ueber,
  };
}

function optionen(
  speicher: KontingentSpeicher,
  ueber: Partial<{ tageslimit: number; ipLimit: number; ipFensterSekunden: number }> = {},
  jetzt = JETZT,
) {
  return { speicher, jetzt, grenzen: grenzen(ueber), salz: SALZ };
}

test("unter den Limits darf ein Live-Versuch reserviert werden", async () => {
  const speicher = erzeugeKontingentSpeicher();
  const gesehen: string[] = [];
  const huelle: KontingentSpeicher = {
    async verbrauche(auftrag) {
      gesehen.push(auftrag.ipHash);
      return speicher.verbrauche(auftrag);
    },
  };

  const ergebnis = await reserviereLiveVersuch(IP, optionen(huelle));

  expect(ergebnis).toBe("ok");
  expect(gesehen).toEqual([ipHash(IP, SALZ)]);
  expect(gesehen[0]).not.toContain(IP);
});

test("der 201. Aufruf am selben Berlin-Tag wird abgelehnt und nach dem Tageswechsel wieder erlaubt", async () => {
  const speicher = erzeugeKontingentSpeicher();
  const gleicherTag = new Date("2026-11-27T22:59:00.000Z");
  const naechsterBerlinTag = new Date("2026-11-27T23:00:00.000Z");
  const basis = optionen(speicher, { ipLimit: STANDARD_TAGESLIMIT + 5 });

  for (let index = 0; index < STANDARD_TAGESLIMIT; index += 1) {
    const ergebnis = await reserviereLiveVersuch(`203.0.113.${index % 200}`, {
      ...basis,
      jetzt: index % 2 === 0 ? JETZT : gleicherTag,
    });
    expect(ergebnis).toBe("ok");
  }

  expect(
    await reserviereLiveVersuch("203.0.113.201", { ...basis, jetzt: gleicherTag }),
  ).toBe("tageslimit");
  expect(
    await reserviereLiveVersuch("203.0.113.202", {
      ...basis,
      jetzt: naechsterBerlinTag,
    }),
  ).toBe("ok");
});

test("die 11. Reservierung derselben IP im Fenster wird abgelehnt, eine andere IP und ein neues Fenster bleiben erlaubt", async () => {
  const speicher = erzeugeKontingentSpeicher();
  const basis = optionen(speicher, { tageslimit: STANDARD_IP_LIMIT + 5 });

  for (let index = 0; index < STANDARD_IP_LIMIT; index += 1) {
    expect(await reserviereLiveVersuch(IP, basis)).toBe("ok");
  }

  const kurzDavor = new Date(JETZT.getTime() + (STANDARD_IP_FENSTER_SEKUNDEN - 1) * 1000);
  expect(await reserviereLiveVersuch(IP, { ...basis, jetzt: kurzDavor })).toBe("ip-limit");
  expect(await reserviereLiveVersuch(ANDERE_IP, { ...basis, jetzt: kurzDavor })).toBe("ok");

  const danach = new Date(JETZT.getTime() + STANDARD_IP_FENSTER_SEKUNDEN * 1000);
  expect(await reserviereLiveVersuch(IP, { ...basis, jetzt: danach })).toBe("ok");
});

test("fehlende oder leere IP teilt sich den Eimer unbekannt", async () => {
  const speicher = erzeugeKontingentSpeicher();
  const basis = optionen(speicher, { ipLimit: 2 });

  expect(await reserviereLiveVersuch(null, basis)).toBe("ok");
  expect(await reserviereLiveVersuch("   ", basis)).toBe("ok");
  expect(await reserviereLiveVersuch(undefined, basis)).toBe("ip-limit");
  expect(await reserviereLiveVersuch("", basis)).toBe("ip-limit");
  expect(await reserviereLiveVersuch(IP, basis)).toBe("ok");

  expect(ipHash(null, SALZ)).toBe(ipHash(undefined, SALZ));
  expect(ipHash(null, SALZ)).toBe(ipHash("", SALZ));
  expect(ipHash(null, SALZ)).toBe(ipHash("  ", SALZ));
  expect(ipHash(null, SALZ)).not.toBe(ipHash(IP, SALZ));
});

test("Grenzen kommen aus der Umgebung, ungültige Werte fallen auf die Standards zurück", () => {
  expect(liesKontingentGrenzen({})).toEqual({
    tageslimit: 200,
    ipLimit: 10,
    ipFensterSekunden: 600,
  });
  expect(STANDARD_TAGESLIMIT).toBe(200);
  expect(STANDARD_IP_LIMIT).toBe(10);
  expect(STANDARD_IP_FENSTER_SEKUNDEN).toBe(600);

  expect(
    liesKontingentGrenzen({
      XAI_TAGESLIMIT: "3",
      XAI_IP_LIMIT: "2",
      XAI_IP_FENSTER_SEKUNDEN: "30",
    }),
  ).toEqual({ tageslimit: 3, ipLimit: 2, ipFensterSekunden: 30 });

  for (const wert of ["", "0", "-1", "10.5", "abc", "010", "999999999999"]) {
    expect(liesKontingentGrenzen({ XAI_TAGESLIMIT: wert }).tageslimit).toBe(200);
    expect(liesKontingentGrenzen({ XAI_IP_LIMIT: wert }).ipLimit).toBe(10);
    expect(liesKontingentGrenzen({ XAI_IP_FENSTER_SEKUNDEN: wert }).ipFensterSekunden).toBe(600);
  }
});

test("der Hash ist HMAC-SHA-256 und enthält die Klartext-IP nicht", () => {
  expect(ipHash(IP, SALZ)).toBe(ipHash(IP, SALZ));
  expect(ipHash(IP, SALZ)).not.toBe(ipHash(ANDERE_IP, SALZ));
  expect(ipHash(IP, SALZ)).not.toBe(ipHash(IP, "anderes-salz"));
  expect(ipHash("2001:DB8::1", SALZ)).toBe(ipHash("2001:db8::1", SALZ));
  expect(ipHash(IP, SALZ)).toMatch(/^[0-9a-f]{64}$/);
  expect(ipHash(IP, SALZ)).not.toContain(IP);
  expect(ipHash(null, SALZ)).not.toContain("unbekannt");
});

test("das Salz ist das Ingest-Geheimnis oder der feste Pepper, nie der xAI-Schlüssel", () => {
  expect(salzAusUmgebung({})).toBe(KONTINGENT_PEPPER);
  expect(salzAusUmgebung({ INGEST_API_SECRET: "  " })).toBe(KONTINGENT_PEPPER);
  expect(salzAusUmgebung({ INGEST_API_SECRET: "YOUR_INGEST_API_SECRET" })).toBe(KONTINGENT_PEPPER);
  expect(
    salzAusUmgebung({
      INGEST_API_SECRET: "YOUR_INGEST_API_SECRET",
      XAI_API_KEY: TEST_SCHLUESSEL,
    }),
  ).toBe(KONTINGENT_PEPPER);
  expect(salzAusUmgebung({ XAI_API_KEY: TEST_SCHLUESSEL })).toBe(KONTINGENT_PEPPER);
  expect(salzAusUmgebung({ INGEST_API_SECRET: SALZ, XAI_API_KEY: TEST_SCHLUESSEL })).toBe(SALZ);
  expect(ipHash(IP, salzAusUmgebung({ XAI_API_KEY: TEST_SCHLUESSEL }))).not.toBe(
    ipHash(IP, TEST_SCHLUESSEL),
  );
  expect(KONTINGENT_PEPPER).not.toContain("xai");
});

test("die Client-IP kommt aus den Headern, der erste Forwarded-Wert zählt", () => {
  const weiter = new Headers();
  weiter.set("x-forwarded-for", " 203.0.113.10, 10.0.0.1 ");
  weiter.set("x-real-ip", ANDERE_IP);
  expect(clientIpAusHeadern(weiter)).toBe(IP);

  const real = new Headers();
  real.set("x-forwarded-for", "  , ");
  real.set("x-real-ip", ` ${ANDERE_IP} `);
  expect(clientIpAusHeadern(real)).toBe(ANDERE_IP);

  const vercel = new Headers();
  vercel.set("x-vercel-forwarded-for", "203.0.113.10, 10.1.1.1");
  expect(clientIpAusHeadern(vercel)).toBe(IP);

  expect(clientIpAusHeadern(new Headers())).toBeNull();
});

test("8000 Zeichen bleiben erlaubt, eines mehr wird wie bisher abgelehnt", () => {
  const kern = "Bitte um die jährliche Wartung der Gastherme im März. ";
  const text = (kern + "x".repeat(8000)).slice(0, 8000);
  const basis = {
    origin: "formular",
    customer_name: "Erika Sommer",
    customer_email: "erika.sommer@example.com",
  };

  const erlaubt = pruefeEingang({ ...basis, raw_text: text });
  expect(erlaubt.ok).toBe(true);
  if (!erlaubt.ok) return;
  expect(erlaubt.eingang.rawText).toHaveLength(8000);

  const zuLang = pruefeEingang({ ...basis, raw_text: `${text}y` });
  expect(zuLang.ok).toBe(false);
  if (zuLang.ok) return;
  expect(zuLang.meldung).toBe(MELDUNG_ZU_LANG);
});

function grokAntwort(): Response {
  return new Response(
    JSON.stringify({
      choices: [
        {
          message: {
            content: JSON.stringify({
              category: "wartung",
              urgency: "niedrig",
              summary: "Jährliche Wartung der Gastherme.",
              reply_draft: "Wir schlagen einen Termin vor.",
              confidence: 0.9,
            }),
          },
        },
      ],
    }),
    { status: 200, headers: { "content-type": "application/json" } },
  );
}

function liveUmgebung() {
  vi.stubEnv("VITEST", "false");
  vi.stubEnv("EINGANG_KI", "xai");
  vi.stubEnv("XAI_API_KEY", TEST_SCHLUESSEL);
  vi.stubEnv("XAI_MODEL", "");
  vi.stubEnv("XAI_TIMEOUT_MS", "8000");
  vi.stubEnv("SUPABASE_SERVICE_ROLE_KEY", "");
  vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "");
  vi.stubEnv("INGEST_API_SECRET", SALZ);
  vi.stubEnv("XAI_TAGESLIMIT", "");
  vi.stubEnv("XAI_IP_LIMIT", "1");
  vi.stubEnv("XAI_IP_FENSTER_SEKUNDEN", "");
}

test("lehnt das Kontingent ab, ruft ordneAnfrageEin kein Modell auf und nimmt die Attrappe", async () => {
  liveUmgebung();
  const log = vi.spyOn(console, "error").mockImplementation(() => {});
  const fetchSpy = vi.spyOn(globalThis, "fetch").mockResolvedValue(grokAntwort());
  const { ordneAnfrageEin } = await import("./einordnung");

  const erster = await ordneAnfrageEin({ rawText: WARTUNG, clientIp: IP });
  expect(fetchSpy).toHaveBeenCalledTimes(1);
  const body = String(fetchSpy.mock.calls[0]?.[1]?.body);
  expect(body).not.toContain(IP);
  expect(erster.ok).toBe(true);
  if (!erster.ok) return;
  expect(erster.einordnung.quelle).toBe("grok");

  const zweiter = await ordneAnfrageEin({ rawText: WARTUNG, clientIp: IP });
  expect(fetchSpy).toHaveBeenCalledTimes(1);
  expect(zweiter.ok).toBe(true);
  if (!zweiter.ok) return;
  expect(zweiter.einordnung.quelle).toBe("attrappe");
  expect(zweiter.einordnung.summary).not.toContain(IP);
  expect(zweiter.einordnung.summary).not.toMatch(/tageslimit|ip-limit/);
  expect(zweiter.einordnung.replyDraft).not.toContain(IP);
  const protokoll = JSON.stringify(log.mock.calls);
  expect(protokoll).toContain("kontingent");
  expect(protokoll).toContain("ip-limit");
  expect(protokoll).not.toContain(IP);
  expect(protokoll).not.toContain(TEST_SCHLUESSEL);
  expect(protokoll).not.toContain(SALZ);
});

test("ein fehlgeschlagener Live-Aufruf zählt einmal und der nächste Versuch bleibt unter dem Limit erlaubt", async () => {
  liveUmgebung();
  vi.stubEnv("XAI_IP_LIMIT", "2");
  const fetchSpy = vi.spyOn(globalThis, "fetch");
  fetchSpy.mockResolvedValueOnce(new Response("stoerung", { status: 503 }));
  fetchSpy.mockResolvedValueOnce(grokAntwort());
  const { ordneAnfrageEin } = await import("./einordnung");
  const eingabe = { rawText: WARTUNG, clientIp: "203.0.113.60" };

  const erster = await ordneAnfrageEin(eingabe);
  expect(fetchSpy).toHaveBeenCalledTimes(1);
  expect(erster.ok && erster.einordnung.quelle).toBe("attrappe");

  const zweiter = await ordneAnfrageEin(eingabe);
  expect(fetchSpy).toHaveBeenCalledTimes(2);
  expect(zweiter.ok && zweiter.einordnung.quelle).toBe("grok");

  const dritter = await ordneAnfrageEin(eingabe);
  expect(fetchSpy).toHaveBeenCalledTimes(2);
  expect(dritter.ok && dritter.einordnung.quelle).toBe("attrappe");
});

test("ohne Live-Pfad wird kein Kontingent verbraucht", async () => {
  vi.stubEnv("VITEST", "false");
  vi.stubEnv("EINGANG_KI", "attrappe");
  vi.stubEnv("XAI_API_KEY", TEST_SCHLUESSEL);
  vi.stubEnv("XAI_IP_LIMIT", "1");
  vi.stubEnv("SUPABASE_SERVICE_ROLE_KEY", "");
  vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "");
  const fetchSpy = vi.spyOn(globalThis, "fetch").mockResolvedValue(grokAntwort());
  const { ordneAnfrageEin } = await import("./einordnung");

  await ordneAnfrageEin({ rawText: WARTUNG, clientIp: IP });
  await ordneAnfrageEin({ rawText: WARTUNG, clientIp: IP });
  expect(fetchSpy).not.toHaveBeenCalled();

  vi.stubEnv("EINGANG_KI", "xai");
  const live = await ordneAnfrageEin({ rawText: WARTUNG, clientIp: IP });
  expect(fetchSpy).toHaveBeenCalledTimes(1);
  expect(live.ok && live.einordnung.quelle).toBe("grok");
});

test("ein Speicherfehler lässt keinen Live-Aufruf zu", async () => {
  liveUmgebung();
  const marker = "marker-kontingent-xyz";
  setzeKontingentSpeicher({
    async verbrauche() {
      throw Object.assign(new Error(marker), { code: "08006" });
    },
  });
  const log = vi.spyOn(console, "error").mockImplementation(() => {});
  const fetchSpy = vi.spyOn(globalThis, "fetch").mockResolvedValue(grokAntwort());
  const { ordneAnfrageEin } = await import("./einordnung");

  const ergebnis = await ordneAnfrageEin({ rawText: WARTUNG, clientIp: IP });

  expect(fetchSpy).not.toHaveBeenCalled();
  expect(ergebnis.ok && ergebnis.einordnung.quelle).toBe("attrappe");
  const protokoll = JSON.stringify(log.mock.calls);
  expect(protokoll).toContain("kontingent");
  expect(protokoll).toContain("08006");
  expect(protokoll).not.toContain(marker);
  expect(protokoll).not.toContain(IP);
  expect(protokoll).not.toContain(TEST_SCHLUESSEL);
});

test("unter Vitest und ohne Dienst bleibt der Zähler im Speicher und ruft Supabase nicht", async () => {
  vi.stubEnv("VITEST", "true");
  vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "https://example.test");
  vi.stubEnv("SUPABASE_SERVICE_ROLE_KEY", "service-role-test-kein-echter");
  vi.stubEnv("XAI_IP_LIMIT", "1");

  expect(await liveVersuchErlaubt(IP)).toBe(true);
  expect(await liveVersuchErlaubt(IP)).toBe(false);
  expect(rpc).not.toHaveBeenCalled();
});

test("ein konfigurierter Dienst zählt über die RPC und ein Fehler blockiert den Live-Aufruf", async () => {
  vi.stubEnv("VITEST", "false");
  vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "https://example.test");
  vi.stubEnv("SUPABASE_SERVICE_ROLE_KEY", "service-role-test-kein-echter");
  vi.stubEnv("INGEST_API_SECRET", SALZ);
  rpc.mockResolvedValue({ data: "ok", error: null });

  expect(await liveVersuchErlaubt(IP)).toBe(true);
  expect(rpc).toHaveBeenCalledTimes(1);
  const argumente = rpc.mock.calls[0]?.[1] as { p_ip_hash: string; p_tageslimit: number };
  expect(rpc.mock.calls[0]?.[0]).toBe("verbrauche_ki_kontingent");
  expect(argumente.p_tageslimit).toBe(200);
  expect(argumente.p_ip_hash).toBe(ipHash(IP, SALZ));
  expect(argumente.p_ip_hash).not.toContain(IP);

  rpc.mockResolvedValue({ data: "tageslimit", error: null });
  const log = vi.spyOn(console, "error").mockImplementation(() => {});
  expect(await liveVersuchErlaubt(ANDERE_IP)).toBe(false);
  expect(JSON.stringify(log.mock.calls)).not.toContain(ANDERE_IP);

  rpc.mockResolvedValue({ data: null, error: { message: "marker-db-xyz", code: "57014" } });
  expect(await liveVersuchErlaubt("203.0.113.70")).toBe(false);
  expect(JSON.stringify(log.mock.calls)).not.toContain("marker-db-xyz");
  expect(JSON.stringify(log.mock.calls)).not.toContain("203.0.113.70");
  expect(rpc.mock.calls.length).toBeGreaterThanOrEqual(3);
});

test("Platzhalter für den Dienst fallen auf den Speicher zurück und rufen die RPC nicht", async () => {
  vi.stubEnv("VITEST", "false");
  vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "https://YOUR_PROJECT_REF.supabase.co");
  vi.stubEnv("SUPABASE_SERVICE_ROLE_KEY", "YOUR_SUPABASE_SERVICE_ROLE_KEY");
  vi.stubEnv("XAI_IP_LIMIT", "1");

  expect(await liveVersuchErlaubt(IP)).toBe(true);
  expect(rpc).not.toHaveBeenCalled();
});
