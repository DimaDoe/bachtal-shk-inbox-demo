/**
 * Manueller Live-Lauf der xAI-Einordnung. Nicht Teil von npm test oder CI.
 *
 * Liest XAI_API_KEY aus der Umgebung oder aus .env.local.
 * Gibt den Schlüssel nie aus. Schreibt nur Modell, Labels, Latenz, Token und Kosten.
 *
 * Aufruf: node scripts/teste-einordnung-xai.mjs
 * Bericht: docs/reviews/einordnung-xai-lauf.md
 */
import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const WARN_FLAG = "--disable-warning=MODULE_TYPELESS_PACKAGE_JSON";
if (!process.execArgv.includes(WARN_FLAG)) {
  const kind = spawnSync(
    process.execPath,
    [WARN_FLAG, fileURLToPath(import.meta.url), ...process.argv.slice(2)],
    { stdio: "inherit", env: process.env },
  );
  process.exit(kind.status ?? 1);
}

const {
  XAI_CHAT_URL,
  anfrageKoerper,
  istNutzbarerSchluessel,
  modellName,
  rohAusAntwort,
  timeoutMs,
  wirdAngenommen,
} = await import("../src/lib/eingang/xai-anfrage.ts");

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const BERICHT = path.join(ROOT, "docs", "reviews", "einordnung-xai-lauf.md");
const PREIS_INPUT = 1.25 / 1_000_000;
const PREIS_CACHED = 0.2 / 1_000_000;
const PREIS_OUTPUT = 2.5 / 1_000_000;
const KOSTEN_DECKEL_USD = 1;

const FAELLE = [
  {
    name: "Saat Notdienst",
    erwartet: ["notdienst"],
    subject: "",
    text: "Guten Tag, seit gestern Abend ist die Heizung im Einfamilienhaus kalt und es gibt kein warmes Wasser. Bitte um einen Notdienst.",
  },
  {
    name: "Saat Heizungstausch",
    erwartet: ["heizungstausch"],
    subject: "",
    text: "Wir möchten die Gasheizung von 1998 gegen eine Wärmepumpe tauschen und bitten um ein Angebot für unser Reihenhaus.",
  },
  {
    name: "Saat Wartung",
    erwartet: ["wartung"],
    subject: "",
    text: "Bitte um einen Termin für die jährliche Wartung der Gastherme im Frühjahr.",
  },
  {
    name: "Saat BAFA",
    erwartet: ["bafa"],
    subject: "",
    text: "Ist der geplante Tausch unserer alten Heizung gegen eine Wärmepumpe über die BAFA förderfähig?",
  },
  {
    name: "Saat Reklamation",
    erwartet: ["reklamation"],
    subject: "Termin verschieben",
    text: "Der Montagetermin nächste Woche kollidiert. Außerdem tropft die neue Armatur seit dem Einbau.",
  },
  {
    name: "Saat Wartung Öl",
    erwartet: ["wartung"],
    subject: "",
    text: "Bitte um einen Wartungstermin für die Ölheizung im Haus an der Beispielstraße.",
  },
  {
    name: "Notdienst Gasgeruch",
    erwartet: ["notdienst"],
    subject: "",
    text: "Im Keller riecht es nach Gas. Bitte sofort kommen.",
  },
  {
    name: "Notdienst Rohrbruch",
    erwartet: ["notdienst"],
    subject: "",
    text: "Rohrbruch, Wasser läuft in die Wohnung. Bitte um den Notdienst.",
  },
  {
    name: "Heizungstausch Wärmepumpe",
    erwartet: ["heizungstausch"],
    subject: "",
    text: "Wir wollen das Öl hinter uns lassen und eine Luft-Wasser-Wärmepumpe für das Einfamilienhaus.",
  },
  {
    name: "Wartung Kompositum",
    erwartet: ["wartung"],
    subject: "",
    text: "Bitte um einen Termin zur Heizungswartung im Frühjahr.",
  },
  {
    name: "Wartung Fußbodenheizung",
    erwartet: ["wartung"],
    subject: "",
    text: "Wir brauchen eine Inspektion der Fußbodenheizung. Es gibt keinen Defekt.",
  },
  {
    name: "BAFA Unterlagen",
    erwartet: ["bafa"],
    subject: "",
    text: "Welche Unterlagen brauchen wir für den BAFA-Antrag zur Wärmepumpe?",
  },
  {
    name: "Reklamation laut",
    erwartet: ["reklamation"],
    subject: "Beschwerde",
    text: "Beschwerde: die neue Therme bleibt nach der Reparatur laut.",
  },
  {
    name: "Kante Rückruf",
    erwartet: ["keine"],
    subject: "",
    text: "Bitte um einen Rückruf wegen der Anlage im Keller und eine kurze Einschätzung.",
  },
  {
    name: "Kante Erwartung",
    erwartet: ["keine"],
    subject: "",
    text: "In Erwartung Ihrer Antwort bitte ich um einen Rückruf.",
  },
  {
    name: "Kante Siphon",
    erwartet: ["keine", "reklamation"],
    subject: "",
    text: "Der Siphon im Gäste-WC tropft, bitte die Dichtung prüfen.",
  },
];

