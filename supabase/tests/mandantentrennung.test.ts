// @vitest-environment node
/**
 * Mandantentrennung sitzt in der Datenbank (Row Level Security), nicht in der Oberfläche.
 * Die Prüfungen laufen gegen die lokale Postgres-Testdatenbank. Die Cloud wird nicht angefasst.
 */
import { execFileSync } from "node:child_process";
import { beforeAll, expect, test } from "vitest";
import pg from "pg";

const BACHTAL_COMPANY_ID = "10000000-0000-4000-8000-000000000001";
const LINDENHOF_COMPANY_ID = "10000000-0000-4000-8000-000000000002";
const BACHTAL_USER_ID = "20000000-0000-4000-8000-000000000001";
const LINDENHOF_USER_ID = "20000000-0000-4000-8000-000000000002";

const BACHTAL_INQUIRY_IDS = [
  "30000000-0000-4000-8000-000000000001",
  "30000000-0000-4000-8000-000000000002",
  "30000000-0000-4000-8000-000000000003",
  "30000000-0000-4000-8000-000000000004",
  "30000000-0000-4000-8000-000000000005",
] as const;

const CATEGORIES = [
  "notdienst",
  "heizungstausch",
  "wartung",
  "bafa",
  "reklamation",
] as const;

type Sql = <T extends pg.QueryResultRow = pg.QueryResultRow>(
  text: string,
  params?: unknown[],
) => Promise<pg.QueryResult<T>>;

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

function applyMigrations(args: string[] = []): void {
  execFileSync(process.execPath, ["scripts/apply-migrations.mjs", ...args], {
    cwd: process.cwd(),
    stdio: "pipe",
    env: { ...process.env, DATABASE_URL: databaseUrl() },
    encoding: "utf8",
  });
}

beforeAll(() => {
  applyMigrations();
}, 30_000);

function isRlsViolation(error: unknown): boolean {
  if (!error || typeof error !== "object") return false;
  const message = "message" in error ? String(error.message) : "";
  return /row-level security/i.test(message);
}

async function withRole(
  role: "anon" | "authenticated",
  userId: string | null,
  run: (sql: Sql, client: pg.Client) => Promise<void>,
): Promise<void> {
  const client = new pg.Client(pgClientConfig(databaseUrl()));
  await client.connect();
  try {
    await client.query("BEGIN");
    await client.query(`SET LOCAL ROLE ${role}`);
    await client.query("SELECT set_config('request.jwt.claim.sub', $1, true)", [
      userId ?? "",
    ]);
    const sql: Sql = (text, params) => client.query(text, params);
    try {
      await run(sql, client);
    } finally {
      await client.query("ROLLBACK");
    }
  } finally {
    await client.end();
  }
}

async function asSuperuser<T>(run: (sql: Sql) => Promise<T>): Promise<T> {
  const client = new pg.Client(pgClientConfig(databaseUrl()));
  await client.connect();
  try {
    const sql: Sql = (text, params) => client.query(text, params);
    return await run(sql);
  } finally {
    await client.end();
  }
}

async function expectDenied(
  client: pg.Client,
  text: string,
  params?: unknown[],
): Promise<void> {
  await client.query("SAVEPOINT expect_denied");
  try {
    await client.query(text, params);
    throw new Error("Die Änderung hätte von der Datenbank abgelehnt werden müssen.");
  } catch (error) {
    await client.query("ROLLBACK TO SAVEPOINT expect_denied");
    if (
      error instanceof Error &&
      error.message.includes("abgelehnt werden müssen")
    ) {
      throw error;
    }
    expect(isRlsViolation(error)).toBe(true);
  }
}

const inquiryInsert = `
  INSERT INTO inquiries (
    id, company_id, origin, category, urgency, status,
    customer_name, customer_email, customer_phone,
    subject, raw_text, summary, reply_draft
  ) VALUES (
    $1, $2, 'mail', 'wartung', 'niedrig', 'neu',
    'Unberechtigt', 'unberechtigt@example.com', '0000',
    'Fremder Versuch', 'Rohtext', 'Kurzfassung', 'Entwurf ohne Versand'
  )
`;

test("Ohne Login sieht anon keine Firmen, Profile, Anfragen und kein Protokoll", async () => {
  await withRole("anon", null, async (sql) => {
    for (const table of [
      "companies",
      "profiles",
      "inquiries",
      "inquiry_events",
    ]) {
      const visible = await sql(`SELECT * FROM ${table}`);
      expect(visible.rows, table).toEqual([]);
    }
  });
});

