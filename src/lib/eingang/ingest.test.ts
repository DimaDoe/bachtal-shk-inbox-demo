// @vitest-environment node
/**
 * Ingest gegen die lokale Testdatenbank. Das Geheimnis steht nur hier,
 * nicht in .env.local und nicht im Beispiel.
 */
import { execFileSync } from "node:child_process";
import { afterEach, beforeAll, expect, test, vi } from "vitest";
import pg from "pg";

const TEST_GEHEIMNIS = "test-only-ingest-secret";
const BACHTAL_COMPANY_ID = "10000000-0000-4000-8000-000000000001";
const LINDENHOF_COMPANY_ID = "10000000-0000-4000-8000-000000000002";
const NOTDIENST =
  "Seit gestern Abend ist die Heizung ausgefallen und es gibt kein warmes Wasser. Bitte um den Notdienst.";
const HINWEIS =
  "Die Anfrage ist aufgenommen (Status neu). Der Entwurf wurde nicht versendet. Die Einordnung stammt von der Attrappe, nicht von einem Live-Modell.";

const angelegt: string[] = [];

function databaseUrl(): string {
  const configured = process.env.DATABASE_URL?.trim();
  if (process.env.CI && !configured) {
    throw new Error(
      "In CI fehlt DATABASE_URL. Die RLS-Tests werden nicht übersprungen.",
    );
  }
  return configured && configured.length > 0
    ? configured
    : "postgresql:///bachtal_test";
}

function pgClientConfig(connectionString: string): pg.ClientConfig {
  const socket = connectionString.match(
    /^postgres(?:ql)?:\/\/\/([^/?]+)(?:\?.*)?$/i,
  );
  if (!socket) return { connectionString };
  const database = decodeURIComponent(socket[1] ?? "");
  if (!/^[A-Za-z_][A-Za-z0-9_]*$/.test(database)) {
    throw new Error("Der Datenbankname ist ungültig.");
  }
  return {
    host: process.env.PGHOST || "/var/run/postgresql",
    database,
    user: process.env.PGUSER || process.env.USER,
  };
}

function applyMigrations(): void {
  execFileSync(process.execPath, ["scripts/apply-migrations.mjs"], {
    cwd: process.cwd(),
    stdio: "pipe",
    env: { ...process.env, DATABASE_URL: databaseUrl() },
    encoding: "utf8",
  });
}

async function mitDb<T>(run: (sql: pg.Client) => Promise<T>): Promise<T> {
  const client = new pg.Client(pgClientConfig(databaseUrl()));
  await client.connect();
  try {
    return await run(client);
  } finally {
    await client.end();
  }
}

async function anzahlFuerFirma(companyId: string): Promise<number> {
  const ergebnis = await mitDb((sql) =>
    sql.query<{ anzahl: string }>(
      "SELECT count(*)::text AS anzahl FROM inquiries WHERE company_id = $1",
      [companyId],
    ),
  );
  return Number(ergebnis.rows[0]?.anzahl ?? "0");
}

beforeAll(() => {
  applyMigrations();
}, 30_000);

afterEach(async () => {
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
  if (angelegt.length === 0) return;
  const ids = [...angelegt];
  angelegt.length = 0;
  await mitDb((sql) =>
    sql.query("DELETE FROM inquiries WHERE id = ANY($1::uuid[])", [ids]),
  );
});

function gueltigerBody(extra: Record<string, unknown> = {}) {
  return {
    origin: "formular",
    customer_name: "Erika Sommer",
    customer_email: "erika.sommer@example.com",
    customer_phone: "0301234567",
    subject: "Heizung ausgefallen",
    raw_text: NOTDIENST,
    ...extra,
  };
}

async function postIngest(
  body: unknown,
  geheimnis: string | null,
  secretEnv: string | undefined = TEST_GEHEIMNIS,
): Promise<Response> {
  if (secretEnv === undefined) vi.stubEnv("INGEST_API_SECRET", "");
  else vi.stubEnv("INGEST_API_SECRET", secretEnv);
  vi.stubEnv("INGEST_COMPANY_ID", "");
  vi.stubEnv("SUPABASE_SERVICE_ROLE_KEY", "test-service-role-nicht-echt");
  vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "https://example.test");
  const fetchSpy = vi.spyOn(globalThis, "fetch").mockRejectedValue(new Error("kein Netz"));
  const { POST } = await import("@/app/api/ingest/route");
  const headers = new Headers({ "content-type": "application/json" });
  if (geheimnis !== null) headers.set("authorization", `Bearer ${geheimnis}`);
  const response = await POST(
    new Request("http://localhost:3000/api/ingest", {
      method: "POST",
      headers,
      body: JSON.stringify(body),
    }),
  );
  expect(fetchSpy).not.toHaveBeenCalled();
  return response;
}

