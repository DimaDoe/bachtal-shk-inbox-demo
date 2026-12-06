// @vitest-environment node
/**
 * Kontingent gegen die lokale Testdatenbank. Kein Netz, kein Live-Supabase.
 */
import { execFileSync } from "node:child_process";
import { afterEach, beforeAll, expect, test, vi } from "vitest";
import pg from "pg";

const SIGNATUR = "public.verbrauche_ki_kontingent(text,integer,integer,integer)";
const HASH_A = "a".repeat(64);
const HASH_B = "b".repeat(64);
const IP_KOPF = "203.0.113.77";
const IP_BODY = "198.51.100.77";
const TEST_GEHEIMNIS = "test-only-ingest-secret";
const TEST_SCHLUESSEL = "xai-test-kein-echter-schluessel";
const BACHTAL = "10000000-0000-4000-8000-000000000001";
const WARTUNG =
  "Bitte um einen Termin für die jährliche Wartung der bestehenden Gastherme. Es eilt nicht.";

const angelegt: string[] = [];

function databaseUrl(): string {
  const configured = process.env.DATABASE_URL?.trim();
  if (process.env.CI && !configured) {
    throw new Error("In CI fehlt DATABASE_URL. Die RLS-Tests werden nicht übersprungen.");
  }
  return configured && configured.length > 0 ? configured : "postgresql:///bachtal_test";
}