test("Ohne Login schlagen Einfügen und Ändern von Anfragen fehl", async () => {
  await withRole("anon", null, async (_sql, client) => {
    await expectDenied(client, inquiryInsert, [
      "30000000-0000-4000-8000-000000000099",
      BACHTAL_COMPANY_ID,
    ]);
  });

  await withRole("anon", null, async (sql, escalateClient) => {
    const updated = await sql(
      "UPDATE inquiries SET summary = 'anon-aenderung' WHERE id = $1",
      [BACHTAL_INQUIRY_IDS[0]],
    );
    expect(updated.rowCount).toBe(0);
    await escalateClient.query("RESET ROLE");
    const stored = await sql<{ summary: string }>(
      "SELECT summary FROM inquiries WHERE id = $1",
      [BACHTAL_INQUIRY_IDS[0]],
    );
    expect(stored.rows[0]?.summary).not.toBe("anon-aenderung");
  });
});

test("Bachtal-Mitarbeiter sieht genau die fünf Saat-Kategorien der eigenen Firma", async () => {
  await withRole("authenticated", BACHTAL_USER_ID, async (sql) => {
    const inquiries = await sql<{
      id: string;
      company_id: string;
      category: string;
    }>("SELECT id, company_id, category FROM inquiries ORDER BY category");

    expect(inquiries.rows).toHaveLength(5);
    expect(new Set(inquiries.rows.map((row) => row.category))).toEqual(
      new Set(CATEGORIES),
    );
    for (const row of inquiries.rows) {
      expect(row.company_id).toBe(BACHTAL_COMPANY_ID);
    }

    const events = await sql<{ action: string; company_id: string }>(
      "SELECT action, company_id FROM inquiry_events",
    );
    expect(events.rows).toHaveLength(5);
    for (const row of events.rows) {
      expect(row.action).toBe("angelegt");
      expect(row.company_id).toBe(BACHTAL_COMPANY_ID);
    }

    const companies = await sql<{ id: string; name: string }>(
      "SELECT id, name FROM companies",
    );
    expect(companies.rows).toEqual([
      { id: BACHTAL_COMPANY_ID, name: "Bachtal SHK" },
    ]);

    const profiles = await sql<{
      user_id: string;
      company_id: string;
      role: string;
    }>("SELECT user_id, company_id, role FROM profiles");
    expect(profiles.rows).toEqual([
      {
        user_id: BACHTAL_USER_ID,
        company_id: BACHTAL_COMPANY_ID,
        role: "buero",
      },
    ]);
  });
});

test("Die zweite Firma sieht keine Bachtal-Anfragen, auch nicht per direkter ID", async () => {
  await withRole("authenticated", LINDENHOF_USER_ID, async (sql) => {
    const bachtalRows = await sql(
      "SELECT id FROM inquiries WHERE company_id = $1",
      [BACHTAL_COMPANY_ID],
    );
    expect(bachtalRows.rows).toHaveLength(0);

    for (const inquiryId of BACHTAL_INQUIRY_IDS) {
      const byId = await sql("SELECT id FROM inquiries WHERE id = $1", [
        inquiryId,
      ]);
      expect(byId.rows).toHaveLength(0);
    }

    const visible = await sql<{ company_id: string }>(
      "SELECT company_id FROM inquiries",
    );
    expect(visible.rows.length).toBeGreaterThan(0);
    for (const row of visible.rows) {
      expect(row.company_id).toBe(LINDENHOF_COMPANY_ID);
    }

    const events = await sql(
      "SELECT id FROM inquiry_events WHERE company_id = $1",
      [BACHTAL_COMPANY_ID],
    );
    expect(events.rows).toHaveLength(0);

    const profiles = await sql(
      "SELECT user_id FROM profiles WHERE user_id = $1",
      [BACHTAL_USER_ID],
    );
    expect(profiles.rows).toHaveLength(0);

    const companies = await sql("SELECT id FROM companies WHERE id = $1", [
      BACHTAL_COMPANY_ID,
    ]);
    expect(companies.rows).toHaveLength(0);
  });
});