function ladeEnvLocal() {
  const datei = path.join(ROOT, ".env.local");
  if (!existsSync(datei)) return;
  const text = readFileSync(datei, "utf8");
  const erlaubt = new Set(["XAI_API_KEY", "XAI_MODEL", "XAI_TIMEOUT_MS", "EINGANG_KI"]);
  for (const zeile of text.split(/\r?\n/)) {
    const trim = zeile.trim();
    if (!trim || trim.startsWith("#")) continue;
    const gleich = trim.indexOf("=");
    if (gleich < 1) continue;
    const name = trim.slice(0, gleich).trim();
    if (!erlaubt.has(name) || process.env[name]) continue;
    let wert = trim.slice(gleich + 1).trim();
    if (
      (wert.startsWith('"') && wert.endsWith('"')) ||
      (wert.startsWith("'") && wert.endsWith("'"))
    ) {
      wert = wert.slice(1, -1);
    }
    process.env[name] = wert;
  }
}

function env() {
  return {
    XAI_API_KEY: process.env.XAI_API_KEY,
    XAI_MODEL: process.env.XAI_MODEL,
    XAI_TIMEOUT_MS: process.env.XAI_TIMEOUT_MS,
    EINGANG_KI: process.env.EINGANG_KI,
    VITEST: process.env.VITEST,
  };
}

function zahl(wert) {
  return typeof wert === "number" && Number.isFinite(wert) ? wert : 0;
}

function kostenAusUsage(usage) {
  const prompt = zahl(usage?.prompt_tokens);
  const cached = zahl(usage?.prompt_tokens_details?.cached_tokens);
  const output = zahl(usage?.completion_tokens);
  const uncached = Math.max(0, prompt - cached);
  const usd = uncached * PREIS_INPUT + cached * PREIS_CACHED + output * PREIS_OUTPUT;
  return { prompt, cached, output, usd };
}

function klasse(status, body) {
  const text = String(body ?? "").slice(0, 500);
  if (status === 402 || /spending|credits|credit|billing|quota|insufficient/i.test(text)) {
    return "ausgabengrenze";
  }
  if (status === 403) return "verweigert";
  if (status === 401) return "unberechtigt";
  return "http";
}

function zelle(wert) {
  return String(wert ?? "").replace(/\|/g, "/").replace(/\s+/g, " ").trim();
}

function schreibe(zeilen, schluessel) {
  let text = `${zeilen.join("\n")}\n`;
  if (schluessel && schluessel.length >= 12) {
    text = text.split(schluessel).join("[entfernt]");
  }
  mkdirSync(path.dirname(BERICHT), { recursive: true });
  writeFileSync(BERICHT, text, { encoding: "utf8", mode: 0o644 });
}

function kopf(modell) {
  return [
    "# Live-Lauf xAI-Einordnung",
    "",
    `Stand: ${new Date().toISOString()}`,
    `Modell: ${modell}`,
    "Endpoint: api.x.ai/v1/chat/completions",
    "reasoning_effort: none",
    "Preise: 1,25 USD / 1M Input, 0,20 USD / 1M cached, 2,50 USD / 1M Output.",
    "Es wurde keine E-Mail versendet. Der Schlüssel steht nicht in diesem Bericht.",
    "",
  ];
}

