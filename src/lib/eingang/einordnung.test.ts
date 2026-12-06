// @vitest-environment node
import { afterEach, expect, test, vi } from "vitest";
import { MELDUNG_KEINE_KATEGORIE } from "./meldungen";

const NOTDIENST =
  "Seit gestern Abend ist die Heizung ausgefallen und es gibt kein warmes Wasser. Bitte um den Notdienst.";
const TAUSCH =
  "Wir möchten unsere alte Gasheizung gegen eine Wärmepumpe tauschen und bitten um ein Angebot für das Reihenhaus.";
const WARTUNG =
  "Bitte um einen Termin für die jährliche Wartung der bestehenden Gastherme. Es eilt nicht.";
const BAFA = "Welche BAFA-Förderung können wir für eine neue Heizung beantragen?";
const REKLAMATION =
  "Ich möchte den Termin verschieben und eine Reklamation zur letzten Reparatur aufgeben.";
const OHNE_KATEGORIE =
  "Bitte um einen Rückruf wegen der Anlage im Keller und eine kurze Einschätzung zum weiteren Vorgehen.";

const TEST_SCHLUESSEL = "xai-test-kein-echter-schluessel";

const beispiele = [
  { name: "Notdienst", text: NOTDIENST, category: "notdienst", urgency: "hoch" },
  { name: "Heizungstausch", text: TAUSCH, category: "heizungstausch", urgency: "mittel" },
  { name: "Wartung", text: WARTUNG, category: "wartung", urgency: "niedrig" },
  { name: "BAFA", text: BAFA, category: "bafa", urgency: "niedrig" },
  { name: "Reklamation", text: REKLAMATION, category: "reklamation", urgency: "mittel" },
] as const;

afterEach(async () => {
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
  const { leereKontingentSpeicher, setzeKontingentSpeicher } = await import("./kontingent");
  setzeKontingentSpeicher(null);
  leereKontingentSpeicher();
});

async function ordne(text: string, customerName = "Erika Sommer") {
  const modul = await import("./einordnung");
  return modul.ordneAnfrageEin({ rawText: text, customerName });
}

for (const beispiel of beispiele) {
  test(`die Attrappe ordnet ${beispiel.name} als ${beispiel.category} mit Dringlichkeit ${beispiel.urgency} ein`, async () => {
    vi.stubEnv("KI_API_KEY", "");
    vi.stubEnv("XAI_API_KEY", "");
    vi.stubEnv("MISTRAL_API_KEY", "");
    const fetchSpy = vi.spyOn(globalThis, "fetch").mockRejectedValue(new Error("kein Netz"));

    const ergebnis = await ordne(beispiel.text);

    expect(fetchSpy).not.toHaveBeenCalled();
    expect(ergebnis.ok).toBe(true);
    if (!ergebnis.ok) return;
    expect(ergebnis.einordnung.category).toBe(beispiel.category);
    expect(ergebnis.einordnung.urgency).toBe(beispiel.urgency);
    expect(ergebnis.einordnung.summary.length).toBeGreaterThan(10);
    expect(ergebnis.einordnung.summary).toMatch(/Attrappe/);
    expect(ergebnis.einordnung.replyDraft.length).toBeGreaterThan(20);
    expect(ergebnis.einordnung.quelle).toBe("attrappe");
    expect(ergebnis.einordnung.replyDraft).toMatch(/Attrappe/);
    expect(ergebnis.einordnung.replyDraft).toMatch(/nicht versendet/);
    expect(ergebnis.einordnung.replyDraft).toMatch(/kein Live-Modell/);
  });
}

test("die Attrappe arbeitet ohne Schlüssel und ohne Netz", async () => {
  vi.stubEnv("KI_API_KEY", "");
  vi.stubEnv("XAI_API_KEY", "");
  vi.stubEnv("MISTRAL_API_KEY", "");
  const fetchSpy = vi.spyOn(globalThis, "fetch").mockRejectedValue(new Error("kein Netz"));

  const ergebnis = await ordne(NOTDIENST);

  expect(fetchSpy).not.toHaveBeenCalled();
  expect(ergebnis.ok).toBe(true);
  if (!ergebnis.ok) return;
  expect(ergebnis.einordnung.quelle).toBe("attrappe");
});