test("Die zweite Firma kann Bachtal-Anfragen nicht ändern, löschen oder unterschieben", async () => {
  const before = await asSuperuser((sql) =>
    sql<{ id: string; summary: string; status: string; company_id: string }>(
      `SELECT id, summary, status, company_id
       FROM inquiries
       WHERE company_id = $1
       ORDER BY id`,
      [BACHTAL_COMPANY_ID],
    ),
  );
  expect(before.rows).toHaveLength(5);

  await withRole("authenticated", LINDENHOF_USER_ID, async (sql, client) => {
    const updated = await sql(
      "UPDATE inquiries SET summary = 'gekapert', status = 'erledigt' WHERE company_id = $1",
      [BACHTAL_COMPANY_ID],
    );
    expect(updated.rowCount).toBe(0);

    const deleted = await sql("DELETE FROM inquiries WHERE company_id = $1", [
      BACHTAL_COMPANY_ID,
    ]);
    expect(deleted.rowCount).toBe(0);

    const deletedById = await sql("DELETE FROM inquiries WHERE id = $1", [
      BACHTAL_INQUIRY_IDS[1],
    ]);
    expect(deletedById.rowCount).toBe(0);

    await client.query("RESET ROLE");
    const intact = await sql<{
      id: string;
      summary: string;
      status: string;
      company_id: string;
    }>(
      `SELECT id, summary, status, company_id
       FROM inquiries
       WHERE company_id = $1
       ORDER BY id`,
      [BACHTAL_COMPANY_ID],
    );
    expect(intact.rows).toEqual(before.rows);
  });

  await withRole("authenticated", LINDENHOF_USER_ID, async (_sql, client) => {
    await expectDenied(client, inquiryInsert, [
      "30000000-0000-4000-8000-000000000098",
      BACHTAL_COMPANY_ID,
    ]);
  });

  await withRole("authenticated", LINDENHOF_USER_ID, async (sql, client) => {
    const own = await sql<{ id: string; company_id: string }>(
      "SELECT id, company_id FROM inquiries",
    );
    expect(own.rows.length).toBeGreaterThan(0);
    const ownId = own.rows[0]?.id;
    expect(ownId).toBeTruthy();
    expect(own.rows[0]?.company_id).toBe(LINDENHOF_COMPANY_ID);

    await expectDenied(
      client,
      "UPDATE inquiries SET company_id = $1 WHERE id = $2",
      [BACHTAL_COMPANY_ID, ownId],
    );

    await client.query("RESET ROLE");
    const stillOwn = await sql<{ company_id: string }>(
      "SELECT company_id FROM inquiries WHERE id = $1",
      [ownId],
    );
    expect(stillOwn.rows[0]?.company_id).toBe(LINDENHOF_COMPANY_ID);
  });
});

test("Saat-Protokoll kennt nur die Aktion angelegt und keinen Versand", async () => {
  const actions = await asSuperuser((sql) =>
    sql<{ action: string }>(
      "SELECT DISTINCT action FROM inquiry_events ORDER BY action",
    ),
  );
  expect(actions.rows).toEqual([{ action: "angelegt" }]);
});

test("Rollen anon und authenticated umgehen die Mandantentrennung nicht", async () => {
  const roles = await asSuperuser((sql) =>
    sql<{ rolname: string; rolsuper: boolean; rolbypassrls: boolean }>(
      `SELECT rolname, rolsuper, rolbypassrls
       FROM pg_roles
       WHERE rolname IN ('anon', 'authenticated')
       ORDER BY rolname`,
    ),
  );
  expect(roles.rows).toEqual([
    { rolname: "anon", rolsuper: false, rolbypassrls: false },
    { rolname: "authenticated", rolsuper: false, rolbypassrls: false },
  ]);
});

test("das Protokoll kann eine Entwurfsfassung und die Freigabe-Aktionen speichern", async () => {
  const spalte = await asSuperuser((sql) =>
    sql(
      `SELECT column_name
       FROM information_schema.columns
       WHERE table_schema = 'public'
         AND table_name = 'inquiry_events'
         AND column_name = 'detail'`,
    ),
  );
  expect(spalte.rows).toHaveLength(1);

  await withRole("authenticated", BACHTAL_USER_ID, async (sql) => {
    const fassung =
      "Guten Tag Frau Sommer, wir kommen morgen vorbei. Diese Nachricht wurde nicht versendet.";
    const geaendert = await sql(
      "UPDATE inquiries SET reply_draft = $1 WHERE id = $2 RETURNING reply_draft",
      [fassung, BACHTAL_INQUIRY_IDS[0]],
    );
    expect(geaendert.rows[0]?.reply_draft).toBe(fassung);

    const freigabe = await sql<{
      action: string;
      actor_user_id: string;
      detail: string;
      company_id: string;
    }>(
      `INSERT INTO inquiry_events (
         id, inquiry_id, company_id, actor_user_id, action, detail
       ) VALUES ($1, $2, $3, $4, 'freigegeben', $5)
       RETURNING action, actor_user_id, detail, company_id`,
      [
        "40000000-0000-4000-8000-000000000101",
        BACHTAL_INQUIRY_IDS[0],
        BACHTAL_COMPANY_ID,
        BACHTAL_USER_ID,
        fassung,
      ],
    );
    expect(freigabe.rows[0]).toEqual({
      action: "freigegeben",
      actor_user_id: BACHTAL_USER_ID,
      detail: fassung,
      company_id: BACHTAL_COMPANY_ID,
    });

    const simulation = await sql<{ action: string; detail: string }>(
      `INSERT INTO inquiry_events (
         id, inquiry_id, company_id, actor_user_id, action, detail
       ) VALUES ($1, $2, $3, $4, 'sendung_simuliert', 'Sendung simuliert')
       RETURNING action, detail`,
      [
        "40000000-0000-4000-8000-000000000102",
        BACHTAL_INQUIRY_IDS[0],
        BACHTAL_COMPANY_ID,
        BACHTAL_USER_ID,
      ],
    );
    expect(simulation.rows[0]).toEqual({
      action: "sendung_simuliert",
      detail: "Sendung simuliert",
    });

    const status = await sql<{ status: string }>(
      "UPDATE inquiries SET status = 'erledigt' WHERE id = $1 RETURNING status",
      [BACHTAL_INQUIRY_IDS[0]],
    );
    expect(status.rows[0]?.status).toBe("erledigt");
  });
});

