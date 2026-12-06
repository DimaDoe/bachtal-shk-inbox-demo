// @vitest-environment node
import { expect, test } from "vitest";
import { geheimnisErlaubt } from "./geheimnis";

test("Leerraum um das Ingest-Geheimnis gilt wie der gekürzte Wert", () => {
  expect(geheimnisErlaubt("Bearer test-only-ingest-secret", "  test-only-ingest-secret  ")).toBe(
    true,
  );
});

test("ein Platzhalter bleibt auch mit Leerraum abgewiesen", () => {
  expect(
    geheimnisErlaubt("Bearer YOUR_INGEST_API_SECRET", "  YOUR_INGEST_API_SECRET  "),
  ).toBe(false);
});
