import { expect, test } from "vitest";
import { textFuerFehler, textFuerHinweis } from "./hinweis";

test("Hinweise nach dem Speichern, der Freigabe und der Simulation sind verständlich", () => {
  expect(textFuerHinweis("gespeichert")).toBe("Der Entwurf ist gespeichert.");
  expect(textFuerHinweis("freigegeben")).toBe(
    "Der Entwurf ist freigegeben. Es wurde nichts versendet.",
  );
  expect(textFuerHinweis("simuliert")).toBe(
    "Die Sendung wurde nur simuliert. Es ging keine E-Mail hinaus.",
  );
  expect(textFuerHinweis("status")).toBe("Der Status ist gespeichert.");
  expect(textFuerHinweis(null)).toBeNull();
  expect(() => textFuerHinweis("quatsch")).not.toThrow();
  expect(textFuerHinweis("quatsch")).toBeNull();
});

test("Fehlercodes für Entwurf, Freigabe und fehlende Anfrage bleiben lesbar", () => {
  expect(textFuerFehler("entwurf_leer")).toBe(
    "Bitte einen Antwortentwurf eingeben.",
  );
  expect(textFuerFehler("entwurf_unsinn")).toBe(
    "Der Entwurf ist so nicht verständlich. Bitte einen richtigen Antworttext schreiben.",
  );
  expect(textFuerFehler("keine_freigabe")).toBe(
    "Die Sendung kann nicht simuliert werden, weil der Entwurf noch nicht freigegeben ist. Es wurde nichts versendet.",
  );
  expect(textFuerFehler("schon_simuliert")).toBe(
    "Diese Fassung wurde bereits simuliert. Es wurde nichts versendet.",
  );
  expect(textFuerFehler("nicht_gefunden")).toBe("Anfrage nicht gefunden");
  expect(textFuerFehler("status")).toBe("Dieser Status ist nicht erlaubt.");
  expect(() => textFuerFehler(undefined)).not.toThrow();
  expect(textFuerFehler(undefined)).toBeNull();
  expect(textFuerFehler("kaputt")).toBeNull();
});
