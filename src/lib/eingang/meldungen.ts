export const HINWEIS_AUFGENOMMEN =
  "Die Anfrage ist aufgenommen (Status neu). Der Entwurf wurde nicht versendet. Die Einordnung stammt von der Attrappe, nicht von einem Live-Modell.";

const MODELL_MUSTER = /^[A-Za-z0-9._-]{1,64}$/;

export function hinweisAufgenommen(quelle: "attrappe" | "grok", modell?: string): string {
  if (quelle === "grok") {
    const name = modell && MODELL_MUSTER.test(modell) ? modell : "Grok";
    return `Die Anfrage ist aufgenommen (Status neu). Der Entwurf wurde nicht versendet. Die Einordnung stammt vom Live-Modell ${name}.`;
  }
  return HINWEIS_AUFGENOMMEN;
}

export const MELDUNG_ABGEWIESEN =
  "Der Aufruf wurde abgewiesen. Es wurde nichts angelegt.";

export const MELDUNG_LEER =
  "Der Text der Anfrage ist leer. Es wurde nichts angelegt.";

export const MELDUNG_UNSINN =
  "Der Text ist so nicht verständlich. Es wurde nichts angelegt.";

export const MELDUNG_KEINE_KATEGORIE =
  "Die Anfrage lässt sich nicht einordnen. Es wurde nichts angelegt.";

export const MELDUNG_NAME =
  "Bitte einen Namen angeben. Es wurde nichts angelegt.";

export const MELDUNG_KANAL =
  "Bitte den Eingangskanal angeben: Formular, Mail oder Telefon. Es wurde nichts angelegt.";

export const MELDUNG_KONTAKT =
  "Bitte eine E-Mail-Adresse oder eine Telefonnummer angeben. Es wurde nichts angelegt.";

export const MELDUNG_EMAIL =
  "Die E-Mail-Adresse ist ungültig. Es wurde nichts angelegt.";

export const MELDUNG_TELEFON =
  "Die Telefonnummer ist ungültig. Es wurde nichts angelegt.";

export const MELDUNG_BETREFF =
  "Der Betreff ist so nicht verständlich. Es wurde nichts angelegt.";

export const MELDUNG_NAME_UNSINN =
  "Der Name ist so nicht verständlich. Es wurde nichts angelegt.";

export const MELDUNG_UNGUELTIG =
  "Die Anfrage ist ungültig. Es wurde nichts angelegt.";

export const MELDUNG_ZU_LANG =
  "Der Text ist zu lang. Es wurde nichts angelegt.";

export const MELDUNG_SPEICHERN =
  "Die Anfrage konnte nicht gespeichert werden. Es wurde nichts angelegt und nichts versendet.";

export const MELDUNG_UNERWARTET =
  "Die Anfrage konnte nicht verarbeitet werden. Es wurde nichts angelegt und nichts versendet.";
