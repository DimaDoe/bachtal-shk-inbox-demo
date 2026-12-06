import { render, screen, within } from "@testing-library/react";
import { expect, test, vi } from "vitest";
import { AnfrageDetail, AnfrageNichtGefunden, type AnfrageDetailDaten } from "./anfrage-detail";

const anfrage: AnfrageDetailDaten = {
  id: "30000000-0000-4000-8000-000000000001",
  subject: "Heizung ausgefallen",
  rawText:
    "Guten Tag, seit gestern Abend ist die Heizung im Einfamilienhaus kalt und es gibt kein warmes Wasser.",
  summary: "Notdienst: Heizungsausfall im Einfamilienhaus, kein Warmwasser seit gestern Abend.",
  replyDraft:
    "Guten Tag Frau Sommer, wir haben Ihre Störung aufgenommen und melden uns mit einem Termin.",
  status: "neu",
  category: "notdienst",
  urgency: "hoch",
  origin: "telefon",
  customerName: "Erika Sommer",
  freigegeben: false,
  events: [
    {
      action: "angelegt",
      akteur: "Eigenes Büro",
      detail: "",
      zeit: "26.11.2026, 09:15",
    },
  ],
  meldung: null,
};

function aktionen() {
  return {
    speichern: vi.fn(),
    freigeben: vi.fn(),
    simulieren: vi.fn(),
    statusSetzen: vi.fn(),
  };
}

test("die Detailansicht zeigt Rohtext, Kurzfassung und Entwurf", () => {
  render(<AnfrageDetail anfrage={anfrage} {...aktionen()} />);

  expect(screen.getByText(anfrage.rawText)).toBeInTheDocument();
  expect(screen.getByText(anfrage.summary)).toBeInTheDocument();
  expect(screen.getByLabelText("Antwortentwurf")).toHaveValue(anfrage.replyDraft);
  expect(screen.getByRole("button", { name: "Entwurf speichern" })).toBeInTheDocument();
  expect(screen.getByRole("button", { name: "Freigeben" })).toBeInTheDocument();
});

test("ohne Freigabe gibt es keinen Button Sendung simulieren und einen klaren Hinweis", () => {
  render(<AnfrageDetail anfrage={anfrage} {...aktionen()} />);

  expect(
    screen.queryByRole("button", { name: "Sendung simulieren" }),
  ).not.toBeInTheDocument();
  expect(
    screen.getByText(/Sendung simulieren ist erst nach der Freigabe möglich/),
  ).toBeInTheDocument();
  expect(screen.getByText(/nichts wirklich versendet/i)).toBeInTheDocument();
});

test("nach der Freigabe ist Sendung simulieren sichtbar und weiterhin ohne echten Versand", () => {
  render(
    <AnfrageDetail
      anfrage={{
        ...anfrage,
        freigegeben: true,
        events: [
          ...anfrage.events,
          {
            action: "freigegeben",
            akteur: "Eigenes Büro",
            detail: anfrage.replyDraft,
            zeit: "27.11.2026, 07:00",
          },
        ],
      }}
      {...aktionen()}
    />,
  );

  expect(
    screen.getByRole("button", { name: "Sendung simulieren" }),
  ).toBeInTheDocument();
  expect(screen.getByText("Freigegeben")).toBeInTheDocument();
  expect(screen.getAllByText(/Eigenes Büro/).length).toBeGreaterThan(0);
  expect(screen.getByText(anfrage.replyDraft, { selector: "dd, p" })).toBeInTheDocument();
  expect(screen.getByText(/nichts wirklich versendet/i)).toBeInTheDocument();
});

test("nach der Simulation derselben Fassung gibt es keinen zweiten Button", () => {
  render(
    <AnfrageDetail
      anfrage={{
        ...anfrage,
        freigegeben: true,
        status: "erledigt",
        events: [
          ...anfrage.events,
          {
            action: "freigegeben",
            akteur: "Eigenes Büro",
            detail: anfrage.replyDraft,
            zeit: "27.11.2026, 07:00",
          },
          {
            action: "sendung_simuliert",
            akteur: "Eigenes Büro",
            detail: "Sendung simuliert",
            zeit: "27.11.2026, 07:05",
          },
        ],
      }}
      {...aktionen()}
    />,
  );

  expect(
    screen.queryByRole("button", { name: "Sendung simulieren" }),
  ).not.toBeInTheDocument();
  expect(screen.getByText(/bereits simuliert/i)).toBeInTheDocument();
});

test("erneutes Freigeben derselben Fassung bietet die Simulation nicht wieder an", () => {
  render(
    <AnfrageDetail
      anfrage={{
        ...anfrage,
        freigegeben: true,
        status: "erledigt",
        events: [
          ...anfrage.events,
          {
            action: "freigegeben",
            akteur: "Eigenes Büro",
            detail: anfrage.replyDraft,
            zeit: "27.11.2026, 07:00",
          },
          {
            action: "sendung_simuliert",
            akteur: "Eigenes Büro",
            detail: "Sendung simuliert",
            zeit: "27.11.2026, 07:05",
          },
          {
            action: "freigegeben",
            akteur: "Eigenes Büro",
            detail: anfrage.replyDraft,
            zeit: "27.11.2026, 07:10",
          },
        ],
      }}
      {...aktionen()}
    />,
  );

  expect(
    screen.queryByRole("button", { name: "Sendung simulieren" }),
  ).not.toBeInTheDocument();
});

