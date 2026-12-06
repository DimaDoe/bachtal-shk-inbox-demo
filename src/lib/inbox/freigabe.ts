import { pruefeEntwurf } from "./entwurf";
import {
  MELDUNG_KEINE_FREIGABE,
  MELDUNG_SCHON_SIMULIERT,
  MELDUNG_STATUS,
} from "./meldungen";
import { statusLabel, type InquiryStatus } from "./modell";

export type ProtokollAktion =
  | "angelegt"
  | "entwurf_geaendert"
  | "freigegeben"
  | "status_geaendert"
  | "sendung_simuliert";

export type ProtokollEintrag = {
  action: ProtokollAktion;
  actorUserId: string;
  detail: string;
};

export type AnfrageZustand = {
  id: string;
  companyId: string;
  status: InquiryStatus;
  replyDraft: string;
  events: ProtokollEintrag[];
};

export type BefehlErgebnis =
  | { ok: true; zustand: AnfrageZustand; eintrag: ProtokollEintrag | null }
  | { ok: false; meldung: string; zustand: AnfrageZustand };

function mitEintrag(
  zustand: AnfrageZustand,
  eintrag: ProtokollEintrag,
  status: InquiryStatus = zustand.status,
): BefehlErgebnis {
  return {
    ok: true,
    eintrag,
    zustand: {
      ...zustand,
      status,
      replyDraft: zustand.replyDraft,
      events: [...zustand.events, eintrag],
    },
  };
}

export function istAktuellFreigegeben(zustand: {
  replyDraft: string;
  events: { action: string; detail: string }[];
}): boolean {
  return zustand.events.some(
    (eintrag) =>
      eintrag.action === "freigegeben" && eintrag.detail === zustand.replyDraft,
  );
}

export function fassungSchonSimuliert(zustand: {
  replyDraft: string;
  events: { action: string; detail: string }[];
}): boolean {
  let letzteSimulation = -1;
  zustand.events.forEach((eintrag, index) => {
    if (eintrag.action === "sendung_simuliert") letzteSimulation = index;
  });
  if (letzteSimulation < 0) return false;

  const danachBearbeitet = zustand.events
    .slice(letzteSimulation + 1)
    .some((eintrag) => eintrag.action === "entwurf_geaendert");
  if (!danachBearbeitet) {
    return zustand.events
      .slice(0, letzteSimulation)
      .some(
        (eintrag) =>
          eintrag.action === "freigegeben" && eintrag.detail === zustand.replyDraft,
      );
  }

  let letzteFreigabe = -1;
  zustand.events.forEach((eintrag, index) => {
    if (eintrag.action === "freigegeben" && eintrag.detail === zustand.replyDraft) {
      letzteFreigabe = index;
    }
  });
  return letzteFreigabe >= 0 && letzteFreigabe < letzteSimulation;
}

function hatEntwurfEreignis(
  events: { action: string; detail: string }[],
  text: string,
): boolean {
  return events.some(
    (eintrag) => eintrag.action === "entwurf_geaendert" && eintrag.detail === text,
  );
}

function hatStatusEreignis(
  events: { action: string; detail: string }[],
  status: InquiryStatus,
): boolean {
  const ziel = `auf ${statusLabel[status]}`;
  return events.some(
    (eintrag) => eintrag.action === "status_geaendert" && eintrag.detail.endsWith(ziel),
  );
}

export function entwurfSpeichern(
  zustand: AnfrageZustand,
  actorUserId: string,
  text: string,
): BefehlErgebnis {
  const geprueft = pruefeEntwurf(text);
  if (!geprueft.ok) {
    return { ok: false, meldung: geprueft.meldung, zustand };
  }
  const eintrag: ProtokollEintrag = {
    action: "entwurf_geaendert",
    actorUserId,
    detail: geprueft.text,
  };
  if (
    geprueft.text === zustand.replyDraft &&
    hatEntwurfEreignis(zustand.events, geprueft.text)
  ) {
    return { ok: true, zustand, eintrag: null };
  }
  return {
    ok: true,
    eintrag,
    zustand: {
      ...zustand,
      replyDraft: geprueft.text,
      events: [...zustand.events, eintrag],
    },
  };
}

export function freigeben(
  zustand: AnfrageZustand,
  actorUserId: string,
): BefehlErgebnis {
  const geprueft = pruefeEntwurf(zustand.replyDraft);
  if (!geprueft.ok) {
    return { ok: false, meldung: geprueft.meldung, zustand };
  }

  return mitEintrag(zustand, {
    action: "freigegeben",
    actorUserId,
    detail: zustand.replyDraft,
  });
}

export function sendungSimulieren(
  zustand: AnfrageZustand,
  actorUserId: string,
): BefehlErgebnis {
  // Nur die freigegebene Fassung des aktuellen Entwurfs darf simuliert werden.
  if (!istAktuellFreigegeben(zustand)) {
    return { ok: false, meldung: MELDUNG_KEINE_FREIGABE, zustand };
  }
  if (fassungSchonSimuliert(zustand)) {
    return { ok: false, meldung: MELDUNG_SCHON_SIMULIERT, zustand };
  }

  return mitEintrag(
    zustand,
    {
      action: "sendung_simuliert",
      actorUserId,
      detail: "Sendung simuliert",
    },
    "erledigt",
  );
}

export function statusSetzen(
  zustand: AnfrageZustand,
  actorUserId: string,
  status: string,
): BefehlErgebnis {
  if (status !== "in_arbeit" && status !== "erledigt") {
    return { ok: false, meldung: MELDUNG_STATUS, zustand };
  }
  const unveraendert = zustand.status === status;
  if (unveraendert && hatStatusEreignis(zustand.events, status)) {
    return { ok: true, zustand, eintrag: null };
  }

  const detail = unveraendert
    ? `Status auf ${statusLabel[status]}`
    : `Status von ${statusLabel[zustand.status]} auf ${statusLabel[status]}`;

  return mitEintrag(
    zustand,
    {
      action: "status_geaendert",
      actorUserId,
      detail,
    },
    status,
  );
}
