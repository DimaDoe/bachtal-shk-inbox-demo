import { readFileSync } from "node:fs";
import { expect, test } from "vitest";
import {
  freigeben,
  istAktuellFreigegeben,
  sendungSimulieren,
  statusSetzen,
  entwurfSpeichern,
  type AnfrageZustand,
} from "./freigabe";

const AKTOR = "20000000-0000-4000-8000-000000000001";
const ENTWURF =
  "Guten Tag Frau Sommer, wir haben Ihre Störung aufgenommen und melden uns mit einem Termin aus dem Notdienst. Diese Nachricht ist nur ein Entwurf und wurde nicht versendet.";
const ANDERER =
  "Guten Tag Frau Sommer, wir kommen am Dienstag vorbei und schauen uns die Heizung an.";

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

test("Freigabe erzeugt ein Event freigegeben mit Akteur und gespeicherter Entwurfsfassung", () => {
  const ergebnis = freigeben(basis(), AKTOR);

  expect(ergebnis.ok).toBe(true);
  if (!ergebnis.ok || !ergebnis.eintrag) return;

  expect(ergebnis.eintrag).toEqual({
    action: "freigegeben",
    actorUserId: AKTOR,
    detail: ENTWURF,
  });
  expect(ergebnis.zustand.replyDraft).toBe(ENTWURF);
  expect(ergebnis.zustand.status).toBe("neu");
  expect(ergebnis.zustand.events.at(-1)).toEqual(ergebnis.eintrag);
  expect(istAktuellFreigegeben(ergebnis.zustand)).toBe(true);
});

test("Sendung simulieren ohne vorherige Freigabe wird abgelehnt und nichts wird gesendet", () => {
  const vorher = basis();
  expect(() => sendungSimulieren(vorher, AKTOR)).not.toThrow();

  const ergebnis = sendungSimulieren(vorher, AKTOR);

  expect(ergebnis.ok).toBe(false);
  if (ergebnis.ok) return;
  expect(ergebnis.meldung).toBe(
    "Die Sendung kann nicht simuliert werden, weil der Entwurf noch nicht freigegeben ist. Es wurde nichts versendet.",
  );
  expect(ergebnis.zustand).toEqual(vorher);
  expect(
    ergebnis.zustand.events.some((eintrag) => eintrag.action === "sendung_simuliert"),
  ).toBe(false);
  expect(istAktuellFreigegeben(ergebnis.zustand)).toBe(false);
});

test("nach der Freigabe setzt die Simulation den Status auf erledigt und schreibt Sendung simuliert", () => {
  const frei = freigeben(basis(), AKTOR);
  expect(frei.ok).toBe(true);
  if (!frei.ok) return;

  const ergebnis = sendungSimulieren(frei.zustand, AKTOR);

  expect(ergebnis.ok).toBe(true);
  if (!ergebnis.ok || !ergebnis.eintrag) return;
  expect(ergebnis.zustand.status).toBe("erledigt");
  expect(ergebnis.eintrag).toEqual({
    action: "sendung_simuliert",
    actorUserId: AKTOR,
    detail: "Sendung simuliert",
  });
  expect(ergebnis.zustand.events.at(-1)).toEqual(ergebnis.eintrag);
});

test("eine zweite Simulation derselben Fassung wird abgelehnt und schreibt nichts", () => {
  const frei = freigeben(basis(), AKTOR);
  expect(frei.ok).toBe(true);
  if (!frei.ok) return;

  const erste = sendungSimulieren(frei.zustand, AKTOR);
  expect(erste.ok).toBe(true);
  if (!erste.ok) return;

  const zweite = sendungSimulieren(erste.zustand, AKTOR);
  expect(zweite.ok).toBe(false);
  if (zweite.ok) return;
  expect(zweite.meldung).toMatch(/bereits simuliert/);
  expect(zweite.zustand).toEqual(erste.zustand);
  expect(
    zweite.zustand.events.filter((eintrag) => eintrag.action === "sendung_simuliert"),
  ).toHaveLength(1);
});

