/**
 * Schlägt fehl, wenn Env-Dateien oder typische Schlüssel committed würden.
 * Platzhalter in .env.example (YOUR_*, REPLACE_ME, your-anon-key) sind erlaubt.
 * Gibt keine Schlüsselwerte aus, nur Datei, Zeile und Mustername.
 */
import { execSync } from "node:child_process";
import { readFileSync } from "node:fs";
import path from "node:path";

const ROOT = process.cwd();

const SENSITIVE_KEYS = [
  "NEXT_PUBLIC_SUPABASE_ANON_KEY",
  "SUPABASE_SERVICE_ROLE_KEY",
  "INGEST_API_SECRET",
  "SUPABASE_SECRET",
  "AWS_SECRET_ACCESS_KEY",
  "OPENAI_API_KEY",
  "XAI_API_KEY",
  "DATABASE_URL",
];

const SECRET_PATTERNS = [
  {
    name: "private-key",
    re: /-----BEGIN (?:RSA |OPENSSH |EC |DSA )?PRIVATE KEY-----/,
  },
  { name: "aws-access-key", re: /\bAKIA[0-9A-Z]{16}\b/ },
  { name: "github-pat", re: /\bgithub_pat_[A-Za-z0-9_]{20,}\b/ },
  { name: "github-token", re: /\bghp_[A-Za-z0-9]{36}\b/ },
  { name: "slack-token", re: /\bxox[baprs]-[A-Za-z0-9-]{10,}/ },
  { name: "stripe-live", re: /\bsk_live_[A-Za-z0-9]{10,}\b/ },
  { name: "openai-key", re: /\bsk-(?:proj-)?[A-Za-z0-9_-]{20,}\b/ },
  {
    name: "jwt",
    re: /\beyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\b/,
  },
  { name: "supabase-secret", re: /\bsb_secret_[A-Za-z0-9_-]{10,}\b/ },
  { name: "google-api-key", re: /\bAIza[0-9A-Za-z_-]{30,}\b/ },
];

const SKIP_EXTENSIONS = new Set([
  ".png",
  ".jpg",
  ".jpeg",
  ".gif",
  ".webp",
  ".ico",
  ".woff",
  ".woff2",
  ".ttf",
  ".eot",
  ".pdf",
  ".zip",
  ".gz",
]);

const MAX_BYTES = 2_000_000;