test("ohne Ingest-Geheimnis wird nichts angelegt und der Aufruf abgewiesen", async () => {
  const vorher = await anzahlFuerFirma(BACHTAL_COMPANY_ID);
  const response = await postIngest(gueltigerBody(), null, "");
  const nachher = await anzahlFuerFirma(BACHTAL_COMPANY_ID);

  expect(response.status).toBe(401);
  expect(nachher).toBe(vorher);
  const json = (await response.json()) as { ok: boolean; fehler: string };
  expect(json.ok).toBe(false);
  expect(json.fehler).toMatch(/nichts angelegt/);
});

test("mit falschem Ingest-Geheimnis wird nichts angelegt und der Aufruf abgewiesen", async () => {
  const vorher = await anzahlFuerFirma(BACHTAL_COMPANY_ID);
  const response = await postIngest(gueltigerBody(), "falsches-geheimnis");
  const nachher = await anzahlFuerFirma(BACHTAL_COMPANY_ID);

  expect(response.status).toBe(401);
  expect(nachher).toBe(vorher);
  const json = (await response.json()) as { ok: boolean; fehler: string };
  expect(json.ok).toBe(false);
  expect(json.fehler).toMatch(/nichts angelegt/);
});

test("ein Platzhalter-Geheimnis öffnet den Eingang nicht", async () => {
  const vorher = await anzahlFuerFirma(BACHTAL_COMPANY_ID);
  const response = await postIngest(
    gueltigerBody(),
    "YOUR_INGEST_API_SECRET",
    "YOUR_INGEST_API_SECRET",
  );
  const nachher = await anzahlFuerFirma(BACHTAL_COMPANY_ID);

  expect(response.status).toBe(401);
  expect(nachher).toBe(vorher);
});

test("das Geheimnis im Body reicht nicht, es zählt nur der Header", async () => {
  const vorher = await anzahlFuerFirma(BACHTAL_COMPANY_ID);
  const response = await postIngest(
    gueltigerBody({ ingest_secret: TEST_GEHEIMNIS }),
    null,
  );
  const nachher = await anzahlFuerFirma(BACHTAL_COMPANY_ID);

  expect(response.status).toBe(401);
  expect(nachher).toBe(vorher);
});

test("mit korrektem Test-Geheimnis wird eine Anfrage mit Status neu für die Demo-Firma angelegt", async () => {
  const response = await postIngest(gueltigerBody({ status: "erledigt" }), TEST_GEHEIMNIS);

  expect(response.status).toBe(201);
  const json = (await response.json()) as {
    ok: boolean;
    id: string;
    status: string;
    company_id: string;
    category: string;
    urgency: string;
    quelle: string;
    hinweis: string;
    reply_draft: string;
  };
  angelegt.push(json.id);
  expect(json.ok).toBe(true);
  expect(json.status).toBe("neu");
  expect(json.company_id).toBe(BACHTAL_COMPANY_ID);
  expect(json.category).toBe("notdienst");
  expect(json.urgency).toBe("hoch");
  expect(json.quelle).toBe("attrappe");
  expect(json.hinweis).toBe(HINWEIS);
  expect(json.reply_draft).toMatch(/Attrappe/);
  expect(json.reply_draft).toMatch(/nicht versendet/);

  const zeile = await mitDb((sql) =>
    sql.query<{
      company_id: string;
      status: string;
      category: string;
      origin: string;
      reply_draft: string;
    }>(
      "SELECT company_id, status, category, origin, reply_draft FROM inquiries WHERE id = $1",
      [json.id],
    ),
  );
  expect(zeile.rows[0]).toMatchObject({
    company_id: BACHTAL_COMPANY_ID,
    status: "neu",
    category: "notdienst",
    origin: "formular",
  });
  const ereignisse = await mitDb((sql) =>
    sql.query<{ action: string }>(
      "SELECT action FROM inquiry_events WHERE inquiry_id = $1",
      [json.id],
    ),
  );
  expect(ereignisse.rows.map((row) => row.action)).toEqual(["angelegt"]);
});

test("eine untergeschobene company_id landet nicht bei Lindenhof", async () => {
  const vorher = await anzahlFuerFirma(LINDENHOF_COMPANY_ID);
  const response = await postIngest(
    gueltigerBody({
      company_id: LINDENHOF_COMPANY_ID,
      category: "wartung",
    }),
    TEST_GEHEIMNIS,
  );
  const nachher = await anzahlFuerFirma(LINDENHOF_COMPANY_ID);

  expect(response.status).toBe(201);
  expect(nachher).toBe(vorher);
  const json = (await response.json()) as { id: string; company_id: string; category: string };
  angelegt.push(json.id);
  expect(json.company_id).toBe(BACHTAL_COMPANY_ID);
  expect(json.category).toBe("notdienst");

  const firma = await mitDb((sql) =>
    sql.query<{ company_id: string }>(
      "SELECT company_id FROM inquiries WHERE id = $1",
      [json.id],
    ),
  );
  expect(firma.rows[0]?.company_id).toBe(BACHTAL_COMPANY_ID);
});