test("unter VITEST=true bleibt ein gesetzter XAI-Schlüssel bei der Attrappe und löst kein fetch aus", async () => {
  vi.stubEnv("VITEST", "true");
  vi.stubEnv("EINGANG_KI", "xai");
  vi.stubEnv("XAI_API_KEY", TEST_SCHLUESSEL);
  const fetchSpy = vi.spyOn(globalThis, "fetch").mockRejectedValue(new Error("kein Netz"));

  const ergebnis = await ordne(WARTUNG);

  expect(fetchSpy).not.toHaveBeenCalled();
  expect(ergebnis.ok).toBe(true);
  if (!ergebnis.ok) return;
  expect(ergebnis.einordnung.quelle).toBe("attrappe");
  expect(ergebnis.einordnung.category).toBe("wartung");
  expect(ergebnis.einordnung.replyDraft).toMatch(/kein Live-Modell/);
  expect(ergebnis.einordnung.summary).toMatch(/Attrappe/);
});

test("ein anderer Schlüsselname als XAI_API_KEY ruft kein Modell auf", async () => {
  vi.stubEnv("VITEST", "false");
  vi.stubEnv("EINGANG_KI", "xai");
  vi.stubEnv("XAI_API_KEY", "");
  vi.stubEnv("KI_API_KEY", TEST_SCHLUESSEL);
  vi.stubEnv("MISTRAL_API_KEY", TEST_SCHLUESSEL);
  const fetchSpy = vi.spyOn(globalThis, "fetch").mockRejectedValue(new Error("kein Netz"));

  const ergebnis = await ordne(WARTUNG);

  expect(fetchSpy).not.toHaveBeenCalled();
  expect(ergebnis.ok).toBe(true);
  if (!ergebnis.ok) return;
  expect(ergebnis.einordnung.quelle).toBe("attrappe");
});

test("ein verständlicher Text ohne erkennbare Kategorie wird nicht falsch fertig eingeordnet", async () => {
  const ergebnis = await ordne(OHNE_KATEGORIE);

  expect(ergebnis.ok).toBe(false);
  if (ergebnis.ok) return;
  expect(ergebnis.meldung).toMatch(/nichts angelegt|nicht einordnen/i);
});

const teiltreffer = [
  "In Erwartung Ihrer Antwort bitte ich um einen Rückruf wegen der Anlage.",
  "Das wäre förderlich für die weitere Planung.",
  "Können Sie den Siphon im Bad tauschen?",
] as const;

for (const text of teiltreffer) {
  test(`Teiltreffer liefern keine Kategorie: ${text}`, async () => {
    const ergebnis = await ordne(text);

    expect(ergebnis.ok).toBe(false);
    if (ergebnis.ok) return;
    expect(ergebnis.meldung).toBe(MELDUNG_KEINE_KATEGORIE);
  });
}

const komposita = [
  "Bitte um einen Termin zur Heizungswartung im Frühjahr.",
  "Jahreswartung der Therme im März.",
  "Die Kesselwartung der Ölheizung steht an.",
] as const;

for (const text of komposita) {
  test(`die Attrappe erkennt das Wartungs-Kompositum: ${text}`, async () => {
    vi.stubEnv("VITEST", "true");
    vi.stubEnv("XAI_API_KEY", TEST_SCHLUESSEL);
    const fetchSpy = vi.spyOn(globalThis, "fetch").mockRejectedValue(new Error("kein Netz"));

    const ergebnis = await ordne(text);

    expect(fetchSpy).not.toHaveBeenCalled();
    expect(ergebnis.ok).toBe(true);
    if (!ergebnis.ok) return;
    expect(ergebnis.einordnung.category).toBe("wartung");
    expect(ergebnis.einordnung.urgency).toBe("niedrig");
    expect(ergebnis.einordnung.quelle).toBe("attrappe");
    expect(ergebnis.einordnung.summary).toMatch(/Attrappe/);
    expect(ergebnis.einordnung.replyDraft).toMatch(/wurde nicht versendet/);
  });
}

function liveUmgebung() {
  vi.stubEnv("VITEST", "false");
  vi.stubEnv("EINGANG_KI", "xai");
  vi.stubEnv("XAI_API_KEY", TEST_SCHLUESSEL);
  vi.stubEnv("XAI_MODEL", "");
  vi.stubEnv("XAI_TIMEOUT_MS", "8000");
}

function grokAntwort(inhalt: unknown, status = 200): Response {
  const content = typeof inhalt === "string" ? inhalt : JSON.stringify(inhalt);
  return new Response(
    JSON.stringify({
      choices: [{ message: { role: "assistant", content } }],
      usage: { prompt_tokens: 12, completion_tokens: 24, total_tokens: 36 },
    }),
    { status, headers: { "content-type": "application/json" } },
  );
}

