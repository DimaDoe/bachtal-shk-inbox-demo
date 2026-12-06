// @vitest-environment node
import { afterEach, beforeEach, expect, test, vi } from "vitest";

const speicherMock = vi.hoisted(() => ({
  speichereAnfrage: vi.fn(),
}));

vi.mock("@/lib/eingang/speichern", async () => {
  const actual = await vi.importActual<typeof import("@/lib/eingang/speichern")>(
    "@/lib/eingang/speichern",
  );
  return {
    ...actual,
    speichereAnfrage: speicherMock.speichereAnfrage,
  };
});

const GEHEIMNIS = "test-only-ingest-secret";
const NOTDIENST =
  "Seit gestern Abend ist die Heizung ausgefallen und es gibt kein warmes Wasser. Bitte um den Notdienst.";
const TEILTREFFER = [
  "In Erwartung Ihrer Antwort bitte ich um einen Rückruf wegen der Anlage.",
  "Das wäre förderlich für die weitere Planung.",
  "Können Sie den Siphon im Bad tauschen?",
];

function body(raw: string) {
  return {
    origin: "formular",
    customer_name: "Erika Sommer",
    customer_email: "erika.sommer@example.com",
    customer_phone: "0301234567",
    subject: "Rückfrage",
    raw_text: raw,
  };
}

