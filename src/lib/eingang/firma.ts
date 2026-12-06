export const BACHTAL_FIRMA_ID = "10000000-0000-4000-8000-000000000001";

const firmaMuster =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export class FirmaUngueltig extends Error {
  readonly fehlercode = "firma_ungueltig";

  constructor() {
    super("Die Firmen-Konfiguration ist ungültig.");
    this.name = "FirmaUngueltig";
  }
}

export function konfigurierteFirmaId(): string {
  const roh = process.env.INGEST_COMPANY_ID;
  if (roh === undefined || roh.trim() === "") return BACHTAL_FIRMA_ID;
  const wert = roh.trim();
  if (firmaMuster.test(wert)) return wert;
  throw new FirmaUngueltig();
}