test("unveränderter Entwurf ohne passenden Protokolleintrag zieht den Eintrag nach", () => {
  const ergebnis = entwurfSpeichern(basis(), AKTOR, ENTWURF);

  expect(ergebnis.ok).toBe(true);
  if (!ergebnis.ok || !ergebnis.eintrag) {
    throw new Error("Der fehlende Protokolleintrag muss nachgezogen werden.");
  }
  expect(ergebnis.eintrag).toEqual({
    action: "entwurf_geaendert",
    actorUserId: AKTOR,
    detail: ENTWURF,
  });
  expect(ergebnis.zustand.replyDraft).toBe(ENTWURF);
  expect(ergebnis.zustand.events.at(-1)).toEqual(ergebnis.eintrag);
});

test("unveränderter Entwurf mit passendem Protokolleintrag schreibt kein zweites Event", () => {
  const start = basis();
  start.events = [
    ...start.events,
    { action: "entwurf_geaendert", actorUserId: AKTOR, detail: ENTWURF },
  ];

  const ergebnis = entwurfSpeichern(start, AKTOR, `  ${ENTWURF}  `);

  expect(ergebnis.ok).toBe(true);
  if (!ergebnis.ok) return;
  expect(ergebnis.eintrag).toBeNull();
  expect(ergebnis.zustand.events).toEqual(start.events);
});

test("unveränderter Status ohne passenden Protokolleintrag zieht den Eintrag nach", () => {
  const start = basis();
  start.status = "in_arbeit";

  const ergebnis = statusSetzen(start, AKTOR, "in_arbeit");

  expect(ergebnis.ok).toBe(true);
  if (!ergebnis.ok || !ergebnis.eintrag) {
    throw new Error("Der fehlende Status-Eintrag muss nachgezogen werden.");
  }
  expect(ergebnis.eintrag.action).toBe("status_geaendert");
  expect(ergebnis.eintrag.detail).toMatch(/In Arbeit/);
  expect(ergebnis.zustand.status).toBe("in_arbeit");
});

test("unveränderter Status mit passendem Protokolleintrag schreibt kein zweites Event", () => {
  const start = statusSetzen(basis(), AKTOR, "in_arbeit");
  expect(start.ok).toBe(true);
  if (!start.ok) return;

  const erneut = statusSetzen(start.zustand, AKTOR, "in_arbeit");

  expect(erneut.ok).toBe(true);
  if (!erneut.ok) return;
  expect(erneut.eintrag).toBeNull();
  expect(erneut.zustand.events).toEqual(start.zustand.events);
});

test("erneutes Freigeben derselben Fassung öffnet die Simulation nicht wieder", () => {
  const frei = freigeben(basis(), AKTOR);
  expect(frei.ok).toBe(true);
  if (!frei.ok) return;
  const erste = sendungSimulieren(frei.zustand, AKTOR);
  expect(erste.ok).toBe(true);
  if (!erste.ok) return;

  const nochmal = freigeben(erste.zustand, AKTOR);
  expect(nochmal.ok).toBe(true);
  if (!nochmal.ok) return;
  const zweite = sendungSimulieren(nochmal.zustand, AKTOR);

  expect(zweite.ok).toBe(false);
  if (zweite.ok) return;
  expect(zweite.meldung).toMatch(/bereits simuliert/);
  expect(
    zweite.zustand.events.filter((eintrag) => eintrag.action === "sendung_simuliert"),
  ).toHaveLength(1);
});