beforeEach(() => {
  vi.stubEnv("INGEST_API_SECRET", GEHEIMNIS);
  vi.stubEnv("INGEST_COMPANY_ID", "");
  vi.stubEnv("SUPABASE_SERVICE_ROLE_KEY", "");
  vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "");
  vi.stubEnv("DATABASE_URL", "postgresql:///bachtal_test");
  speicherMock.speichereAnfrage.mockReset();
  speicherMock.speichereAnfrage.mockResolvedValue(undefined);
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

async function post(init: { body?: BodyInit; json?: unknown }): Promise<Response> {
  const { POST } = await import("@/app/api/ingest/route");
  const response = await POST(
    new Request("http://localhost:3000/api/ingest", {
      method: "POST",
      headers: {
        authorization: `Bearer ${GEHEIMNIS}`,
        "content-type": "application/json",
      },
      body: init.body ?? JSON.stringify(init.json),
    }),
  );
  return response;
}

const WARTUNG =
  "Bitte um einen Termin für die jährliche Wartung der bestehenden Gastherme. Es eilt nicht.";
const TEST_SCHLUESSEL = "xai-test-kein-echter-schluessel";

function grokAntwort(inhalt: unknown): Response {
  return new Response(
    JSON.stringify({
      choices: [{ message: { content: JSON.stringify(inhalt) } }],
    }),
    { status: 200, headers: { "content-type": "application/json" } },
  );
}

test("eine gültige Grok-Antwort gibt verarbeiteEingang als Quelle grok weiter", async () => {
  vi.stubEnv("VITEST", "false");
  vi.stubEnv("EINGANG_KI", "xai");
  vi.stubEnv("XAI_API_KEY", TEST_SCHLUESSEL);
  vi.stubEnv("XAI_MODEL", "");
  vi.spyOn(globalThis, "fetch").mockResolvedValue(
    grokAntwort({
      category: "wartung",
      urgency: "niedrig",
      summary: "Jährliche Wartung der Gastherme.",
      reply_draft: "Wir schlagen einen Termin vor.",
      confidence: 0.84,
    }),
  );
  const { verarbeiteEingang } = await import("./verarbeiten");

  const ergebnis = await verarbeiteEingang(body(WARTUNG));

  expect(ergebnis.ok).toBe(true);
  if (!ergebnis.ok) return;
  expect(ergebnis.quelle).toBe("grok");
  expect(ergebnis.category).toBe("wartung");
  expect(ergebnis.urgency).toBe("niedrig");
  expect(ergebnis.hinweis).toMatch(/nicht versendet/);
  expect(ergebnis.hinweis).toMatch(/grok-4\.3|Grok/);
  expect(ergebnis.hinweis).not.toMatch(/stammt von der Attrappe/);
  expect(ergebnis.replyDraft).toMatch(/wurde nicht versendet/);
  expect(ergebnis.summary).not.toContain(TEST_SCHLUESSEL);
  expect(ergebnis.hinweis).not.toContain(TEST_SCHLUESSEL);
  expect(speicherMock.speichereAnfrage).toHaveBeenCalledTimes(1);
  const gespeichert = speicherMock.speichereAnfrage.mock.calls[0]?.[0] as {
    category: string;
    summary: string;
    replyDraft: string;
  };
  expect(gespeichert.category).toBe("wartung");
  expect(gespeichert.summary).not.toContain(TEST_SCHLUESSEL);
  expect(gespeichert.replyDraft).toMatch(/wurde nicht versendet/);
});

test("Teiltreffer legen nichts an", async () => {
  const { verarbeiteEingang } = await import("./verarbeiten");

  for (const text of TEILTREFFER) {
    const ergebnis = await verarbeiteEingang(body(text));
    expect(ergebnis.ok).toBe(false);
    if (ergebnis.ok) return;
    expect(ergebnis.status).toBe(400);
    expect(ergebnis.meldung).toMatch(/nichts angelegt/);
  }

  expect(speicherMock.speichereAnfrage).not.toHaveBeenCalled();
});

test("ein geworfener Speicherfehler wird verständlich beantwortet und nur mit Operation und Code protokolliert", async () => {
  const marker = "marker-speicher-xyz";
  speicherMock.speichereAnfrage.mockRejectedValue(
    Object.assign(new Error(`connect ${marker}`), { code: "ECONNREFUSED" }),
  );
  const log = vi.spyOn(console, "error").mockImplementation(() => {});

  const response = await post({ json: body(NOTDIENST) });
  const json = (await response.json()) as { ok: boolean; fehler: string };

  expect(response.status).toBe(503);
  expect(json.ok).toBe(false);
  expect(json.fehler).toMatch(/nicht gespeichert/);
  expect(json.fehler).toMatch(/nichts angelegt/);
  expect(json.fehler).not.toContain(marker);
  expect(log).toHaveBeenCalledTimes(1);
  expect(log.mock.calls[0]).toHaveLength(2);
  expect(log.mock.calls[0]?.[0]).toBe("eingang");
  expect(log.mock.calls[0]?.[1]).toMatchObject({
    operation: "speichern",
    fehlercode: "ECONNREFUSED",
    firmaId: "10000000-0000-4000-8000-000000000001",
  });
  expect(JSON.stringify(log.mock.calls)).not.toContain(marker);
});

test("ein Programmierfehler wird nicht als Speicherfehler ausgegeben", async () => {
  const marker = "marker-programm-xyz";
  speicherMock.speichereAnfrage.mockRejectedValue(new TypeError(marker));
  const log = vi.spyOn(console, "error").mockImplementation(() => {});

  const response = await post({ json: body(NOTDIENST) });
  const json = (await response.json()) as { ok: boolean; fehler: string };

  expect(response.status).toBe(500);
  expect(json.ok).toBe(false);
  expect(json.fehler).toMatch(/nicht verarbeitet/);
  expect(json.fehler).toMatch(/nichts angelegt/);
  expect(json.fehler).not.toMatch(/nicht gespeichert/);
  expect(json.fehler).not.toContain(marker);
  expect(JSON.stringify(log.mock.calls)).not.toContain(marker);
  expect(log.mock.calls[0]?.[1]).toMatchObject({ operation: "verarbeiten" });
});

test("ungültiges JSON antwortet mit 400 und legt nichts an", async () => {
  const log = vi.spyOn(console, "error").mockImplementation(() => {});

  const response = await post({ body: "{" });
  const json = (await response.json()) as { ok: boolean; fehler: string };

  expect(response.status).toBe(400);
  expect(json.ok).toBe(false);
  expect(json.fehler).toMatch(/ungültig/);
  expect(json.fehler).toMatch(/nichts angelegt/);
  expect(speicherMock.speichereAnfrage).not.toHaveBeenCalled();
  expect(log).not.toHaveBeenCalled();
});

test("ein Lesefehler außer SyntaxError ist kein Formularfehler", async () => {
  const marker = "marker-lesen-xyz";
  const { POST } = await import("@/app/api/ingest/route");
  const request = new Request("http://localhost:3000/api/ingest", {
    method: "POST",
    headers: {
      authorization: `Bearer ${GEHEIMNIS}`,
      "content-type": "application/json",
    },
    body: "{}",
  });
  vi.spyOn(request, "json").mockRejectedValue(new Error(marker));
  const log = vi.spyOn(console, "error").mockImplementation(() => {});

  const response = await POST(request);
  const json = (await response.json()) as { ok: boolean; fehler: string };

  expect(response.status).toBe(500);
  expect(json.fehler).not.toMatch(/ungültig/);
  expect(json.fehler).toMatch(/nichts angelegt/);
  expect(json.fehler).not.toContain(marker);
  expect(speicherMock.speichereAnfrage).not.toHaveBeenCalled();
  expect(JSON.stringify(log.mock.calls)).not.toContain(marker);
  expect(log.mock.calls[0]?.[1]).toMatchObject({ operation: "lesen" });
});

test("ein gesetztes ungültiges INGEST_COMPANY_ID speichert nicht und protokolliert den Rohwert nicht", async () => {
  const roh = "marker-firma-ungueltig";
  vi.stubEnv("INGEST_COMPANY_ID", roh);
  const log = vi.spyOn(console, "error").mockImplementation(() => {});
  const { verarbeiteEingang } = await import("./verarbeiten");

  const ergebnis = await verarbeiteEingang(body(NOTDIENST));

  expect(ergebnis.ok).toBe(false);
  if (ergebnis.ok) return;
  expect(ergebnis.status).toBe(503);
  expect(ergebnis.meldung).toMatch(/nichts angelegt/);
  expect(ergebnis.meldung).not.toContain(roh);
  expect(speicherMock.speichereAnfrage).not.toHaveBeenCalled();
  expect(JSON.stringify(log.mock.calls)).not.toContain(roh);
  expect(log.mock.calls[0]?.[1]).toMatchObject({
    operation: "firma",
    fehlercode: "firma_ungueltig",
    firmaId: "",
  });
});
