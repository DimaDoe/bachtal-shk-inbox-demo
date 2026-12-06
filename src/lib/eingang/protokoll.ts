const SICHERES_FELD = /^[A-Za-z0-9_.:-]{0,80}$/;

const PROGRAMMFEHLER = new Set([
  "EvalError",
  "RangeError",
  "ReferenceError",
  "SyntaxError",
  "TypeError",
  "URIError",
]);

export function istProgrammfehler(error: unknown): boolean {
  return error instanceof Error && PROGRAMMFEHLER.has(error.name);
}

export function sichererFehlercode(error: unknown, fallback: string): string {
  if (typeof error === "object" && error !== null && "code" in error) {
    const code = (error as { code: unknown }).code;
    if (typeof code === "string" && code.length > 0 && SICHERES_FELD.test(code)) return code;
  }
  return fallback;
}

function eng(wert: string, fallback: string): string {
  return SICHERES_FELD.test(wert) ? wert : fallback;
}

export function loggeEingang(eintrag: {
  operation: string;
  anfrageId: string;
  firmaId: string;
  fehlercode: string;
}): void {
  console.error("eingang", {
    operation: eng(eintrag.operation, "unbekannt"),
    anfrageId: eng(eintrag.anfrageId, ""),
    firmaId: eng(eintrag.firmaId, ""),
    fehlercode: eng(eintrag.fehlercode, "unbekannt"),
  });
}