test("Sendung simulieren ohne Freigabe wird von der Datenbank abgelehnt", async () => {
  await withRole("authenticated", BACHTAL_USER_ID, async (sql, client) => {
    await client.query("SAVEPOINT sendung_ohne_freigabe");
    let abgelehnt = false;
    try {
      await client.query(
        `INSERT INTO inquiry_events (
           id, inquiry_id, company_id, actor_user_id, action, detail
         ) VALUES ($1, $2, $3, $4, 'sendung_simuliert', 'Sendung simuliert')`,
        [
          "40000000-0000-4000-8000-000000000103",
          BACHTAL_INQUIRY_IDS[0],
          BACHTAL_COMPANY_ID,
          BACHTAL_USER_ID,
        ],
      );
    } catch (error) {
      abgelehnt = true;
      const message = error instanceof Error ? error.message : "";
      expect(message).toMatch(/nur nach Freigabe/);
    }
    await client.query("ROLLBACK TO SAVEPOINT sendung_ohne_freigabe");
    expect(abgelehnt).toBe(true);

    const events = await sql(
      "SELECT id FROM inquiry_events WHERE action = 'sendung_simuliert'",
    );
    expect(events.rows).toHaveLength(0);
  });
});

test("die zweite Firma kann Bachtal-Entwürfe nicht ändern und keine Events auf die Bachtal-Firma schreiben", async () => {
  const spalte = await asSuperuser((sql) =>
    sql(
      `SELECT 1
       FROM information_schema.columns
       WHERE table_schema = 'public'
         AND table_name = 'inquiry_events'
         AND column_name = 'detail'`,
    ),
  );
  expect(spalte.rows).toHaveLength(1);

  const vorher = await asSuperuser((sql) =>
    sql<{ id: string; reply_draft: string }>(
      `SELECT id, reply_draft
       FROM inquiries
       WHERE company_id = $1
       ORDER BY id`,
      [BACHTAL_COMPANY_ID],
    ),
  );
  const eventsVorher = await asSuperuser((sql) =>
    sql<{ id: string }>(
      "SELECT id FROM inquiry_events WHERE company_id = $1 ORDER BY id",
      [BACHTAL_COMPANY_ID],
    ),
  );

  await withRole("authenticated", LINDENHOF_USER_ID, async (sql, client) => {
    const gelesen = await sql("SELECT reply_draft FROM inquiries WHERE id = $1", [
      BACHTAL_INQUIRY_IDS[0],
    ]);
    expect(gelesen.rows).toHaveLength(0);

    const geaendert = await sql(
      "UPDATE inquiries SET reply_draft = 'fremd geaendert' WHERE id = $1",
      [BACHTAL_INQUIRY_IDS[0]],
    );
    expect(geaendert.rowCount).toBe(0);

    await expectDenied(
      client,
      `INSERT INTO inquiry_events (
         id, inquiry_id, company_id, actor_user_id, action, detail
       ) VALUES ($1, $2, $3, $4, 'freigegeben', 'fremde Fassung')`,
      [
        "40000000-0000-4000-8000-000000000104",
        BACHTAL_INQUIRY_IDS[0],
        BACHTAL_COMPANY_ID,
        LINDENHOF_USER_ID,
      ],
    );

    await client.query("SAVEPOINT lindenhof_sendung");
    try {
      await client.query(
        `INSERT INTO inquiry_events (
           id, inquiry_id, company_id, actor_user_id, action, detail
         ) VALUES ($1, $2, $3, $4, 'sendung_simuliert', 'Sendung simuliert')`,
        [
          "40000000-0000-4000-8000-000000000105",
          BACHTAL_INQUIRY_IDS[0],
          BACHTAL_COMPANY_ID,
          LINDENHOF_USER_ID,
        ],
      );
      throw new Error("Die Änderung hätte abgelehnt werden müssen.");
    } catch (error) {
      await client.query("ROLLBACK TO SAVEPOINT lindenhof_sendung");
      if (
        error instanceof Error &&
        error.message.includes("abgelehnt werden müssen")
      ) {
        throw error;
      }
      const message = error instanceof Error ? error.message : "";
      expect(
        isRlsViolation(error) || /nur nach Freigabe/i.test(message),
      ).toBe(true);
    }
  });

  const nachher = await asSuperuser((sql) =>
    sql<{ id: string; reply_draft: string }>(
      `SELECT id, reply_draft
       FROM inquiries
       WHERE company_id = $1
       ORDER BY id`,
      [BACHTAL_COMPANY_ID],
    ),
  );
  const eventsNachher = await asSuperuser((sql) =>
    sql<{ id: string }>(
      "SELECT id FROM inquiry_events WHERE company_id = $1 ORDER BY id",
      [BACHTAL_COMPANY_ID],
    ),
  );
  expect(nachher.rows).toEqual(vorher.rows);
  expect(eventsNachher.rows).toEqual(eventsVorher.rows);
});