const gueltigesJson = {
  category: "notdienst",
  urgency: "hoch",
  summary: "Heizung seit gestern kalt, kein warmes Wasser.",
  reply_draft: "Guten Tag Erika Sommer, wir melden uns aus dem Notdienst.",
  confidence: 0.91,
};

function kopfIstTestschluessel(init: RequestInit | undefined): boolean {
  const kopf = new Headers(init?.headers).get("authorization");
  return kopf === `Bearer ${TEST_SCHLUESSEL}`;
}

test("gültiges Structured-JSON von Grok liefert Kategorie, Dringlichkeit, Kurzfassung und Entwurf", async () => {
  liveUmgebung();
  const fetchSpy = vi.spyOn(globalThis, "fetch").mockResolvedValue(grokAntwort(gueltigesJson));

  const ergebnis = await ordne(WARTUNG);

  expect(fetchSpy).toHaveBeenCalledTimes(1);
  const url = String(fetchSpy.mock.calls[0]?.[0]);
  const init = fetchSpy.mock.calls[0]?.[1];
  expect(url).toBe("https://api.x.ai/v1/chat/completions");
  expect(url.includes("us-east") || url.includes("us-west")).toBe(false);
  expect(init?.method).toBe("POST");
  expect(kopfIstTestschluessel(init)).toBe(true);
  const body = JSON.parse(String(init?.body)) as {
    model: string;
    reasoning_effort: string;
    messages: { role: string; content: string }[];
    response_format: {
      type: string;
      json_schema: {
        strict: boolean;
        schema: {
          additionalProperties: boolean;
          required: string[];
          properties: {
            category: { enum: string[] };
            urgency: { enum: string[] };
            summary: { type: string };
            reply_draft: { type: string };
            confidence: { type: string; minimum: number; maximum: number };
          };
        };
      };
    };
  };
  expect(body.model === "grok-4.3").toBe(true);
  expect(body.reasoning_effort).toBe("none");
  expect(body.response_format.type).toBe("json_schema");
  expect(body.response_format.json_schema.strict).toBe(true);
  expect(body.response_format.json_schema.schema.additionalProperties).toBe(false);
  expect(body.response_format.json_schema.schema.required).toEqual(
    expect.arrayContaining(["category", "urgency", "summary", "reply_draft", "confidence"]),
  );
  expect(body.response_format.json_schema.schema.properties.category.enum).toEqual(
    expect.arrayContaining(["notdienst", "heizungstausch", "wartung", "bafa", "reklamation", "keine"]),
  );
  expect(body.response_format.json_schema.schema.properties.urgency.enum).toEqual([
    "hoch",
    "mittel",
    "niedrig",
  ]);
  expect(body.response_format.json_schema.schema.properties.confidence.minimum).toBe(0);
  expect(body.response_format.json_schema.schema.properties.confidence.maximum).toBe(1);
  expect(body.messages.some((message) => message.content.includes(WARTUNG))).toBe(true);
  expect(JSON.stringify(body.messages)).toMatch(/BAFA/);
  expect(JSON.stringify(body.messages)).toMatch(/keine/);
  expect(JSON.stringify(body)).not.toContain(TEST_SCHLUESSEL);

  expect(ergebnis.ok).toBe(true);
  if (!ergebnis.ok) return;
  expect(ergebnis.einordnung.category).toBe("notdienst");
  expect(ergebnis.einordnung.urgency).toBe("hoch");
  expect(ergebnis.einordnung.quelle).toBe("grok");
  expect(ergebnis.einordnung.modell).toBe("grok-4.3");
  expect(ergebnis.einordnung.summary).toMatch(/Grok|grok-4\.3/);
  expect(ergebnis.einordnung.summary).not.toMatch(/Attrappe/);
  expect(ergebnis.einordnung.replyDraft).toMatch(/wurde nicht versendet/);
  expect(ergebnis.einordnung.replyDraft).toMatch(/grok-4\.3|Grok/);
  expect(ergebnis.einordnung.replyDraft).not.toMatch(/kein Live-Modell/);
  expect(ergebnis.einordnung.replyDraft).not.toContain(TEST_SCHLUESSEL);
  expect(ergebnis.einordnung.summary).not.toContain(TEST_SCHLUESSEL);
});

