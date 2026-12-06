import { expect, test, vi } from "vitest";
import {
  AktionFehler,
  entwurfSpeichernAktion,
  freigebenAktion,
  sendungSimulierenAktion,
  statusSetzenAktion,
  type AnfrageAenderung,
  type AnfrageSpeicher,
} from "./aktionen";
import type { AnfrageZustand } from "./freigabe";
import { MELDUNG_SCHON_SIMULIERT, MELDUNG_SPEICHERN } from "./meldungen";

const AKTOR = "20000000-0000-4000-8000-000000000001";
const ENTWURF =
  "Guten Tag Frau Sommer, wir haben Ihre Störung aufgenommen und melden uns mit einem Termin aus dem Notdienst. Diese Nachricht ist nur ein Entwurf und wurde nicht versendet.";
const NEU = "Guten Tag Frau Sommer, wir kommen am Dienstag vorbei.";

function basis(): AnfrageZustand {
  return {
    id: "30000000-0000-4000-8000-000000000001",
    companyId: "10000000-0000-4000-8000-000000000001",
    status: "neu",
    replyDraft: ENTWURF,
    events: [
      {
        action: "angelegt",
        actorUserId: AKTOR,
        detail: "",
      },
    ],
  };
}

function speicherMit(
  start: AnfrageZustand,
  steuerung: {
    beiAenderung?: (aenderung: AnfrageAenderung, anwenden: () => void) => void;
    ereignisEinmalVergessen?: boolean;
    lesen?: () => Promise<AnfrageZustand | null>;
  } = {},
): AnfrageSpeicher {
  let aktuell: AnfrageZustand | null = structuredClone(start);
  let ereignisVergessen = steuerung.ereignisEinmalVergessen === true;
  return {
    async lesen(id) {
      if (steuerung.lesen) return steuerung.lesen();
      if (!aktuell || aktuell.id !== id) return null;
      return structuredClone(aktuell);
    },
    async aenderungSchreiben(id, companyId, aenderung) {
      if (!aktuell || aktuell.id !== id || aktuell.companyId !== companyId) {
        throw new AktionFehler({
          code: "speichern",
          operation: aenderung.operation,
          inquiryId: id,
          errorCode: "P0002",
        });
      }
      const anwenden = () => {
        if (!aktuell || aktuell.id !== id) return;
        const text = aenderung.replyDraft ?? aktuell.replyDraft;
        const status = aenderung.status ?? aktuell.status;
        const events = aenderung.eintrag
          ? [...aktuell.events, aenderung.eintrag]
          : aktuell.events;
        aktuell = { ...aktuell, replyDraft: text, status, events };
      };
      if (ereignisVergessen && aenderung.eintrag) {
        ereignisVergessen = false;
        aktuell = {
          ...aktuell,
          replyDraft: aenderung.replyDraft ?? aktuell.replyDraft,
          status: aenderung.status ?? aktuell.status,
        };
        throw new AktionFehler({
          code: "speichern",
          operation: aenderung.operation,
          inquiryId: id,
          errorCode: "08006",
        });
      }
      if (steuerung.beiAenderung) {
        steuerung.beiAenderung(aenderung, anwenden);
        return;
      }
      anwenden();
    },
  };
}

test("Speichern des Entwurfs über die Aktion ändert den gespeicherten Text", async () => {
  const speicher = speicherMit(basis());
  const ergebnis = await entwurfSpeichernAktion(
    speicher,
    AKTOR,
    basis().id,
    `  ${NEU}  `,
  );

  expect(ergebnis).toEqual({ ok: true });
  const gespeichert = await speicher.lesen(basis().id);
  expect(gespeichert?.replyDraft).toBe(NEU);
  expect(gespeichert?.events.at(-1)).toEqual({
    action: "entwurf_geaendert",
    actorUserId: AKTOR,
    detail: NEU,
  });
});

test("leeres Speichern über die Aktion wird abgelehnt und schreibt nichts", async () => {
  const speicher = speicherMit(basis());
  const ergebnis = await entwurfSpeichernAktion(speicher, AKTOR, basis().id, "   ");

  expect(ergebnis).toEqual({
    ok: false,
    code: "entwurf_leer",
    meldung: "Bitte einen Antwortentwurf eingeben.",
  });
  expect(await speicher.lesen(basis().id)).toEqual(basis());
});