function pgClientConfig(connectionString: string): pg.ClientConfig {
  const socket = connectionString.match(/^postgres(?:ql)?:\/\/\/([^/?]+)(?:\?.*)?$/i);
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

beforeAll(() => {
  applyMigrations();
}, 30_000);

afterEach(async () => {
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
  if (angelegt.length === 0) return;
  const ids = [...angelegt];
  angelegt.length = 0;
  await mitDb((sql) => sql.query("DELETE FROM inquiries WHERE id = ANY($1::uuid[])", [ids]));
});

test("die Kontingentfunktion ist nur für service_role ausführbar und die Tabelle bleibt für anon zu", async () => {
  const meta = await mitDb((sql) =>
    sql.query<{ prosecdef: boolean; proconfig: string[] | null; policies: string }>(
      `SELECT p.prosecdef, p.proconfig,
              (SELECT count(*)::text FROM pg_policies WHERE tablename = 'ki_kontingent') AS policies
       FROM pg_proc AS p
       JOIN pg_namespace AS n ON n.oid = p.pronamespace
       WHERE n.nspname = 'public' AND p.proname = 'verbrauche_ki_kontingent'`,
    ),
  );
  expect(meta.rows).toHaveLength(1);
  expect(meta.rows[0]?.prosecdef).toBe(true);
  expect(meta.rows[0]?.proconfig?.join(" ")).toMatch(/search_path=public/);
  expect(meta.rows[0]?.policies).toBe("0");

  const tabelle = await mitDb((sql) =>
    sql.query<{ rls: boolean; forced: boolean }>(
      `SELECT c.relrowsecurity AS rls, c.relforcerowsecurity AS forced
       FROM pg_class AS c
       JOIN pg_namespace AS n ON n.oid = c.relnamespace
       WHERE n.nspname = 'public' AND c.relname = 'ki_kontingent'`,
    ),
  );
  expect(tabelle.rows[0]).toEqual({ rls: true, forced: true });

  const rechte = await mitDb((sql) =>
    sql.query<{
      anon: boolean;
      authenticated: boolean;
      service_role: boolean;
      oeffentlich: boolean;
      anon_select: boolean;
      auth_insert: boolean;
    }>(
      `SELECT
         has_function_privilege('anon', $1, 'EXECUTE') AS anon,
         has_function_privilege('authenticated', $1, 'EXECUTE') AS authenticated,
         has_function_privilege('service_role', $1, 'EXECUTE') AS service_role,
         has_function_privilege('public', $1, 'EXECUTE') AS oeffentlich,
         has_table_privilege('anon', 'public.ki_kontingent', 'SELECT') AS anon_select,
         has_table_privilege('authenticated', 'public.ki_kontingent', 'INSERT') AS auth_insert`,
      [SIGNATUR],
    ),
  );
  expect(rechte.rows[0]).toEqual({
    anon: false,
    authenticated: false,
    service_role: true,
    oeffentlich: false,
    anon_select: false,
    auth_insert: false,
  });
});

async function rolleZurueck(client: pg.Client, name: string): Promise<void> {
  if (!/^[A-Za-z_][A-Za-z0-9_]*$/.test(name)) {
    throw new Error("Der Rollenname ist ungültig.");
  }
  await client.query(`SET LOCAL ROLE ${name}`);
}

async function erwartetFehler(
  client: pg.Client,
  savepoint: string,
  rolle: string,
  sql: string,
  muster: RegExp,
  werte: unknown[] = [],
): Promise<void> {
  await client.query(`SAVEPOINT ${savepoint}`);
  await client.query(`SET LOCAL ROLE ${rolle}`);
  let message = "";
  try {
    await client.query(sql, werte);
  } catch (error) {
    message = error instanceof Error ? error.message : "";
  }
  await client.query(`ROLLBACK TO SAVEPOINT ${savepoint}`);
  expect(message).toMatch(muster);
}

test("die Funktion liefert ok, ip-limit und tageslimit und anon darf sie nicht ausführen", async () => {
  const client = new pg.Client(pgClientConfig(databaseUrl()));
  await client.connect();
  try {
    await client.query("BEGIN");
    try {
      const ich = await client.query<{ current_user: string }>("SELECT current_user");
      const owner = ich.rows[0]?.current_user ?? "";
      await client.query("DELETE FROM public.ki_kontingent");
      await client.query("SET LOCAL ROLE service_role");

      const erster = await client.query<{ verbrauche_ki_kontingent: string }>(
        "SELECT public.verbrauche_ki_kontingent($1, 5, 1, 600)",
        [HASH_A],
      );
      expect(erster.rows[0]?.verbrauche_ki_kontingent).toBe("ok");

      const gleicheIp = await client.query<{ verbrauche_ki_kontingent: string }>(
        "SELECT public.verbrauche_ki_kontingent($1, 5, 1, 600)",
        [HASH_A],
      );
      expect(gleicheIp.rows[0]?.verbrauche_ki_kontingent).toBe("ip-limit");

      const andereIp = await client.query<{ verbrauche_ki_kontingent: string }>(
        "SELECT public.verbrauche_ki_kontingent($1, 5, 1, 600)",
        [HASH_B],
      );
      expect(andereIp.rows[0]?.verbrauche_ki_kontingent).toBe("ok");

      const tagVoll = await client.query<{ verbrauche_ki_kontingent: string }>(
        "SELECT public.verbrauche_ki_kontingent($1, 2, 10, 600)",
        ["c".repeat(64)],
      );
      expect(tagVoll.rows[0]?.verbrauche_ki_kontingent).toBe("tageslimit");

      await rolleZurueck(client, owner);
      const zeilen = await client.query<{ ip_hash: string }>(
        "SELECT ip_hash FROM public.ki_kontingent",
      );
      expect(zeilen.rows.map((row) => row.ip_hash).sort()).toEqual([HASH_A, HASH_B].sort());
      expect(JSON.stringify(zeilen.rows)).not.toContain(IP_KOPF);

      await erwartetFehler(
        client,
        "direkt",
        "service_role",
        "INSERT INTO public.ki_kontingent (tag, ip_hash) VALUES (CURRENT_DATE, $1)",
        /row-level security/i,
        ["d".repeat(64)],
      );
      await erwartetFehler(
        client,
        "ausfuehren",
        "authenticated",
        "SELECT public.verbrauche_ki_kontingent($1, 5, 1, 600)",
        /permission denied/i,
        [HASH_A],
      );
      await erwartetFehler(
        client,
        "anon_lesen",
        "anon",
        "SELECT ip_hash FROM public.ki_kontingent",
        /permission denied/i,
      );
    } finally {
      await client.query("ROLLBACK");
    }
  } finally {
    await client.end();
  }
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
              confidence: 0.91,
            }),
          },
        },
      ],
    }),
    { status: 200, headers: { "content-type": "application/json" } },
  );
}