test("XAI_MODEL ersetzt das Standardmodell grok-4.3", async () => {
  liveUmgebung();
  vi.stubEnv("XAI_MODEL", "grok-4.3-test");
  const fetchSpy = vi.spyOn(globalThis, "fetch").mockResolvedValue(
    grokAntwort({ ...gueltigesJson, category: "wartung", urgency: "niedrig", confidence: 0.8 }),
  );

  const ergebnis = await ordne(WARTUNG);

  const init = fetchSpy.mock.calls[0]?.[1];
  const body = JSON.parse(String(init?.body)) as { model: string };
  expect(body.model === "grok-4.3-test").toBe(true);
  expect(ergebnis.ok).toBe(true);
  if (!ergebnis.ok) return;
  expect(ergebnis.einordnung.quelle).toBe("grok");
  expect(ergebnis.einordnung.modell).toBe("grok-4.3-test");
  expect(ergebnis.einordnung.category).toBe("wartung");
});

test("EINGANG_KI=attrappe ruft auch mit Schlüssel und ohne VITEST kein Modell auf", async () => {
  vi.stubEnv("VITEST", "false");
  vi.stubEnv("EINGANG_KI", "attrappe");
  vi.stubEnv("XAI_API_KEY", TEST_SCHLUESSEL);
  const fetchSpy = vi.spyOn(globalThis, "fetch").mockRejectedValue(new Error("kein Netz"));

  const ergebnis = await ordne(WARTUNG);

  expect(fetchSpy).not.toHaveBeenCalled();
  expect(ergebnis.ok).toBe(true);
  if (!ergebnis.ok) return;
  expect(ergebnis.einordnung.quelle).toBe("attrappe");
});

test("der Platzhalter YOUR_XAI_API_KEY löst kein fetch aus", async () => {
  vi.stubEnv("VITEST", "false");
  vi.stubEnv("EINGANG_KI", "xai");
  vi.stubEnv("XAI_API_KEY", "YOUR_XAI_API_KEY");
  const fetchSpy = vi.spyOn(globalThis, "fetch").mockRejectedValue(new Error("kein Netz"));

  const ergebnis = await ordne(NOTDIENST);

  expect(fetchSpy).not.toHaveBeenCalled();
  expect(ergebnis.ok).toBe(true);
  if (!ergebnis.ok) return;
  expect(ergebnis.einordnung.quelle).toBe("attrappe");
  expect(ergebnis.einordnung.category).toBe("notdienst");
});

test("bei Timeout fällt die Einordnung auf die Attrappe zurück", async () => {
  liveUmgebung();
  vi.stubEnv("XAI_TIMEOUT_MS", "40");
  const log = vi.spyOn(console, "error").mockImplementation(() => {});
  const fetchSpy = vi.spyOn(globalThis, "fetch").mockImplementation((_url, init) => {
    return new Promise((_resolve, reject) => {
      const signal = init?.signal;
      const abort = () => {
        const error = new Error("The operation was aborted");
        error.name = "AbortError";
        reject(error);
      };
      if (!signal) {
        abort();
        return;
      }
      if (signal.aborted) {
        abort();
        return;
      }
      signal.addEventListener("abort", abort, { once: true });
    });
  });

  const ergebnis = await ordne(WARTUNG);

  expect(fetchSpy).toHaveBeenCalledTimes(1);
  expect(ergebnis.ok).toBe(true);
  if (!ergebnis.ok) return;
  expect(ergebnis.einordnung.quelle).toBe("attrappe");
  expect(ergebnis.einordnung.category).toBe("wartung");
  expect(ergebnis.einordnung.replyDraft).toMatch(/Attrappe/);
  expect(JSON.stringify(log.mock.calls)).not.toContain(TEST_SCHLUESSEL);
}, 2_000);

test("bei HTTP 5xx fällt die Einordnung auf die Attrappe zurück", async () => {
  liveUmgebung();
  const log = vi.spyOn(console, "error").mockImplementation(() => {});
  const fetchSpy = vi
    .spyOn(globalThis, "fetch")
    .mockResolvedValue(new Response("stoerung", { status: 503 }));

  const ergebnis = await ordne(BAFA);

  expect(fetchSpy).toHaveBeenCalledTimes(1);

  expect(ergebnis.ok).toBe(true);
  if (!ergebnis.ok) return;
  expect(ergebnis.einordnung.quelle).toBe("attrappe");
  expect(ergebnis.einordnung.category).toBe("bafa");
  expect(JSON.stringify(log.mock.calls)).not.toContain(TEST_SCHLUESSEL);
});

test("ungültiges JSON fällt auf die Attrappe zurück", async () => {
  liveUmgebung();
  const fetchSpy = vi.spyOn(globalThis, "fetch").mockResolvedValue(grokAntwort("kein-json {"));

  const ergebnis = await ordne(REKLAMATION);

  expect(fetchSpy).toHaveBeenCalledTimes(1);

  expect(ergebnis.ok).toBe(true);
  if (!ergebnis.ok) return;
  expect(ergebnis.einordnung.quelle).toBe("attrappe");
  expect(ergebnis.einordnung.category).toBe("reklamation");
});

