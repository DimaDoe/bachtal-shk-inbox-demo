// @vitest-environment node
import { readFileSync } from "node:fs";
import { expect, test } from "vitest";

const MAIL = /nodemailer|@sendgrid\/mail|resend|mailgun|postmark/;

test("pg ist Laufzeitabhängigkeit, die Typen bleiben Entwicklung", () => {
  const paket = JSON.parse(readFileSync("package.json", "utf8")) as {
    dependencies?: Record<string, string>;
    devDependencies?: Record<string, string>;
  };
  const lock = JSON.parse(readFileSync("package-lock.json", "utf8")) as {
    packages: {
      "": {
        dependencies?: Record<string, string>;
        devDependencies?: Record<string, string>;
      };
      "node_modules/pg"?: { dev?: boolean };
    };
  };

  expect(paket.dependencies?.pg).toBeTruthy();
  expect(paket.devDependencies?.pg).toBeUndefined();
  expect(paket.devDependencies?.["@types/pg"]).toBeTruthy();
  expect(lock.packages[""].dependencies?.pg).toBeTruthy();
  expect(lock.packages[""].devDependencies?.pg).toBeUndefined();
  expect(lock.packages["node_modules/pg"]?.dev).not.toBe(true);
});

test("es wird keine Mail-Bibliothek benutzt und der Eingang löst keinen Versand aus", () => {
  const paket = readFileSync("package.json", "utf8");
  expect(paket).not.toMatch(MAIL);

  const dateien = [
    "src/app/api/ingest/route.ts",
    "src/app/actions/eingang.ts",
    "src/lib/eingang/speichern.ts",
    "src/lib/eingang/einordnung.ts",
    "src/lib/eingang/verarbeiten.ts",
    "src/app/anfrage/anfrage-formular.tsx",
  ];
  for (const datei of dateien) {
    const quelle = readFileSync(datei, "utf8");
    expect(quelle, datei).not.toMatch(MAIL);
    expect(quelle, datei).not.toMatch(/\bfetch\s*\(/);
  }
});

test("das Formular im Browser kennt weder Ingest-Geheimnis noch Service-Role", () => {
  const formular = readFileSync("src/app/anfrage/anfrage-formular.tsx", "utf8");
  expect(formular).not.toMatch(
    /INGEST_API_SECRET|SUPABASE_SERVICE_ROLE|NEXT_PUBLIC_INGEST|service_role/,
  );
  expect(formular).not.toMatch(/supabase/i);

  const seite = readFileSync("src/app/anfrage/page.tsx", "utf8");
  expect(seite).not.toMatch(/INGEST_API_SECRET|SUPABASE_SERVICE_ROLE|NEXT_PUBLIC_INGEST/);

  const route = readFileSync("src/app/api/ingest/route.ts", "utf8");
  expect(route).toMatch(/INGEST_API_SECRET/);
  expect(route).not.toMatch(/NEXT_PUBLIC_/);
});

test("der n8n-Workflow schreibt per HTTP an /api/ingest und enthält keine echten Schlüssel", () => {
  const roh = readFileSync("n8n/eingang-einordnung.json", "utf8");
  const workflow = JSON.parse(roh) as { nodes?: { type?: string }[] };
  expect(Array.isArray(workflow.nodes)).toBe(true);

  expect(roh).toMatch(/\/api\/ingest/);
  expect(roh).toMatch(/Authorization/);
  expect(roh).toMatch(/Bearer YOUR_INGEST_API_SECRET/);
  expect(roh).toMatch(/"neverError": true/);
  expect(roh).toMatch(/telefon/);
  expect(roh.toLowerCase()).toMatch(/attrappe/);
  expect(roh).toMatch(/simuliert/);
  expect(roh).not.toMatch(/n8n-nodes-base\.dataTable/);
  expect(roh).not.toMatch(/tnEcfSSihTJGYUYg/);
  expect(roh).not.toMatch(/service_role|SUPABASE_SERVICE_ROLE|nodemailer/i);
  expect(roh).not.toMatch(/api\.x\.ai|api\.mistral\.ai/);
  expect(roh).not.toMatch(/\bsk-[A-Za-z0-9_-]{8,}\b/);
  expect(roh).not.toMatch(/\beyJ[A-Za-z0-9_-]{10,}\./);
  expect(roh).not.toMatch(/10000000-0000-4000-8000-000000000002/);
});

test("fetch für die Einordnung liegt nur im xAI-Client, nicht in Formular oder Route", () => {
  const xai = readFileSync("src/lib/eingang/xai.ts", "utf8");
  expect(xai).not.toMatch(MAIL);
  expect(xai).toMatch(/\bfetch\s*\(/);
  expect(xai).toMatch(/XAI_CHAT_URL/);
  expect(xai).not.toMatch(/console\./);
  expect(xai).not.toMatch(/https:\/\/api\.x\.ai/);

  const anfrage = readFileSync("src/lib/eingang/xai-anfrage.ts", "utf8");
  expect(anfrage).not.toMatch(MAIL);
  expect(anfrage).not.toMatch(/\bfetch\s*\(/);
  expect(anfrage).toMatch(/https:\/\/api\.x\.ai\/v1\/chat\/completions/);
  expect(anfrage).not.toMatch(/us-east-1|us-west-1|api\.x\.ai\/v1\/chat\/completions\/us/);

  const einordnung = readFileSync("src/lib/eingang/einordnung.ts", "utf8");
  expect(einordnung).not.toMatch(/\bfetch\s*\(/);

  const formular = readFileSync("src/app/anfrage/anfrage-formular.tsx", "utf8");
  expect(formular).not.toMatch(/XAI_API_KEY|api\.x\.ai/);
});

test("npm test startet das xAI-Live-Skript nicht", () => {
  const paket = JSON.parse(readFileSync("package.json", "utf8")) as {
    scripts?: { test?: string };
  };
  expect(paket.scripts?.test).toBe("vitest run");
  expect(JSON.stringify(paket.scripts)).not.toMatch(/teste-einordnung-xai/);
});