function isPlaceholder(value) {
  const trimmed = value.trim().replace(/^['"]|['"]$/g, "");
  if (trimmed === "") return true;
  if (/^YOUR_[A-Z0-9_]+$/.test(trimmed)) return true;
  if (/^https:\/\/YOUR_PROJECT_REF\.supabase\.co\/?$/.test(trimmed)) return true;
  const allowed = new Set([
    "replace_me",
    "your-anon-key",
    "your_anon_key",
    "changeme",
    "placeholder",
    "example",
    "todo",
  ]);
  if (allowed.has(trimmed.toLowerCase())) return true;
  if (/^x{3,}$/i.test(trimmed)) return true;
  if (/^<[^>]+>$/.test(trimmed)) return true;
  // Lokaler Unix-Socket ohne Passwort. Kein Geheimnis, nur der Name der Testdatenbank.
  if (trimmed === "postgresql:///bachtal_test") return true;
  return false;
}

function isForbiddenEnvFile(relPath) {
  const base = path.posix.basename(relPath.replaceAll("\\", "/"));
  if (base === ".env.example") return false;
  return base === ".env" || base.startsWith(".env.");
}

function assignmentViolation(line) {
  const match = line.match(
    new RegExp(
      `^\\s*(?:export\\s+)?(${SENSITIVE_KEYS.join("|")})\\s*=\\s*(.*)$`,
    ),
  );
  if (!match) return false;
  return !isPlaceholder(match[2]);
}

function patternHit(line) {
  for (const pattern of SECRET_PATTERNS) {
    if (pattern.re.test(line)) return pattern.name;
  }
  return null;
}

function listCandidateFiles() {
  try {
    execSync("git rev-parse --is-inside-work-tree", {
      cwd: ROOT,
      stdio: "ignore",
    });
  } catch {
    console.error(
      "Secret-Scan: kein Git-Repository. Bitte im Projektordner `git init` ausführen.",
    );
    process.exit(1);
  }

  const output = execSync("git ls-files -z --cached --others --exclude-standard", {
    cwd: ROOT,
    encoding: "buffer",
  });

  return output
    .toString("utf8")
    .split("\0")
    .map((entry) => entry.trim())
    .filter(Boolean);
}

function scanFile(relPath) {
  const findings = [];
  if (isForbiddenEnvFile(relPath)) {
    findings.push({ file: relPath, line: 0, name: "verbotene-env-datei" });
    return findings;
  }

  const ext = path.posix.extname(relPath.replaceAll("\\", "/")).toLowerCase();
  if (SKIP_EXTENSIONS.has(ext)) return findings;

  const absolute = path.join(ROOT, relPath);
  let buffer;
  try {
    buffer = readFileSync(absolute);
  } catch {
    return findings;
  }
  if (buffer.length > MAX_BYTES || buffer.includes(0)) return findings;

  const text = buffer.toString("utf8");
  const lines = text.split(/\r?\n/);
  for (let index = 0; index < lines.length; index += 1) {
    const line = lines[index];
    const patternName = patternHit(line);
    if (patternName) {
      findings.push({ file: relPath, line: index + 1, name: patternName });
      continue;
    }
    if (assignmentViolation(line)) {
      findings.push({
        file: relPath,
        line: index + 1,
        name: "sensibler-wert-ohne-platzhalter",
      });
    }
  }
  return findings;
}

function assertRules() {
  const allowedLines = [
    "NEXT_PUBLIC_SUPABASE_ANON_KEY=YOUR_SUPABASE_ANON_KEY",
    "NEXT_PUBLIC_SUPABASE_ANON_KEY=your-anon-key",
    "SUPABASE_SERVICE_ROLE_KEY=REPLACE_ME",
    "INGEST_API_SECRET=YOUR_INGEST_API_SECRET",
    "XAI_API_KEY=YOUR_XAI_API_KEY",
    "NEXT_PUBLIC_SUPABASE_URL=https://YOUR_PROJECT_REF.supabase.co",
  ];
  for (const line of allowedLines) {
    if (assignmentViolation(line) || patternHit(line)) {
      console.error("Secret-Scan: Selbsttest erkennt einen Platzhalter fälschlich.");
      process.exit(1);
    }
  }

  if (!assignmentViolation("SUPABASE_SERVICE_ROLE_KEY=not-a-placeholder")) {
    console.error("Secret-Scan: Selbsttest übersieht einen echten Wert.");
    process.exit(1);
  }
  if (!assignmentViolation("XAI_API_KEY=xai-nicht-der-platzhalter")) {
    console.error("Secret-Scan: Selbsttest übersieht einen xAI-Schlüssel.");
    process.exit(1);
  }

  if (assignmentViolation("DATABASE_URL=postgresql:///bachtal_test")) {
    console.error("Secret-Scan: lokale Test-Datenbank wird fälschlich blockiert.");
    process.exit(1);
  }
  if (
    !assignmentViolation(
      "DATABASE_URL=postgresql://user:secret-pass@db.example/app",
    )
  ) {
    console.error("Secret-Scan: Selbsttest übersieht eine Datenbank-URL mit Zugangsdaten.");
    process.exit(1);
  }

  const fakeAws = "AKIA" + "IOSFODNN7EXAMPLE";
  if (patternHit(`token=${fakeAws}`) !== "aws-access-key") {
    console.error("Secret-Scan: Selbsttest übersieht ein Schlüssel-Muster.");
    process.exit(1);
  }

  if (!isForbiddenEnvFile(".env") || !isForbiddenEnvFile("app/.env.local")) {
    console.error("Secret-Scan: Selbsttest übersieht eine Env-Datei.");
    process.exit(1);
  }
  if (isForbiddenEnvFile(".env.example") || isForbiddenEnvFile("docs/.env.example")) {
    console.error("Secret-Scan: Selbsttest blockiert .env.example.");
    process.exit(1);
  }
}

function main() {
  assertRules();
  const files = listCandidateFiles();
  const findings = files.flatMap((file) => scanFile(file));

  if (findings.length > 0) {
    console.error(`Secret-Scan: ${findings.length} Treffer.`);
    for (const finding of findings) {
      const line = finding.line > 0 ? `:${finding.line}` : "";
      console.error(`- ${finding.file}${line} (${finding.name})`);
    }
    process.exit(1);
  }

  console.log(`Secret-Scan: keine Treffer in ${files.length} Dateien.`);
}

main();
