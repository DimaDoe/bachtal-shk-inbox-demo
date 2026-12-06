import { expect, test } from "vitest";
import { validateLoginInput } from "./validate-login";

test("leere Felder ergeben eine verständliche Meldung und gelten als ungültig", () => {
  expect(validateLoginInput("  ", "")).toEqual({
    email: "Bitte eine E-Mail-Adresse eingeben.",
    password: "Bitte ein Passwort eingeben.",
  });
});

test("eine unsinnige E-Mail wird abgelehnt", () => {
  const result = validateLoginInput("keine-adresse", "geheim");
  expect(result?.email).toMatch(/ungültig/);
  expect(result?.password).toBeUndefined();
});

test("vollständige Angaben sind formal gültig", () => {
  expect(
    validateLoginInput(" buero@bachtal-shk.example ", "geheim"),
  ).toBeNull();
});
