import {
  entwurfSpeichern,
  freigeben,
  sendungSimulieren,
  statusSetzen,
  type AnfrageZustand,
  type ProtokollEintrag,
} from "./freigabe";
import {
  MELDUNG_ENTWURF_LEER,
  MELDUNG_KEINE_FREIGABE,
  MELDUNG_NICHT_GEFUNDEN,
  MELDUNG_SCHON_SIMULIERT,
  MELDUNG_SPEICHERN,
  MELDUNG_STATUS,
} from "./meldungen";
import type { InquiryStatus } from "./modell";

export type AktionCode =
  | "entwurf_leer"
  | "entwurf_unsinn"
  | "keine_freigabe"
  | "schon_simuliert"
  | "nicht_gefunden"
  | "status"
  | "speichern";

export type AktionErgebnis =
  | { ok: true }
  | { ok: false; code: AktionCode; meldung: string };

export type AnfrageOperation = "entwurf" | "freigabe" | "status" | "sendung";

export type AnfrageAenderung = {
  operation: AnfrageOperation;
  replyDraft: string | null;
  status: InquiryStatus | null;
  eintrag: ProtokollEintrag | null;
};

export class AktionFehler extends Error {
  readonly code: "speichern" | "keine_freigabe";
  readonly operation: string;
  readonly inquiryId: string;
  readonly errorCode: string;

  constructor(felder: {
    code: "speichern" | "keine_freigabe";
    operation: string;
    inquiryId: string;
    errorCode: string;
  }) {
    super(felder.code);
    this.name = "AktionFehler";
    this.code = felder.code;
    this.operation = felder.operation;
    this.inquiryId = felder.inquiryId;
    this.errorCode = felder.errorCode;
  }
}

export type AnfrageSpeicher = {
  lesen(id: string): Promise<AnfrageZustand | null>;
  aenderungSchreiben(
    id: string,
    companyId: string,
    aenderung: AnfrageAenderung,
  ): Promise<void>;
};

function codeFuerMeldung(meldung: string): AktionCode {
  if (meldung === MELDUNG_ENTWURF_LEER) return "entwurf_leer";
  if (meldung === MELDUNG_KEINE_FREIGABE) return "keine_freigabe";
  if (meldung === MELDUNG_SCHON_SIMULIERT) return "schon_simuliert";
  if (meldung === MELDUNG_STATUS) return "status";
  if (meldung === MELDUNG_NICHT_GEFUNDEN) return "nicht_gefunden";
  return "entwurf_unsinn";
}

function istErwarteterFehler(error: unknown): error is AktionFehler {
  return (
    error instanceof AktionFehler &&
    (error.code === "speichern" || error.code === "keine_freigabe")
  );
}

function fehlerAusAusnahme(error: unknown): AktionErgebnis {
  if (!istErwarteterFehler(error)) throw error;
  console.error("anfrage", {
    operation: error.operation,
    inquiryId: error.inquiryId,
    errorCode: error.errorCode,
  });
  if (error.code === "keine_freigabe") {
    return { ok: false, code: "keine_freigabe", meldung: MELDUNG_KEINE_FREIGABE };
  }
  return { ok: false, code: "speichern", meldung: MELDUNG_SPEICHERN };
}

function istZustand(
  wert: AnfrageZustand | AktionErgebnis,
): wert is AnfrageZustand {
  return !("ok" in wert);
}

async function leseZustand(
  speicher: AnfrageSpeicher,
  inquiryId: string,
): Promise<AnfrageZustand | AktionErgebnis> {
  try {
    const aktuell = await speicher.lesen(inquiryId);
    if (!aktuell) {
      return { ok: false, code: "nicht_gefunden", meldung: MELDUNG_NICHT_GEFUNDEN };
    }
    return aktuell;
  } catch (error) {
    return fehlerAusAusnahme(error);
  }
}