const aenderungSql = `
  SELECT public.schreibe_anfrage_aenderung(
    $1::uuid,
    $2::uuid,
    $3::text,
    $4::text,
    $5::text,
    $6::text,
    $7::uuid
  )
`;

test("Entwurf und Protokoll werden gemeinsam geschrieben oder gar nicht", async () => {
  await withRole("authenticated", BACHTAL_USER_ID, async (sql, client) => {
    const inquiryId = BACHTAL_INQUIRY_IDS[2];
    const vorher = await sql<{ reply_draft: string; status: string }>(
      "SELECT reply_draft, status FROM inquiries WHERE id = $1",
      [inquiryId],
    );
    const eventId = "40000000-0000-4000-8000-000000000211";
    const ungueltig = `${vorher.rows[0]?.reply_draft ?? ""} und dieser Zusatz bleibt nicht stehen.`;

    await client.query("SAVEPOINT atomarer_fehlschlag");
    let abgelehnt = false;
    try {
      await client.query(aenderungSql, [
        inquiryId,
        BACHTAL_COMPANY_ID,
        ungueltig,
        null,
        "ungueltige_aktion",
        ungueltig,
        eventId,
      ]);
    } catch {
      abgelehnt = true;
      await client.query("ROLLBACK TO SAVEPOINT atomarer_fehlschlag");
    }
    expect(abgelehnt).toBe(true);

    const nachher = await sql<{ reply_draft: string; status: string }>(
      "SELECT reply_draft, status FROM inquiries WHERE id = $1",
      [inquiryId],
    );
    expect(nachher.rows).toEqual(vorher.rows);
    const event = await sql("SELECT id FROM inquiry_events WHERE id = $1", [eventId]);
    expect(event.rows).toHaveLength(0);

    const fassung =
      "Guten Tag, dieser Entwurf wird gemeinsam mit dem Protokoll gespeichert.";
    const okId = "40000000-0000-4000-8000-000000000212";
    await sql(aenderungSql, [
      inquiryId,
      BACHTAL_COMPANY_ID,
      fassung,
      null,
      "entwurf_geaendert",
      fassung,
      okId,
    ]);
    const gespeichert = await sql<{ reply_draft: string }>(
      "SELECT reply_draft FROM inquiries WHERE id = $1",
      [inquiryId],
    );
    expect(gespeichert.rows[0]?.reply_draft).toBe(fassung);
    const protokoll = await sql<{
      action: string;
      detail: string;
      actor_user_id: string;
      company_id: string;
    }>(
      `SELECT action, detail, actor_user_id, company_id
       FROM inquiry_events WHERE id = $1`,
      [okId],
    );
    expect(protokoll.rows[0]).toEqual({
      action: "entwurf_geaendert",
      detail: fassung,
      actor_user_id: BACHTAL_USER_ID,
      company_id: BACHTAL_COMPANY_ID,
    });
  });
});