test("nach neuer Freigabe einer geänderten Fassung ist die Simulation wieder erlaubt", () => {
  const frei = freigeben(basis(), AKTOR);
  expect(frei.ok).toBe(true);
  if (!frei.ok) return;
  const erste = sendungSimulieren(frei.zustand, AKTOR);
  expect(erste.ok).toBe(true);
  if (!erste.ok) return;

  const geaendert = entwurfSpeichern(erste.zustand, AKTOR, ANDERER);
  expect(geaendert.ok).toBe(true);
  if (!geaendert.ok) return;
  const erneutFrei = freigeben(geaendert.zustand, AKTOR);
  expect(erneutFrei.ok).toBe(true);
  if (!erneutFrei.ok) return;

  const zweite = sendungSimulieren(erneutFrei.zustand, AKTOR);
  expect(zweite.ok).toBe(true);
  if (!zweite.ok) return;
  expect(zweite.zustand.status).toBe("erledigt");
  expect(
    zweite.zustand.events.filter((eintrag) => eintrag.action === "sendung_simuliert"),
  ).toHaveLength(2);
});

test("eine Entwurfsänderung nach der Freigabe verlangt eine neue Freigabe vor der Simulation", () => {
  const frei = freigeben(basis(), AKTOR);
  expect(frei.ok).toBe(true);
  if (!frei.ok) return;

  const geaendert = entwurfSpeichern(frei.zustand, AKTOR, ANDERER);
  expect(geaendert.ok).toBe(true);
  if (!geaendert.ok) return;
  expect(istAktuellFreigegeben(geaendert.zustand)).toBe(false);

  const ergebnis = sendungSimulieren(geaendert.zustand, AKTOR);
  expect(ergebnis.ok).toBe(false);
  if (ergebnis.ok) return;
  expect(ergebnis.zustand.status).toBe("neu");
  expect(
    ergebnis.zustand.events.some((eintrag) => eintrag.action === "sendung_simuliert"),
  ).toBe(false);
});

test("der Status lässt sich nachvollziehbar auf in Arbeit und erledigt setzen", () => {
  const inArbeit = statusSetzen(basis(), AKTOR, "in_arbeit");
  expect(inArbeit.ok).toBe(true);
  if (!inArbeit.ok || !inArbeit.eintrag) return;
  expect(inArbeit.zustand.status).toBe("in_arbeit");
  expect(inArbeit.eintrag).toEqual({
    action: "status_geaendert",
    actorUserId: AKTOR,
    detail: "Status von Neu auf In Arbeit",
  });

  const erledigt = statusSetzen(inArbeit.zustand, AKTOR, "erledigt");
  expect(erledigt.ok).toBe(true);
  if (!erledigt.ok || !erledigt.eintrag) return;
  expect(erledigt.zustand.status).toBe("erledigt");
  expect(erledigt.eintrag.detail).toBe("Status von In Arbeit auf Erledigt");
});

test("ein unsinniger Zielstatus wird abgelehnt und ändert nichts", () => {
  const vorher = basis();
  expect(() => statusSetzen(vorher, AKTOR, "geloescht")).not.toThrow();
  const ergebnis = statusSetzen(vorher, AKTOR, "geloescht");

  expect(ergebnis.ok).toBe(false);
  if (ergebnis.ok) return;
  expect(ergebnis.meldung).toBe("Dieser Status ist nicht erlaubt.");
  expect(ergebnis.zustand).toEqual(vorher);
});

test("Freigabe und Simulation binden keine Mail-Bibliothek und keinen Netzaufruf ein", () => {
  const paket = readFileSync("package.json", "utf8");
  expect(paket).not.toMatch(/nodemailer|@sendgrid\/mail|resend|mailgun|postmark/);

  for (const datei of [
    "src/lib/inbox/freigabe.ts",
    "src/lib/inbox/aktionen.ts",
    "src/app/actions/anfrage.ts",
  ]) {
    const quelle = readFileSync(datei, "utf8");
    expect(quelle, datei).not.toMatch(
      /nodemailer|@sendgrid|resend|mailgun|postmark|fetch\(|axios/,
    );
    expect(quelle, datei).not.toMatch(/SERVICE_ROLE|service_role/);
  }
});
