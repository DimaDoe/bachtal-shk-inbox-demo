import { expect, test } from "vitest";
import { pruefeEntwurf } from "./entwurf";
import { entwurfSpeichern, type AnfrageZustand } from "./freigabe";

const AKTOR = "20000000-0000-4000-8000-000000000001";
const BISHER =
  "Guten Tag Frau Sommer, wir haben Ihre Störung aufgenommen und melden uns mit einem Termin aus dem Notdienst. Diese Nachricht ist nur ein Entwurf und wurde nicht versendet.";
const NEU = "Guten Tag Frau Sommer, wir kommen am Dienstag vorbei.";

function zustand(): AnfrageZustand {
  return {
    id: "30000000-0000-4000-8000-000000000001",
    companyId: "10000000-0000-4000-8000-000000000001",
    status: "neu",
    replyDraft: BISHER,
    events: [
      {
        action: "angelegt",
        actorUserId: AKTOR,
        detail: "",
      },
    ],
  };
}

test("ein gültiger Entwurf ist speicherbar und ersetzt den bisherigen Text", () => {
  const geprueft = pruefeEntwurf(`  ${NEU}  `);
  expect(geprueft).toEqual({ ok: true, text: NEU });

  const ergebnis = entwurfSpeichern(zustand(), AKTOR, `  ${NEU}  `);
  expect(ergebnis.ok).toBe(true);
  if (!ergebnis.ok) return;

  expect(ergebnis.zustand.replyDraft).toBe(NEU);
  expect(ergebnis.eintrag).toEqual({
    action: "entwurf_geaendert",
    actorUserId: AKTOR,
    detail: NEU,
  });
});

test("ein leerer Entwurf wird verständlich abgelehnt und der alte Text bleibt", () => {
  for (const eingabe of ["", "   ", "\n\t"]) {
    expect(() => pruefeEntwurf(eingabe)).not.toThrow();
    const geprueft = pruefeEntwurf(eingabe);
    expect(geprueft).toEqual({
      ok: false,
      meldung: "Bitte einen Antwortentwurf eingeben.",
    });

    const ergebnis = entwurfSpeichern(zustand(), AKTOR, eingabe);
    expect(ergebnis.ok).toBe(false);
    if (ergebnis.ok) return;
    expect(ergebnis.meldung).toBe("Bitte einen Antwortentwurf eingeben.");
    expect(ergebnis.zustand).toEqual(zustand());
  }
});

test("ein unsinniger Entwurf wird verständlich abgelehnt und stürzt nicht ab", () => {
  for (const eingabe of ["asdf", "???", "asdf asdf", "123456789012345"]) {
    expect(() => pruefeEntwurf(eingabe)).not.toThrow();
    const geprueft = pruefeEntwurf(eingabe);
    expect(geprueft).toEqual({
      ok: false,
      meldung:
        "Der Entwurf ist so nicht verständlich. Bitte einen richtigen Antworttext schreiben.",
    });

    const ergebnis = entwurfSpeichern(zustand(), AKTOR, eingabe);
    expect(ergebnis.ok).toBe(false);
    if (ergebnis.ok) return;
    expect(ergebnis.zustand.replyDraft).toBe(BISHER);
    expect(ergebnis.zustand.events).toEqual(zustand().events);
  }
});