test("Simulation ohne Freigabe ändert den Status nicht", async () => {
  await withRole("authenticated", BACHTAL_USER_ID, async (sql, client) => {
    const inquiryId = BACHTAL_INQUIRY_IDS[3];
    const vorher = await sql<{ status: string }>(
      "SELECT status FROM inquiries WHERE id = $1",
      [inquiryId],
    );
    const eventId = "40000000-0000-4000-8000-000000000213";

    await client.query("SAVEPOINT simulation_ohne_freigabe");
    let abgelehnt = false;
    try {
      await client.query(aenderungSql, [
        inquiryId,
        BACHTAL_COMPANY_ID,
        null,
        "erledigt",
        "sendung_simuliert",
        "Sendung simuliert",
        eventId,
      ]);
    } catch (error) {
      abgelehnt = true;
      const message = error instanceof Error ? error.message : "";
      expect(message).toMatch(/nur nach Freigabe/);
      await client.query("ROLLBACK TO SAVEPOINT simulation_ohne_freigabe");
    }
    expect(abgelehnt).toBe(true);

    const nachher = await sql<{ status: string }>(
      "SELECT status FROM inquiries WHERE id = $1",
      [inquiryId],
    );
    expect(nachher.rows).toEqual(vorher.rows);
    const event = await sql("SELECT id FROM inquiry_events WHERE id = $1", [eventId]);
    expect(event.rows).toHaveLength(0);
  });
});

test("nach geänderter Fassung gilt die alte Freigabe nicht für die Simulation", async () => {
  await withRole("authenticated", BACHTAL_USER_ID, async (sql, client) => {
    const inquiryId = BACHTAL_INQUIRY_IDS[4];
    const freigegeben =
      "Guten Tag, diese Fassung ist freigegeben und wird nicht versendet.";
    const spaeter =
      "Guten Tag, diese spätere Fassung ist noch nicht freigegeben.";

    await sql("UPDATE inquiries SET reply_draft = $1 WHERE id = $2", [
      freigegeben,
      inquiryId,
    ]);
    await sql(
      `INSERT INTO inquiry_events (
         id, inquiry_id, company_id, actor_user_id, action, detail
       ) VALUES ($1, $2, $3, $4, 'freigegeben', $5)`,
      [
        "40000000-0000-4000-8000-000000000214",
        inquiryId,
        BACHTAL_COMPANY_ID,
        BACHTAL_USER_ID,
        freigegeben,
      ],
    );
    await sql("UPDATE inquiries SET reply_draft = $1 WHERE id = $2", [
      spaeter,
      inquiryId,
    ]);

    await client.query("SAVEPOINT fassung_geaendert");
    let abgelehnt = false;
    try {
      await client.query(
        `INSERT INTO inquiry_events (
           id, inquiry_id, company_id, actor_user_id, action, detail
         ) VALUES ($1, $2, $3, $4, 'sendung_simuliert', 'Sendung simuliert')`,
        [
          "40000000-0000-4000-8000-000000000215",
          inquiryId,
          BACHTAL_COMPANY_ID,
          BACHTAL_USER_ID,
        ],
      );
    } catch (error) {
      abgelehnt = true;
      const message = error instanceof Error ? error.message : "";
      expect(message).toMatch(/nur nach Freigabe/);
      await client.query("ROLLBACK TO SAVEPOINT fassung_geaendert");
    }
    expect(abgelehnt).toBe(true);

    const events = await sql(
      "SELECT id FROM inquiry_events WHERE action = 'sendung_simuliert' AND inquiry_id = $1",
      [inquiryId],
    );
    expect(events.rows).toHaveLength(0);
    const entwurf = await sql<{ reply_draft: string }>(
      "SELECT reply_draft FROM inquiries WHERE id = $1",
      [inquiryId],
    );
    expect(entwurf.rows[0]?.reply_draft).toBe(spaeter);
  });
});

test("der Sendungs-Trigger sperrt die Anfragezeile vor der Prüfung", async () => {
  const definition = await asSuperuser((sql) =>
    sql<{ def: string }>(
      `SELECT pg_get_functiondef(
         'public.inquiry_events_reject_sendung_ohne_freigabe()'::regprocedure
       ) AS def`,
    ),
  );
  expect(definition.rows[0]?.def).toMatch(/FOR UPDATE/);
});

