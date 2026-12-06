import {
  HINWEIS_FREIGEGEBEN,
  HINWEIS_GESPEICHERT,
  HINWEIS_SIMULIERT,
  HINWEIS_STATUS,
  MELDUNG_ENTWURF_LEER,
  MELDUNG_ENTWURF_UNSINN,
  MELDUNG_KEINE_FREIGABE,
  MELDUNG_SCHON_SIMULIERT,
  MELDUNG_NICHT_GEFUNDEN,
  MELDUNG_SPEICHERN,
  MELDUNG_STATUS,
} from "./meldungen";

const hinweise: Record<string, string> = {
  gespeichert: HINWEIS_GESPEICHERT,
  freigegeben: HINWEIS_FREIGEGEBEN,
  simuliert: HINWEIS_SIMULIERT,
  status: HINWEIS_STATUS,
};

const fehler: Record<string, string> = {
  entwurf_leer: MELDUNG_ENTWURF_LEER,
  entwurf_unsinn: MELDUNG_ENTWURF_UNSINN,
  keine_freigabe: MELDUNG_KEINE_FREIGABE,
  schon_simuliert: MELDUNG_SCHON_SIMULIERT,
  nicht_gefunden: MELDUNG_NICHT_GEFUNDEN,
  status: MELDUNG_STATUS,
  speichern: MELDUNG_SPEICHERN,
};

function textAus(tabelle: Record<string, string>, code: string | null | undefined): string | null {
  if (!code) return null;
  return tabelle[code] ?? null;
}

export function textFuerHinweis(code: string | null | undefined): string | null {
  return textAus(hinweise, code);
}

export function textFuerFehler(code: string | null | undefined): string | null {
  return textAus(fehler, code);
}