async function schreibeAenderung(
  speicher: AnfrageSpeicher,
  inquiryId: string,
  companyId: string,
  aenderung: AnfrageAenderung,
): Promise<AktionErgebnis | null> {
  if (
    aenderung.replyDraft === null &&
    aenderung.status === null &&
    aenderung.eintrag === null
  ) {
    return null;
  }
  try {
    await speicher.aenderungSchreiben(inquiryId, companyId, aenderung);
    return null;
  } catch (error) {
    return fehlerAusAusnahme(error);
  }
}

function aenderungAus(
  operation: AnfrageOperation,
  aktuell: AnfrageZustand,
  ergebnis: { zustand: AnfrageZustand; eintrag: ProtokollEintrag | null },
): AnfrageAenderung {
  return {
    operation,
    replyDraft:
      ergebnis.zustand.replyDraft !== aktuell.replyDraft
        ? ergebnis.zustand.replyDraft
        : null,
    status: ergebnis.zustand.status !== aktuell.status ? ergebnis.zustand.status : null,
    eintrag: ergebnis.eintrag,
  };
}

export async function entwurfSpeichernAktion(
  speicher: AnfrageSpeicher,
  actorUserId: string,
  inquiryId: string,
  text: string,
): Promise<AktionErgebnis> {
  const gelesen = await leseZustand(speicher, inquiryId);
  if (!istZustand(gelesen)) return gelesen;

  const ergebnis = entwurfSpeichern(gelesen, actorUserId, text);
  if (!ergebnis.ok) {
    return { ok: false, code: codeFuerMeldung(ergebnis.meldung), meldung: ergebnis.meldung };
  }

  const fehler = await schreibeAenderung(
    speicher,
    inquiryId,
    gelesen.companyId,
    aenderungAus("entwurf", gelesen, ergebnis),
  );
  return fehler ?? { ok: true };
}

export async function freigebenAktion(
  speicher: AnfrageSpeicher,
  actorUserId: string,
  inquiryId: string,
): Promise<AktionErgebnis> {
  const gelesen = await leseZustand(speicher, inquiryId);
  if (!istZustand(gelesen)) return gelesen;

  const ergebnis = freigeben(gelesen, actorUserId);
  if (!ergebnis.ok || !ergebnis.eintrag) {
    return {
      ok: false,
      code: codeFuerMeldung(ergebnis.ok ? MELDUNG_SPEICHERN : ergebnis.meldung),
      meldung: ergebnis.ok ? MELDUNG_SPEICHERN : ergebnis.meldung,
    };
  }

  const fehler = await schreibeAenderung(
    speicher,
    inquiryId,
    gelesen.companyId,
    aenderungAus("freigabe", gelesen, ergebnis),
  );
  return fehler ?? { ok: true };
}

export async function sendungSimulierenAktion(
  speicher: AnfrageSpeicher,
  actorUserId: string,
  inquiryId: string,
): Promise<AktionErgebnis> {
  const gelesen = await leseZustand(speicher, inquiryId);
  if (!istZustand(gelesen)) return gelesen;

  const ergebnis = sendungSimulieren(gelesen, actorUserId);
  if (!ergebnis.ok || !ergebnis.eintrag) {
    const meldung = ergebnis.ok ? MELDUNG_KEINE_FREIGABE : ergebnis.meldung;
    return { ok: false, code: codeFuerMeldung(meldung), meldung };
  }

  const fehler = await schreibeAenderung(
    speicher,
    inquiryId,
    gelesen.companyId,
    aenderungAus("sendung", gelesen, ergebnis),
  );
  return fehler ?? { ok: true };
}

export async function statusSetzenAktion(
  speicher: AnfrageSpeicher,
  actorUserId: string,
  inquiryId: string,
  status: string,
): Promise<AktionErgebnis> {
  const gelesen = await leseZustand(speicher, inquiryId);
  if (!istZustand(gelesen)) return gelesen;

  const ergebnis = statusSetzen(gelesen, actorUserId, status);
  if (!ergebnis.ok) {
    return { ok: false, code: "status", meldung: ergebnis.meldung };
  }

  const fehler = await schreibeAenderung(
    speicher,
    inquiryId,
    gelesen.companyId,
    aenderungAus("status", gelesen, ergebnis),
  );
  return fehler ?? { ok: true };
}
