// @vitest-environment node
import { afterEach, expect, test, vi } from "vitest";
import { BACHTAL_FIRMA_ID, konfigurierteFirmaId } from "./firma";

afterEach(() => {
  vi.unstubAllEnvs();
});

test("leeres oder ungesetztes INGEST_COMPANY_ID bleibt Bachtal", () => {
  vi.stubEnv("INGEST_COMPANY_ID", "   ");
  expect(konfigurierteFirmaId()).toBe(BACHTAL_FIRMA_ID);

  delete process.env.INGEST_COMPANY_ID;
  expect(konfigurierteFirmaId()).toBe(BACHTAL_FIRMA_ID);
});

test("eine gültige UUID wird übernommen", () => {
  const id = "10000000-0000-4000-8000-000000000002";
  vi.stubEnv("INGEST_COMPANY_ID", `  ${id}  `);
  expect(konfigurierteFirmaId()).toBe(id);
});

test("ein gesetzter ungültiger Wert fällt nicht auf Bachtal zurück und nennt den Rohwert nicht", () => {
  const roh = "marker-firma-ungueltig";
  vi.stubEnv("INGEST_COMPANY_ID", roh);

  let id = "";
  let geworfen = false;
  try {
    id = konfigurierteFirmaId();
  } catch (error) {
    geworfen = true;
    const text = error instanceof Error ? `${error.name} ${error.message} ${error.stack ?? ""}` : String(error);
    expect(text).not.toContain(roh);
  }

  if (!geworfen) {
    expect(id).not.toBe(BACHTAL_FIRMA_ID);
    expect(id).not.toContain(roh);
  }
});