test("eine neue Freigabe nach der Simulation bietet die Sendung wieder an", () => {
  const neueFassung = "Guten Tag Frau Sommer, wir kommen am Donnerstag vorbei.";
  render(
    <AnfrageDetail
      anfrage={{
        ...anfrage,
        freigegeben: true,
        replyDraft: neueFassung,
        events: [
          ...anfrage.events,
          {
            action: "freigegeben",
            akteur: "Eigenes Büro",
            detail: anfrage.replyDraft,
            zeit: "27.11.2026, 07:00",
          },
          {
            action: "sendung_simuliert",
            akteur: "Eigenes Büro",
            detail: "Sendung simuliert",
            zeit: "27.11.2026, 07:05",
          },
          {
            action: "freigegeben",
            akteur: "Eigenes Büro",
            detail: neueFassung,
            zeit: "27.11.2026, 08:00",
          },
        ],
      }}
      {...aktionen()}
    />,
  );

  expect(
    screen.getByRole("button", { name: "Sendung simulieren" }),
  ).toBeInTheDocument();
});

function protokollzeile(aktion: string) {
  const zeile = screen.getAllByRole("listitem").find(
    (item) => within(item).queryAllByText(aktion).length > 0,
  );
  expect(zeile).toBeDefined();
  return zeile as HTMLElement;
}

test("die Freigabe im Protokoll nennt wer, wann und die Fassung", () => {
  const fassung = "Zeile eins der freigegebenen Antwort.\nZeile zwei bleibt lesbar.";
  render(
    <AnfrageDetail
      anfrage={{
        ...anfrage,
        replyDraft: fassung,
        freigegeben: true,
        events: [
          ...anfrage.events,
          {
            action: "freigegeben",
            akteur: "Eigenes Büro",
            detail: fassung,
            zeit: "27.11.2026, 07:00",
          },
        ],
      }}
      {...aktionen()}
    />,
  );

  const zeile = protokollzeile("Freigegeben");
  expect(within(zeile).getByText("Wer")).toBeInTheDocument();
  expect(within(zeile).getByText("Eigenes Büro")).toBeInTheDocument();
  expect(within(zeile).getByText("Wann")).toBeInTheDocument();
  expect(within(zeile).getByText("27.11.2026, 07:00")).toBeInTheDocument();
  expect(within(zeile).getByText("Fassung")).toBeInTheDocument();
  const text = within(zeile).getByText(/Zeile eins der freigegebenen Antwort/, {
    selector: "dd",
  });
  expect(text).toHaveTextContent(/Zeile zwei bleibt lesbar/);
  expect(text.className).toMatch(/whitespace-pre-wrap/);
});

test("Status und simulierte Sendung bleiben im Protokoll ohne Fassungs-Label", () => {
  render(
    <AnfrageDetail
      anfrage={{
        ...anfrage,
        freigegeben: true,
        status: "erledigt",
        events: [
          ...anfrage.events,
          {
            action: "entwurf_geaendert",
            akteur: "Eigenes Büro",
            detail: anfrage.replyDraft,
            zeit: "27.11.2026, 06:30",
          },
          {
            action: "status_geaendert",
            akteur: "Eigenes Büro",
            detail: "Status von Neu auf In Arbeit",
            zeit: "27.11.2026, 06:40",
          },
          {
            action: "freigegeben",
            akteur: "Eigenes Büro",
            detail: anfrage.replyDraft,
            zeit: "27.11.2026, 07:00",
          },
          {
            action: "sendung_simuliert",
            akteur: "Eigenes Büro",
            detail: "Sendung simuliert",
            zeit: "27.11.2026, 07:05",
          },
        ],
      }}
      {...aktionen()}
    />,
  );

  const entwurf = protokollzeile("Entwurf geändert");
  expect(within(entwurf).getByText("Fassung")).toBeInTheDocument();
  expect(
    within(entwurf).getByText(anfrage.replyDraft, { selector: "dd" }),
  ).toBeInTheDocument();

  const status = protokollzeile("Status geändert");
  expect(within(status).getByText("Wer")).toBeInTheDocument();
  expect(within(status).getByText("Wann")).toBeInTheDocument();
  expect(within(status).getByText("Status von Neu auf In Arbeit")).toBeInTheDocument();
  expect(within(status).queryByText("Fassung")).not.toBeInTheDocument();

  const sendung = protokollzeile("Sendung simuliert");
  expect(within(sendung).getAllByText("Sendung simuliert").length).toBeGreaterThan(0);
  expect(within(sendung).queryByText("Fassung")).not.toBeInTheDocument();
});

test("Fehlerhinweise sind eine Warnung, Erfolgsmeldungen bleiben ein Status", () => {
  const { rerender } = render(
    <AnfrageDetail
      anfrage={{
        ...anfrage,
        meldung: "Die Änderung konnte nicht gespeichert werden.",
        meldungArt: "fehler",
      }}
      {...aktionen()}
    />,
  );

  expect(screen.getByRole("alert")).toHaveTextContent(
    "Die Änderung konnte nicht gespeichert werden.",
  );

  rerender(
    <AnfrageDetail
      anfrage={{
        ...anfrage,
        meldung: "Der Entwurf ist gespeichert.",
        meldungArt: "hinweis",
      }}
      {...aktionen()}
    />,
  );

  expect(screen.getByRole("status")).toHaveTextContent("Der Entwurf ist gespeichert.");
  expect(screen.queryByRole("alert")).not.toBeInTheDocument();
});

test("fehlende Anfrage zeigt keinen Inhalt einer anderen Firma", () => {
  render(<AnfrageNichtGefunden />);

  expect(screen.getByText("Anfrage nicht gefunden")).toBeInTheDocument();
  expect(screen.queryByText(/Heizung/)).not.toBeInTheDocument();
  expect(screen.queryByLabelText("Antwortentwurf")).not.toBeInTheDocument();
});