test("leerer Text wird abgelehnt und legt keine Zeile an", async () => {
  const vorher = await anzahlFuerFirma(BACHTAL_COMPANY_ID);
  const response = await postIngest(gueltigerBody({ raw_text: "   " }), TEST_GEHEIMNIS);
  const nachher = await anzahlFuerFirma(BACHTAL_COMPANY_ID);

  expect(response.status).toBe(400);
  expect(nachher).toBe(vorher);
  const json = (await response.json()) as { ok: boolean; fehler: string };
  expect(json.ok).toBe(false);
  expect(json.fehler).toMatch(/leer/);
  expect(json.fehler).toMatch(/nichts angelegt/);
});

test("fehlende Pflichtfelder werden abgelehnt und legen keine Zeile an", async () => {
  const faelle = [
    gueltigerBody({ customer_name: " " }),
    gueltigerBody({ origin: "" }),
    gueltigerBody({ customer_email: "", customer_phone: "" }),
    { origin: "mail", raw_text: NOTDIENST },
  ];

  for (const body of faelle) {
    const vorher = await anzahlFuerFirma(BACHTAL_COMPANY_ID);
    const response = await postIngest(body, TEST_GEHEIMNIS);
    const nachher = await anzahlFuerFirma(BACHTAL_COMPANY_ID);
    expect(response.status).toBe(400);
    expect(nachher).toBe(vorher);
    const json = (await response.json()) as { ok: boolean; fehler: string };
    expect(json.ok).toBe(false);
    expect(json.fehler).toMatch(/nichts angelegt/);
  }
});

test("Unsinn wie asdf asdf wird abgelehnt und legt keine Zeile an", async () => {
  const vorher = await anzahlFuerFirma(BACHTAL_COMPANY_ID);
  const response = await postIngest(gueltigerBody({ raw_text: "asdf asdf" }), TEST_GEHEIMNIS);
  const nachher = await anzahlFuerFirma(BACHTAL_COMPANY_ID);

  expect(response.status).toBe(400);
  expect(nachher).toBe(vorher);
  const json = (await response.json()) as { ok: boolean; fehler: string };
  expect(json.ok).toBe(false);
  expect(json.fehler).toMatch(/verständlich/);
  expect(json.fehler).toMatch(/nichts angelegt/);
});

test("das öffentliche Formular nutzt dieselbe Eingangslogik ohne Geheimnis im Aufruf", async () => {
  vi.stubEnv("INGEST_API_SECRET", "");
  vi.stubEnv("INGEST_COMPANY_ID", "");
  vi.stubEnv("SUPABASE_SERVICE_ROLE_KEY", "test-service-role-nicht-echt");
  vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "https://example.test");
  const fetchSpy = vi.spyOn(globalThis, "fetch").mockRejectedValue(new Error("kein Netz"));
  const { reicheAnfrageEin } = await import("@/app/actions/eingang");
  const data = new FormData();
  data.set("kanal", "telefon");
  data.set("name", "Jonas Keller");
  data.set("email", "jonas.keller@example.com");
  data.set("telefon", "0309876543");
  data.set("betreff", "Wärmepumpe");
  data.set(
    "nachricht",
    "Wir möchten unsere alte Gasheizung gegen eine Wärmepumpe tauschen und bitten um ein Angebot für das Reihenhaus.",
  );

  const ergebnis = await reicheAnfrageEin(null, data);

  expect(fetchSpy).not.toHaveBeenCalled();
  expect(ergebnis.ok).toBe(true);
  if (!ergebnis.ok) return;
  angelegt.push(ergebnis.id);
  expect(ergebnis.status).toBe("neu");
  expect(ergebnis.companyId).toBe(BACHTAL_COMPANY_ID);
  expect(ergebnis.category).toBe("heizungstausch");
  expect(ergebnis.quelle).toBe("attrappe");
  expect(ergebnis.hinweis).toBe(HINWEIS);

  const zeile = await mitDb((sql) =>
    sql.query<{ origin: string; status: string; company_id: string }>(
      "SELECT origin, status, company_id FROM inquiries WHERE id = $1",
      [ergebnis.id],
    ),
  );
  expect(zeile.rows[0]).toEqual({
    origin: "telefon",
    status: "neu",
    company_id: BACHTAL_COMPANY_ID,
  });
});