test("unsinniges Speichern über die Aktion wird abgelehnt und stürzt nicht ab", async () => {
  const speicher = speicherMit(basis());
  const ergebnis = await entwurfSpeichernAktion(speicher, AKTOR, basis().id, "asdf");

  expect(ergebnis).toEqual({
    ok: false,
    code: "entwurf_unsinn",
    meldung:
      "Der Entwurf ist so nicht verständlich. Bitte einen richtigen Antworttext schreiben.",
  });
  expect(await speicher.lesen(basis().id)).toEqual(basis());
});

test("Freigabe über die Aktion schreibt Akteur und Entwurfsfassung ins Protokoll", async () => {
  const speicher = speicherMit(basis());
  const ergebnis = await freigebenAktion(speicher, AKTOR, basis().id);

  expect(ergebnis).toEqual({ ok: true });
  const gespeichert = await speicher.lesen(basis().id);
  expect(gespeichert?.events.at(-1)).toEqual({
    action: "freigegeben",
    actorUserId: AKTOR,
    detail: ENTWURF,
  });
  expect(gespeichert?.status).toBe("neu");
});

test("Sendung simulieren ohne Freigabe schreibt über die Aktion nichts und sendet nichts", async () => {
  const fetchSpy = vi.spyOn(globalThis, "fetch");
  const speicher = speicherMit(basis());
  const ergebnis = await sendungSimulierenAktion(speicher, AKTOR, basis().id);

  expect(ergebnis).toEqual({
    ok: false,
    code: "keine_freigabe",
    meldung:
      "Die Sendung kann nicht simuliert werden, weil der Entwurf noch nicht freigegeben ist. Es wurde nichts versendet.",
  });
  expect(await speicher.lesen(basis().id)).toEqual(basis());
  expect(fetchSpy).not.toHaveBeenCalled();
  fetchSpy.mockRestore();
});

test("nach erlaubter Simulation stehen Status erledigt und Sendung simuliert im Speicher, ohne Netz", async () => {
  const fetchSpy = vi.spyOn(globalThis, "fetch");
  const speicher = speicherMit(basis());

  expect(await freigebenAktion(speicher, AKTOR, basis().id)).toEqual({ ok: true });
  expect(await sendungSimulierenAktion(speicher, AKTOR, basis().id)).toEqual({
    ok: true,
  });

  const gespeichert = await speicher.lesen(basis().id);
  expect(gespeichert?.status).toBe("erledigt");
  expect(gespeichert?.events.at(-1)).toEqual({
    action: "sendung_simuliert",
    actorUserId: AKTOR,
    detail: "Sendung simuliert",
  });
  expect(fetchSpy).not.toHaveBeenCalled();
  fetchSpy.mockRestore();
});

test("eine fremde oder fehlende Anfrage wird nicht verändert", async () => {
  const speicher = speicherMit(basis());
  const ergebnis = await freigebenAktion(
    speicher,
    AKTOR,
    "30000000-0000-4000-8000-000000000099",
  );

  expect(ergebnis).toEqual({
    ok: false,
    code: "nicht_gefunden",
    meldung: "Anfrage nicht gefunden",
  });
  expect(await speicher.lesen(basis().id)).toEqual(basis());
});

test("Entwurf und Protokoll gehen in einen Schreibaufruf", async () => {
  const aufrufe: AnfrageAenderung[] = [];
  const speicher = speicherMit(basis(), {
    beiAenderung(aenderung, anwenden) {
      aufrufe.push(aenderung);
      anwenden();
    },
  });

  expect(await entwurfSpeichernAktion(speicher, AKTOR, basis().id, NEU)).toEqual({
    ok: true,
  });
  expect(aufrufe).toEqual([
    {
      operation: "entwurf",
      replyDraft: NEU,
      status: null,
      eintrag: {
        action: "entwurf_geaendert",
        actorUserId: AKTOR,
        detail: NEU,
      },
    },
  ]);
});

test("Status und Protokoll gehen in einen Schreibaufruf", async () => {
  const aufrufe: AnfrageAenderung[] = [];
  const speicher = speicherMit(basis(), {
    beiAenderung(aenderung, anwenden) {
      aufrufe.push(aenderung);
      anwenden();
    },
  });

  expect(
    await statusSetzenAktion(speicher, AKTOR, basis().id, "in_arbeit"),
  ).toEqual({ ok: true });
  expect(aufrufe).toHaveLength(1);
  expect(aufrufe[0]?.operation).toBe("status");
  expect(aufrufe[0]?.replyDraft).toBeNull();
  expect(aufrufe[0]?.status).toBe("in_arbeit");
  expect(aufrufe[0]?.eintrag?.action).toBe("status_geaendert");
});

