// @vitest-environment node
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import type { NeueAnfrage } from "./speichern";

const doppel = vi.hoisted(() => ({
  connect: vi.fn(),
  query: vi.fn(),
  end: vi.fn(),
}));

vi.mock("pg", () => ({
  default: {
    Client: class {
      connect = doppel.connect;
      query = doppel.query;
      end = doppel.end;
    },
  },
}));

const QUERY_MARKER = "marker-query-xyz";
const END_MARKER = "marker-ende-xyz";

const anfrage: NeueAnfrage = {
  id: "30000000-0000-4000-8000-0000000000aa",
  eventId: "30000000-0000-4000-8000-0000000000bb",
  companyId: "10000000-0000-4000-8000-000000000001",
  origin: "formular",
  category: "notdienst",
  urgency: "hoch",
  customerName: "Erika Sommer",
  customerEmail: "erika.sommer@example.com",
  customerPhone: "0301234567",
  subject: "Heizung",
  rawText:
    "Seit gestern Abend ist die Heizung ausgefallen und es gibt kein warmes Wasser. Bitte um den Notdienst.",
  summary: "Notdienst: Heizung ausgefallen.",
  replyDraft: "Entwurf der Attrappe, nicht versendet.",
};

function fehlerText(error: unknown): string {
  if (!(error instanceof Error)) return String(error);
  const extra = error as Error & { code?: unknown; fehlercode?: unknown; cause?: unknown };
  const cause = extra.cause instanceof Error ? extra.cause.message : extra.cause;
  return JSON.stringify({
    name: extra.name,
    message: extra.message,
    stack: extra.stack,
    code: extra.code,
    fehlercode: extra.fehlercode,
    cause,
  });
}

beforeEach(() => {
  vi.stubEnv("DATABASE_URL", "postgresql:///bachtal_test");
  vi.stubEnv("SUPABASE_SERVICE_ROLE_KEY", "");
  vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "");
  doppel.connect.mockReset();
  doppel.query.mockReset();
  doppel.end.mockReset();
  doppel.connect.mockResolvedValue(undefined);
  doppel.query.mockResolvedValue({ rows: [] });
  doppel.end.mockResolvedValue(undefined);
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

test("ein Fehler beim Schließen ersetzt den Query-Fehler nicht und landet ohne Geheimnis im Protokoll", async () => {
  doppel.query.mockRejectedValue(Object.assign(new Error(QUERY_MARKER), { code: "42P01" }));
  doppel.end.mockRejectedValue(
    Object.assign(new Error(`schliessen ${END_MARKER}`), { code: "08006" }),
  );
  const log = vi.spyOn(console, "error").mockImplementation(() => {});
  const { speichereAnfrage } = await import("./speichern");

  let caught: unknown;
  try {
    await speichereAnfrage(anfrage);
  } catch (error) {
    caught = error;
  }

  expect(caught).toBeTruthy();
  const text = fehlerText(caught);
  expect(text).toContain("42P01");
  expect(text).not.toContain(QUERY_MARKER);
  expect(text).not.toContain(END_MARKER);
  const protokoll = JSON.stringify(log.mock.calls);
  expect(protokoll).toContain("verbindung_schliessen");
  expect(protokoll).toContain("08006");
  expect(protokoll).not.toContain(END_MARKER);
  expect(protokoll).not.toContain(QUERY_MARKER);
  expect(doppel.end).toHaveBeenCalled();
});

test("ein Fehler nur beim Schließen macht einen erfolgreichen Schreibvorgang nicht rückgängig", async () => {
  doppel.end.mockRejectedValue(Object.assign(new Error(END_MARKER), { code: "08006" }));
  const log = vi.spyOn(console, "error").mockImplementation(() => {});
  const { speichereAnfrage } = await import("./speichern");

  await expect(speichereAnfrage(anfrage)).resolves.toBeUndefined();

  const protokoll = JSON.stringify(log.mock.calls);
  expect(protokoll).toContain("08006");
  expect(protokoll).not.toContain(END_MARKER);
});
