/**
 * Richtet die lokale Testdatenbank ein.
 * Frisch: Schema leeren, Rollen, Auth-Stub, Migrationen, Demo-User, Saat.
 * `--migrations-only` spielt Stub und Migrationen erneut ein, ohne Daten zu löschen.
 * Die Verbindung kommt aus DATABASE_URL, lokal sonst postgresql:///bachtal_test.
 * Die URL wird nicht ausgegeben.
 */
import { readdir, readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import pg from "pg";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

function databaseUrl() {
  const configured = process.env.DATABASE_URL?.trim();
  if (process.env.CI && !configured) {
    console.error(
      "In CI fehlt DATABASE_URL. Die RLS-Tests werden nicht übersprungen.",
    );
    process.exit(1);
  }
  return configured || "postgresql:///bachtal_test";
}

function pgClientConfig(connectionString) {
  const socket = connectionString.match(
    /^postgres(?:ql)?:\/\/\/([^/?]+)(?:\?.*)?$/i,
  );
  if (!socket) return { connectionString };
  const database = decodeURIComponent(socket[1]);
  if (!/^[A-Za-z_][A-Za-z0-9_]*$/.test(database)) {
    throw new Error("Der Datenbankname ist ungültig.");
  }
  return {
    host: process.env.PGHOST || "/var/run/postgresql",
    database,
    user: process.env.PGUSER || process.env.USER,
  };
}

function splitConnection(connectionString) {
  const match = connectionString.match(
    /^(postgres(?:ql)?:\/\/.*)\/([^/?]+)(\?.*)?$/i,
  );
  if (!match) {
    throw new Error("DATABASE_URL lässt sich nicht lesen.");
  }
  const database = match[2];
  if (!/^[A-Za-z_][A-Za-z0-9_]*$/.test(database)) {
    throw new Error("Der Datenbankname ist ungültig.");
  }
  return {
    adminUrl: `${match[1]}/postgres${match[3] ?? ""}`,
    database,
  };
}

function splitSql(sql) {
  const statements = [];
  let current = "";
  let i = 0;
  let dollarTag = null;

  while (i < sql.length) {
    if (!dollarTag && sql.startsWith("--", i)) {
      const end = sql.indexOf("\n", i);
      i = end === -1 ? sql.length : end + 1;
      continue;
    }

    if (!dollarTag && sql[i] === "'") {
      current += sql[i];
      i += 1;
      while (i < sql.length) {
        current += sql[i];
        if (sql[i] === "'") {
          if (sql[i + 1] === "'") {
            current += sql[i + 1];
            i += 2;
            continue;
          }
          i += 1;
          break;
        }
        i += 1;
      }
      continue;
    }

    if (sql[i] === "$") {
      const match = /^\$[A-Za-z0-9_]*\$/.exec(sql.slice(i));
      if (match) {
        const tag = match[0];
        if (!dollarTag) dollarTag = tag;
        else if (dollarTag === tag) dollarTag = null;
        current += tag;
        i += tag.length;
        continue;
      }
    }

    if (!dollarTag && sql[i] === ";") {
      const statement = current.trim();
      if (statement) statements.push(statement);
      current = "";
      i += 1;
      continue;
    }

    current += sql[i];
    i += 1;
  }

  const tail = current.trim();
  if (tail) statements.push(tail);
  return statements;
}

async function applyFile(client, relativePath) {
  const absolute = path.join(root, relativePath);
  const sql = await readFile(absolute, "utf8");
  const statements = splitSql(sql);
  for (const statement of statements) {
    try {
      await client.query(statement);
    } catch (error) {
      const message = error instanceof Error ? error.message : "unbekannter Fehler";
      throw new Error(`${relativePath}: ${message}`);
    }
  }
}

async function ensureDatabase(connectionString) {
  const { adminUrl, database } = splitConnection(connectionString);
  const admin = new pg.Client(pgClientConfig(adminUrl));
  await admin.connect();
  try {
    const existing = await admin.query(
      "SELECT 1 FROM pg_database WHERE datname = $1",
      [database],
    );
    if (existing.rowCount === 0) {
      await admin.query(`CREATE DATABASE ${database}`);
    }
  } finally {
    await admin.end();
  }
}

async function ensureRoles(client) {
  // service_role gibt es auf Supabase bereits. Lokal nur anlegen, nie ändern:
  // Rollen gelten für den ganzen Cluster, ein ALTER würde eine bestehende Rolle verbiegen.
  for (const role of ["anon", "authenticated", "service_role"]) {
    const existing = await client.query(
      "SELECT 1 FROM pg_roles WHERE rolname = $1",
      [role],
    );
    if (existing.rowCount === 0) {
      await client.query(`CREATE ROLE ${role} NOLOGIN NOBYPASSRLS`);
    }
  }
}

async function migrationFiles() {
  const directory = path.join(root, "supabase", "migrations");
  const names = (await readdir(directory))
    .filter((name) => name.endsWith(".sql"))
    .sort();
  return names.map((name) => path.join("supabase", "migrations", name));
}

async function main() {
  const migrationsOnly = process.argv.includes("--migrations-only");
  const connectionString = databaseUrl();
  await ensureDatabase(connectionString);

  const client = new pg.Client(pgClientConfig(connectionString));
  await client.connect();
  try {
    await ensureRoles(client);

    if (!migrationsOnly) {
      await client.query("DROP SCHEMA IF EXISTS public CASCADE");
      await client.query("CREATE SCHEMA public");
      await client.query("GRANT ALL ON SCHEMA public TO public");
      await client.query("DROP SCHEMA IF EXISTS auth CASCADE");
    }

    await applyFile(client, "supabase/tests/local-auth-stub.sql");
    for (const file of await migrationFiles()) {
      await applyFile(client, file);
    }

    if (!migrationsOnly) {
      await applyFile(client, "supabase/tests/local-auth-users.sql");
      await applyFile(client, "supabase/seed.sql");
    }
  } finally {
    await client.end();
  }

  console.log(
    migrationsOnly
      ? "Migrationen erneut angewendet."
      : "Testdatenbank ist bereit.",
  );
}

main().catch((error) => {
  const message = error instanceof Error ? error.message : "unbekannter Fehler";
  console.error(`Testdatenbank: ${message}`);
  process.exit(1);
});