test("Protokoll lehnt fremden Akteur und Bachtal-Anfrage mit Lindenhof-Firma ab", async () => {
  await withRole("authenticated", LINDENHOF_USER_ID, async (sql, client) => {
    const eigene = await sql<{ id: string }>(
      "SELECT id FROM inquiries WHERE company_id = $1",
      [LINDENHOF_COMPANY_ID],
    );
    const eigeneId = eigene.rows[0]?.id;
    expect(eigeneId).toBeTruthy();

    await expectDenied(
      client,
      `INSERT INTO inquiry_events (
         id, inquiry_id, company_id, actor_user_id, action, detail
       ) VALUES ($1, $2, $3, $4, 'entwurf_geaendert', 'fremder Akteur')`,
      [
        "40000000-0000-4000-8000-000000000216",
        eigeneId,
        LINDENHOF_COMPANY_ID,
        BACHTAL_USER_ID,
      ],
    );

    await expectDenied(
      client,
      `INSERT INTO inquiry_events (
         id, inquiry_id, company_id, actor_user_id, action, detail
       ) VALUES ($1, $2, $3, $4, 'entwurf_geaendert', 'fremde Anfrage')`,
      [
        "40000000-0000-4000-8000-000000000217",
        BACHTAL_INQUIRY_IDS[0],
        LINDENHOF_COMPANY_ID,
        LINDENHOF_USER_ID,
      ],
    );
  });
});

test("die Änderungsfunktion ist SECURITY INVOKER und nur für authenticated ausführbar", async () => {
  const meta = await asSuperuser((sql) =>
    sql<{ prosecdef: boolean; proconfig: string[] | null }>(
      `SELECT p.prosecdef, p.proconfig
       FROM pg_proc AS p
       JOIN pg_namespace AS n ON n.oid = p.pronamespace
       WHERE n.nspname = 'public'
         AND p.proname = 'schreibe_anfrage_aenderung'`,
    ),
  );
  expect(meta.rows[0]?.prosecdef).toBe(false);
  expect(meta.rows[0]?.proconfig?.join(" ")).toMatch(/search_path=public/);

  const rechte = await asSuperuser((sql) =>
    sql<{ anon: boolean; authenticated: boolean; oeffentlich: boolean }>(
      `SELECT
         has_function_privilege(
           'anon',
           'public.schreibe_anfrage_aenderung(uuid,uuid,text,text,text,text,uuid)',
           'EXECUTE'
         ) AS anon,
         has_function_privilege(
           'authenticated',
           'public.schreibe_anfrage_aenderung(uuid,uuid,text,text,text,text,uuid)',
           'EXECUTE'
         ) AS authenticated,
         has_function_privilege(
           'public',
           'public.schreibe_anfrage_aenderung(uuid,uuid,text,text,text,text,uuid)',
           'EXECUTE'
         ) AS oeffentlich`,
    ),
  );
  expect(rechte.rows[0]).toEqual({
    anon: false,
    authenticated: true,
    oeffentlich: false,
  });
});

test("Migrationen lassen sich auf bestehendem Schema erneut anwenden", async () => {
  applyMigrations(["--migrations-only"]);
  applyMigrations(["--migrations-only"]);

  await withRole("authenticated", BACHTAL_USER_ID, async (sql) => {
    const inquiries = await sql("SELECT id FROM inquiries");
    expect(inquiries.rows).toHaveLength(5);
  });

  await withRole("authenticated", LINDENHOF_USER_ID, async (sql) => {
    const bachtal = await sql(
      "SELECT id FROM inquiries WHERE company_id = $1",
      [BACHTAL_COMPANY_ID],
    );
    expect(bachtal.rows).toHaveLength(0);
  });
});

const EINGANG_SIGNATUR =
  "public.lege_anfrage_an(uuid,uuid,text,text,text,text,text,text,text,text,text,text,uuid)";

test("die Eingangsfunktion ist SECURITY DEFINER, hat ein festes search_path und ist nur für service_role ausführbar", async () => {
  const meta = await asSuperuser((sql) =>
    sql<{ prosecdef: boolean; proconfig: string[] | null }>(
      `SELECT p.prosecdef, p.proconfig
       FROM pg_proc AS p
       JOIN pg_namespace AS n ON n.oid = p.pronamespace
       WHERE n.nspname = 'public'
         AND p.proname = 'lege_anfrage_an'`,
    ),
  );
  expect(meta.rows).toHaveLength(1);
  expect(meta.rows[0]?.prosecdef).toBe(true);
  expect(meta.rows[0]?.proconfig?.join(" ")).toMatch(/search_path=public/);

  const definition = await asSuperuser((sql) =>
    sql<{ def: string }>(
      "SELECT pg_get_functiondef('public.lege_anfrage_an(uuid,uuid,text,text,text,text,text,text,text,text,text,text,uuid)'::regprocedure) AS def",
    ),
  );
  expect(definition.rows[0]?.def).toMatch(/'neu'/);
  expect(definition.rows[0]?.def).toMatch(/'angelegt'/);
  expect(definition.rows[0]?.def).not.toMatch(/CREATE FUNCTION auth\.uid/i);

  const rechte = await asSuperuser((sql) =>
    sql<{
      anon: boolean;
      authenticated: boolean;
      service_role: boolean;
      oeffentlich: boolean;
    }>(
      `SELECT
         has_function_privilege('anon', $1, 'EXECUTE') AS anon,
         has_function_privilege('authenticated', $1, 'EXECUTE') AS authenticated,
         has_function_privilege('service_role', $1, 'EXECUTE') AS service_role,
         has_function_privilege('public', $1, 'EXECUTE') AS oeffentlich`,
      [EINGANG_SIGNATUR],
    ),
  );
  expect(rechte.rows[0]).toEqual({
    anon: false,
    authenticated: false,
    service_role: true,
    oeffentlich: false,
  });
});