test("Simulation schreibt Protokoll und Status in einem Aufruf", async () => {
  const aufrufe: AnfrageAenderung[] = [];
  const speicher = speicherMit(basis(), {
    beiAenderung(aenderung, anwenden) {
      aufrufe.push(aenderung);
      anwenden();
    },
  });

  expect(await freigebenAktion(speicher, AKTOR, basis().id)).toEqual({ ok: true });
  expect(await sendungSimulierenAktion(speicher, AKTOR, basis().id)).toEqual({
    ok: true,
  });
  expect(aufrufe.at(-1)).toMatchObject({
    operation: "sendung",
    replyDraft: null,
    status: "erledigt",
    eintrag: {
      action: "sendung_simuliert",
      actorUserId: AKTOR,
      detail: "Sendung simuliert",
    },
  });
});

test("schlägt die atomare Änderung fehl, bleibt der vorige Stand stehen", async () => {
  let fehler = true;
  const speicher = speicherMit(basis(), {
    beiAenderung(_aenderung, anwenden) {
      if (fehler) {
        fehler = false;
        throw new AktionFehler({
          code: "speichern",
          operation: "entwurf",
          inquiryId: basis().id,
          errorCode: "40001",
        });
      }
      anwenden();
    },
  });

  expect(await entwurfSpeichernAktion(speicher, AKTOR, basis().id, NEU)).toEqual({
    ok: false,
    code: "speichern",
    meldung: MELDUNG_SPEICHERN,
  });
  expect(await speicher.lesen(basis().id)).toEqual(basis());

  expect(await entwurfSpeichernAktion(speicher, AKTOR, basis().id, NEU)).toEqual({
    ok: true,
  });
  const gespeichert = await speicher.lesen(basis().id);
  expect(gespeichert?.replyDraft).toBe(NEU);
  expect(gespeichert?.events.at(-1)?.action).toBe("entwurf_geaendert");
});

test("schlägt der Ereignisteil beim ersten Entwurf fehl, liefert der zweite Aufruf nicht ok ohne Event", async () => {
  const protokoll = vi.spyOn(console, "error").mockImplementation(() => {});
  const speicher = speicherMit(basis(), { ereignisEinmalVergessen: true });

  expect(await entwurfSpeichernAktion(speicher, AKTOR, basis().id, NEU)).toEqual({
    ok: false,
    code: "speichern",
    meldung: MELDUNG_SPEICHERN,
  });
  expect(await speicher.lesen(basis().id)).toMatchObject({
    replyDraft: NEU,
    events: basis().events,
  });

  expect(await entwurfSpeichernAktion(speicher, AKTOR, basis().id, NEU)).toEqual({
    ok: true,
  });
  const gespeichert = await speicher.lesen(basis().id);
  expect(gespeichert?.events).toContainEqual({
    action: "entwurf_geaendert",
    actorUserId: AKTOR,
    detail: NEU,
  });
  expect(JSON.stringify(protokoll.mock.calls)).toContain(basis().id);
  expect(JSON.stringify(protokoll.mock.calls)).toContain("entwurf");
  expect(JSON.stringify(protokoll.mock.calls)).toContain("08006");
  expect(JSON.stringify(protokoll.mock.calls)).not.toContain(NEU);
  protokoll.mockRestore();
});

test("schlägt der Ereignisteil beim ersten Status fehl, liefert der zweite Aufruf nicht ok ohne Event", async () => {
  const speicher = speicherMit(basis(), { ereignisEinmalVergessen: true });

  expect(await statusSetzenAktion(speicher, AKTOR, basis().id, "in_arbeit")).toEqual({
    ok: false,
    code: "speichern",
    meldung: MELDUNG_SPEICHERN,
  });
  expect(await statusSetzenAktion(speicher, AKTOR, basis().id, "in_arbeit")).toEqual({
    ok: true,
  });
  const gespeichert = await speicher.lesen(basis().id);
  expect(gespeichert?.status).toBe("in_arbeit");
  expect(gespeichert?.events.some((eintrag) => eintrag.action === "status_geaendert")).toBe(
    true,
  );
});