test("ein volles IP-Limit legt die Anfrage trotzdem an, ohne Live-Aufruf und ohne Klartext-IP", async () => {
  const { leereKontingentSpeicher } = await import("./kontingent");
  leereKontingentSpeicher();
  vi.stubEnv("VITEST", "false");
  vi.stubEnv("EINGANG_KI", "xai");
  vi.stubEnv("XAI_API_KEY", TEST_SCHLUESSEL);
  vi.stubEnv("XAI_IP_LIMIT", "1");
  vi.stubEnv("XAI_TAGESLIMIT", "200");
  vi.stubEnv("INGEST_API_SECRET", TEST_GEHEIMNIS);
  vi.stubEnv("INGEST_COMPANY_ID", "");
  vi.stubEnv("SUPABASE_SERVICE_ROLE_KEY", "");
  vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "");
  vi.stubEnv("DATABASE_URL", databaseUrl());
  const log = vi.spyOn(console, "error").mockImplementation(() => {});
  const fetchSpy = vi.spyOn(globalThis, "fetch").mockImplementation(() => Promise.resolve(grokAntwort()));
  const { POST } = await import("@/app/api/ingest/route");

  async function post(ipHeader: string | null, bodyIp: string): Promise<Response> {
    const headers = new Headers({
      authorization: `Bearer ${TEST_GEHEIMNIS}`,
      "content-type": "application/json",
    });
    if (ipHeader) headers.set("x-forwarded-for", `${ipHeader}, 10.0.0.4`);
    return POST(
      new Request("http://localhost:3000/api/ingest", {
        method: "POST",
        headers,
        body: JSON.stringify({
          origin: "formular",
          customer_name: "Erika Sommer",
          customer_email: "erika.sommer@example.com",
          subject: "Wartung",
          raw_text: WARTUNG,
          ip: bodyIp,
          client_ip: bodyIp,
        }),
      }),
    );
  }

  const erste = await post(IP_KOPF, IP_BODY);
  expect(erste.status).toBe(201);
  expect(fetchSpy).toHaveBeenCalledTimes(1);
  expect(String(fetchSpy.mock.calls[0]?.[0])).toBe("https://api.x.ai/v1/chat/completions");

  const ohneKopf = await post(null, IP_BODY);
  expect(ohneKopf.status).toBe(201);
  expect(fetchSpy).toHaveBeenCalledTimes(2);

  const gleicherEimer = await post(null, "198.51.100.1");
  expect(gleicherEimer.status).toBe(201);
  expect(fetchSpy).toHaveBeenCalledTimes(2);

  const gleicheKopfIp = await post(IP_KOPF, IP_BODY);
  expect(gleicheKopfIp.status).toBe(201);
  expect(fetchSpy).toHaveBeenCalledTimes(2);

  const antworten = [await erste.json(), await ohneKopf.json(), await gleicherEimer.json(), await gleicheKopfIp.json()] as {
    id: string;
    status: string;
    quelle: string;
    summary: string;
  }[];
  expect(antworten.map((eintrag) => eintrag.quelle)).toEqual(["grok", "grok", "attrappe", "attrappe"]);
  for (const eintrag of antworten) {
    angelegt.push(eintrag.id);
    expect(eintrag.status).toBe("neu");
    expect(JSON.stringify(eintrag)).not.toContain(IP_KOPF);
    expect(JSON.stringify(eintrag)).not.toContain(IP_BODY);
  }

  const zeilen = await mitDb((sql) =>
    sql.query<{ raw_text: string; summary: string; reply_draft: string; detail: string | null }>(
      `SELECT i.raw_text, i.summary, i.reply_draft, e.detail
       FROM inquiries AS i
       JOIN inquiry_events AS e ON e.inquiry_id = i.id
       WHERE i.id = ANY($1::uuid[])`,
      [angelegt],
    ),
  );
  const text = JSON.stringify(zeilen.rows);
  expect(text).not.toContain(IP_KOPF);
  expect(text).not.toContain(IP_BODY);
  expect(text).not.toContain("x-forwarded-for");
  expect(zeilen.rows.every((row) => row.raw_text === WARTUNG)).toBe(true);
  expect(zeilen.rows[0]?.summary).not.toContain(TEST_SCHLUESSEL);
  const firmen = await mitDb((sql) =>
    sql.query<{ company_id: string }>("SELECT company_id FROM inquiries WHERE id = ANY($1::uuid[])", [
      angelegt,
    ]),
  );
  expect(firmen.rows.every((row) => row.company_id === BACHTAL)).toBe(true);
  expect(JSON.stringify(log.mock.calls)).not.toContain(IP_KOPF);
  expect(JSON.stringify(log.mock.calls)).not.toContain(IP_BODY);
  expect(JSON.stringify(log.mock.calls)).toContain("ip-limit");
});