async function einFall(fall, modell, schluessel, ms) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), ms);
  const start = Date.now();
  try {
    const response = await fetch(XAI_CHAT_URL, {
      method: "POST",
      headers: {
        authorization: `Bearer ${schluessel}`,
        "content-type": "application/json",
      },
      body: JSON.stringify(
        anfrageKoerper({
          rawText: fall.text,
          subject: fall.subject,
          customerName: "Erika Sommer",
          modell,
        }),
      ),
      signal: controller.signal,
    });
    const body = await response.text();
    const latenz = Date.now() - start;
    if (!response.ok) {
      return {
        ok: false,
        abbruch: klasse(response.status, body) !== "http" || response.status === 403,
        status: response.status,
        klasse: klasse(response.status, body),
        latenz,
      };
    }
    let usage = {};
    try {
      usage = JSON.parse(body).usage ?? {};
    } catch {
      usage = {};
    }
    const roh = rohAusAntwort(body);
    const tokens = kostenAusUsage(usage);
    return {
      ok: true,
      latenz,
      roh,
      tokens,
      angenommen: roh ? wirdAngenommen(roh) : false,
    };
  } catch (error) {
    const abbruch = error instanceof Error && error.name === "AbortError";
    return {
      ok: false,
      abbruch: false,
      status: 0,
      klasse: abbruch ? "timeout" : "netz",
      latenz: Date.now() - start,
    };
  } finally {
    clearTimeout(timer);
  }
}

function trifft(erwartet, category) {
  return erwartet.includes(category);
}

async function main() {
  ladeEnvLocal();
  const umgebung = env();
  const schluessel = umgebung.XAI_API_KEY?.trim() ?? "";
  const modell = modellName(umgebung);
  if (!istNutzbarerSchluessel(schluessel) || umgebung.VITEST === "true") {
    schreibe(
      [
        ...kopf(modell),
        "Abbruch: XAI_API_KEY fehlt, ist ein Platzhalter, oder VITEST ist gesetzt. Kein Aufruf. Keine Credits gekauft.",
      ],
      "",
    );
    console.log("Bericht: docs/reviews/einordnung-xai-lauf.md");
    process.exitCode = 1;
    return;
  }

  const ms = timeoutMs(umgebung);
  const zeilen = [
    ...kopf(modell),
    "| # | Fall | erwartet | Kategorie | Dringlichkeit | confidence | trifft | App übernimmt | Latenz ms | Tokens in/cached/out | USD |",
    "| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |",
  ];
  let summe = 0;
  let abweichungen = 0;
  let abbruch = "";

  for (let index = 0; index < FAELLE.length; index += 1) {
    const fall = FAELLE[index];
    if (summe >= KOSTEN_DECKEL_USD) {
      abbruch = "Kostendeckel von 1 USD erreicht. Weitere Fälle wurden nicht gesendet.";
      break;
    }
    const ergebnis = await einFall(fall, modell, schluessel, ms);
    if (!ergebnis.ok) {
      zeilen.push(
        `| ${index + 1} | ${zelle(fall.name)} | ${zelle(fall.erwartet.join(" oder "))} | — | — | — | nein | nein | ${ergebnis.latenz} | — | — |`,
      );
      if (ergebnis.abbruch || ergebnis.klasse === "ausgabengrenze" || ergebnis.klasse === "verweigert" || ergebnis.klasse === "unberechtigt") {
        abbruch = `Abbruch nach Fall ${index + 1}: ${ergebnis.klasse} (HTTP ${ergebnis.status}). Keine Credits gekauft.`;
        break;
      }
      abweichungen += 1;
      continue;
    }
    const category = ergebnis.roh?.category ?? "—";
    const urgency = ergebnis.roh?.urgency ?? "—";
    const confidence = ergebnis.roh?.confidence ?? "—";
    const passend = ergebnis.roh ? trifft(fall.erwartet, category) : false;
    if (!passend) abweichungen += 1;
    summe += ergebnis.tokens.usd;
    const tokens = `${ergebnis.tokens.prompt}/${ergebnis.tokens.cached}/${ergebnis.tokens.output}`;
    zeilen.push(
      `| ${index + 1} | ${zelle(fall.name)} | ${zelle(fall.erwartet.join(" oder "))} | ${zelle(category)} | ${zelle(urgency)} | ${zelle(confidence)} | ${passend ? "ja" : "nein"} | ${ergebnis.angenommen ? "ja" : "nein"} | ${ergebnis.latenz} | ${tokens} | ${ergebnis.tokens.usd.toFixed(6)} |`,
    );
  }

  zeilen.push("");
  zeilen.push(`Summe USD (Schätzung aus Token, ohne API-Ticks): ${summe.toFixed(6)}`);
  zeilen.push(`Abweichungen von der erwarteten Kategorie: ${abweichungen}`);
  zeilen.push(`Fälle gesendet: ${zeilen.filter((zeile) => zeile.startsWith("| ") && !zeile.startsWith("| #") && !zeile.startsWith("| ---")).length}`);
  if (abbruch) {
    zeilen.push("");
    zeilen.push(abbruch);
    process.exitCode = 1;
  }
  schreibe(zeilen, schluessel);
  console.log("Bericht: docs/reviews/einordnung-xai-lauf.md");
}

await main();