test("ein Lesefehler wird zur Speicher-Meldung und wirft nicht", async () => {
  const speicher = speicherMit(basis(), {
    async lesen() {
      throw new AktionFehler({
        code: "speichern",
        operation: "lesen",
        inquiryId: basis().id,
        errorCode: "08006",
      });
    },
  });

  expect(await entwurfSpeichernAktion(speicher, AKTOR, basis().id, NEU)).toEqual({
    ok: false,
    code: "speichern",
    meldung: MELDUNG_SPEICHERN,
  });
  expect(await freigebenAktion(speicher, AKTOR, basis().id)).toEqual({
    ok: false,
    code: "speichern",
    meldung: MELDUNG_SPEICHERN,
  });
  expect(await sendungSimulierenAktion(speicher, AKTOR, basis().id)).toEqual({
    ok: false,
    code: "speichern",
    meldung: MELDUNG_SPEICHERN,
  });
  expect(await statusSetzenAktion(speicher, AKTOR, basis().id, "erledigt")).toEqual({
    ok: false,
    code: "speichern",
    meldung: MELDUNG_SPEICHERN,
  });
});

test("ein Programmierfehler beim Lesen oder Schreiben wird nicht verschluckt", async () => {
  const lesenKaputt = speicherMit(basis(), {
    async lesen() {
      throw new TypeError("kaputte Annahme");
    },
  });
  await expect(
    entwurfSpeichernAktion(lesenKaputt, AKTOR, basis().id, NEU),
  ).rejects.toBeInstanceOf(TypeError);

  const schreibenKaputt = speicherMit(basis(), {
    beiAenderung() {
      throw new TypeError("kaputte Schreibannahme");
    },
  });
  await expect(
    statusSetzenAktion(schreibenKaputt, AKTOR, basis().id, "in_arbeit"),
  ).rejects.toBeInstanceOf(TypeError);
});

test("eine vom Trigger abgelehnte Simulation wird keine_freigabe und nicht speichern", async () => {
  const protokoll = vi.spyOn(console, "error").mockImplementation(() => {});
  const frei = basis();
  frei.events = [
    ...frei.events,
    { action: "freigegeben", actorUserId: AKTOR, detail: ENTWURF },
  ];
  const speicher = speicherMit(frei, {
    beiAenderung() {
      throw new AktionFehler({
        code: "keine_freigabe",
        operation: "sendung",
        inquiryId: basis().id,
        errorCode: "23514",
      });
    },
  });

  const ergebnis = await sendungSimulierenAktion(speicher, AKTOR, basis().id);
  expect(ergebnis).toEqual({
    ok: false,
    code: "keine_freigabe",
    meldung:
      "Die Sendung kann nicht simuliert werden, weil der Entwurf noch nicht freigegeben ist. Es wurde nichts versendet.",
  });
  expect(protokoll).toHaveBeenCalledWith("anfrage", {
    operation: "sendung",
    inquiryId: basis().id,
    errorCode: "23514",
  });
  expect(JSON.stringify(protokoll.mock.calls)).not.toContain(ENTWURF);
  protokoll.mockRestore();
  expect(await speicher.lesen(basis().id)).toEqual(frei);
});

test("eine zweite Simulation derselben Fassung schreibt über die Aktion nichts", async () => {
  const speicher = speicherMit(basis());
  expect(await freigebenAktion(speicher, AKTOR, basis().id)).toEqual({ ok: true });
  expect(await sendungSimulierenAktion(speicher, AKTOR, basis().id)).toEqual({
    ok: true,
  });
  const nachErster = await speicher.lesen(basis().id);

  expect(await sendungSimulierenAktion(speicher, AKTOR, basis().id)).toEqual({
    ok: false,
    code: "schon_simuliert",
    meldung: MELDUNG_SCHON_SIMULIERT,
  });
  expect(await speicher.lesen(basis().id)).toEqual(nachErster);
});

test("Statuswechsel über die Aktion protokolliert alten und neuen Status", async () => {
  const speicher = speicherMit(basis());
  const ergebnis = await statusSetzenAktion(
    speicher,
    AKTOR,
    basis().id,
    "in_arbeit",
  );

  expect(ergebnis).toEqual({ ok: true });
  const gespeichert = await speicher.lesen(basis().id);
  expect(gespeichert?.status).toBe("in_arbeit");
  expect(gespeichert?.events.at(-1)).toEqual({
    action: "status_geaendert",
    actorUserId: AKTOR,
    detail: "Status von Neu auf In Arbeit",
  });
});