test("eine per Eingangsfunktion angelegte Bachtal-Anfrage ist für Lindenhof nicht lesbar", async () => {
  const inquiryId = "30000000-0000-4000-8000-0000000000e3";
  const eventId = "40000000-0000-4000-8000-0000000000e3";
  const client = new pg.Client(pgClientConfig(databaseUrl()));
  await client.connect();
  try {
    await client.query("BEGIN");
    try {
      await client.query(
        `SELECT public.lege_anfrage_an(
           $1::uuid, $2::uuid,
           $3, $4, $5, $6, $7, $8, $9, $10, $11, $12,
           $13::uuid
         )`,
        [
          inquiryId,
          BACHTAL_COMPANY_ID,
          "telefon",
          "notdienst",
          "hoch",
          "Erika Sommer",
          "erika.sommer@example.com",
          "0301234567",
          "Heizung ausgefallen",
          "Seit gestern Abend ist die Heizung ausgefallen und es gibt kein warmes Wasser. Bitte um den Notdienst.",
          "Notdienst: Heizung ausgefallen.",
          "Entwurf, nicht versendet.",
          eventId,
        ],
      );

      const gespeichert = await client.query<{
        status: string;
        company_id: string;
      }>("SELECT status, company_id FROM inquiries WHERE id = $1", [inquiryId]);
      expect(gespeichert.rows[0]).toEqual({
        status: "neu",
        company_id: BACHTAL_COMPANY_ID,
      });
      const ereignisse = await client.query<{ action: string }>(
        "SELECT action FROM inquiry_events WHERE inquiry_id = $1",
        [inquiryId],
      );
      expect(ereignisse.rows.map((row) => row.action)).toContain("angelegt");

      await client.query("SET LOCAL ROLE authenticated");
      await client.query("SELECT set_config('request.jwt.claim.sub', $1, true)", [
        LINDENHOF_USER_ID,
      ]);
      const fremd = await client.query("SELECT id FROM inquiries WHERE id = $1", [
        inquiryId,
      ]);
      expect(fremd.rows).toEqual([]);

      await client.query("SET LOCAL ROLE authenticated");
      await client.query("SELECT set_config('request.jwt.claim.sub', $1, true)", [
        BACHTAL_USER_ID,
      ]);
      const eigen = await client.query("SELECT id, status FROM inquiries WHERE id = $1", [
        inquiryId,
      ]);
      expect(eigen.rows).toHaveLength(1);

      await client.query("SAVEPOINT ohne_recht");
      await client.query("SET LOCAL ROLE authenticated");
      await client.query("SELECT set_config('request.jwt.claim.sub', $1, true)", [
        BACHTAL_USER_ID,
      ]);
      let abgelehnt = false;
      try {
        await client.query(
          `SELECT public.lege_anfrage_an(
             $1::uuid, $2::uuid,
             'mail', 'wartung', 'niedrig', 'Unberechtigt', 'a@example.com', '030000000',
             'Fremd', 'Das ist ein ausreichend langer Text für den Eingang.',
             'Kurz', 'Entwurf', $3::uuid
           )`,
          [
            "30000000-0000-4000-8000-0000000000e4",
            BACHTAL_COMPANY_ID,
            "40000000-0000-4000-8000-0000000000e4",
          ],
        );
      } catch (error) {
        abgelehnt = true;
        const message = error instanceof Error ? error.message : "";
        expect(message).toMatch(/permission denied/i);
      }
      expect(abgelehnt).toBe(true);
      await client.query("ROLLBACK TO SAVEPOINT ohne_recht");
    } finally {
      await client.query("ROLLBACK");
    }
  } finally {
    await client.end();
  }
});