test("confidence 0,2 fällt auf die Attrappe zurück, wenn die Stichwörter greifen", async () => {
  liveUmgebung();
  const fetchSpy = vi.spyOn(globalThis, "fetch").mockResolvedValue(
    grokAntwort({ ...gueltigesJson, category: "wartung", urgency: "niedrig", confidence: 0.2 }),
  );

  const ergebnis = await ordne(WARTUNG);

  expect(fetchSpy).toHaveBeenCalledTimes(1);

  expect(ergebnis.ok).toBe(true);
  if (!ergebnis.ok) return;
  expect(ergebnis.einordnung.quelle).toBe("attrappe");
  expect(ergebnis.einordnung.category).toBe("wartung");
  expect(ergebnis.einordnung.replyDraft).toMatch(/kein Live-Modell/);
});

test("fehlende oder ungenaue confidence fällt auf die Attrappe zurück", async () => {
  liveUmgebung();
  const fetchSpy = vi.spyOn(globalThis, "fetch");
  fetchSpy.mockResolvedValueOnce(
    grokAntwort({
      category: "wartung",
      urgency: "niedrig",
      summary: "Wartung",
      reply_draft: "Entwurf",
    }),
  );

  const ohneZahl = await ordne(WARTUNG);
  expect(fetchSpy).toHaveBeenCalledTimes(1);
  expect(ohneZahl.ok).toBe(true);
  if (!ohneZahl.ok) return;
  expect(ohneZahl.einordnung.quelle).toBe("attrappe");

  fetchSpy.mockResolvedValueOnce(
    grokAntwort({
      category: "wartung",
      urgency: "niedrig",
      summary: "Wartung",
      reply_draft: "Entwurf",
      confidence: "hoch",
    }),
  );
  const ungenau = await ordne(WARTUNG);
  expect(ungenau.ok).toBe(true);
  if (!ungenau.ok) return;
  expect(ungenau.einordnung.quelle).toBe("attrappe");
});

test("confidence 0,6 bleibt beim Live-Modell", async () => {
  liveUmgebung();
  vi.spyOn(globalThis, "fetch").mockResolvedValue(
    grokAntwort({
      ...gueltigesJson,
      category: "wartung",
      urgency: "niedrig",
      summary: "Jährliche Wartung der Gastherme.",
      confidence: 0.6,
    }),
  );

  const ergebnis = await ordne(WARTUNG);

  expect(ergebnis.ok).toBe(true);
  if (!ergebnis.ok) return;
  expect(ergebnis.einordnung.quelle).toBe("grok");
  expect(ergebnis.einordnung.category).toBe("wartung");
  expect(ergebnis.einordnung.urgency).toBe("niedrig");
});

test("category keine oder niedrige Sicherheit ohne Stichwort legt nichts an", async () => {
  liveUmgebung();
  const fetchSpy = vi.spyOn(globalThis, "fetch");
  fetchSpy.mockResolvedValueOnce(
    grokAntwort({
      category: "keine",
      urgency: "niedrig",
      summary: "Nur ein Rückruf.",
      reply_draft: "Entwurf",
      confidence: 0.2,
    }),
  );

  const ergebnis = await ordne(OHNE_KATEGORIE);

  expect(fetchSpy).toHaveBeenCalled();
  expect(ergebnis.ok).toBe(false);
  if (ergebnis.ok) return;
  expect(ergebnis.meldung).toBe(MELDUNG_KEINE_KATEGORIE);
});

test("ein Entwurf ohne Versandhinweis wird um den Satz ergänzt und nennt Grok", async () => {
  liveUmgebung();
  vi.spyOn(globalThis, "fetch").mockResolvedValue(
    grokAntwort({
      ...gueltigesJson,
      summary: "Notdienst wegen kalter Heizung.",
      reply_draft: "Wir melden uns mit einem Terminvorschlag.",
      confidence: 0.88,
    }),
  );

  const ergebnis = await ordne(NOTDIENST);

  expect(ergebnis.ok).toBe(true);
  if (!ergebnis.ok) return;
  expect(ergebnis.einordnung.quelle).toBe("grok");
  expect(ergebnis.einordnung.replyDraft).toMatch(/wurde nicht versendet/);
  expect(ergebnis.einordnung.replyDraft).toMatch(/grok-4\.3/);
  expect(ergebnis.einordnung.summary).toMatch(/grok-4\.3/);
});
