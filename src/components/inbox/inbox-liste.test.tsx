import { render, screen } from "@testing-library/react";
import { expect, test } from "vitest";
import { InboxList, type InboxListItem } from "./inbox-liste";

const items: InboxListItem[] = [
  {
    id: "30000000-0000-4000-8000-000000000001",
    category: "notdienst",
    urgency: "hoch",
    status: "neu",
    origin: "telefon",
    subject: "Heizung ausgefallen",
    summary: "Kein Warmwasser seit gestern Abend.",
  },
  {
    id: "30000000-0000-4000-8000-000000000002",
    category: "heizungstausch",
    urgency: "mittel",
    status: "neu",
    origin: "formular",
    subject: "Angebot Wärmepumpe",
    summary: "Wunsch nach einem Angebot für den Heizungstausch.",
  },
  {
    id: "30000000-0000-4000-8000-000000000003",
    category: "wartung",
    urgency: "niedrig",
    status: "in_arbeit",
    origin: "mail",
    subject: "Jährliche Wartung",
    summary: "Terminanfrage für die jährliche Wartung.",
  },
  {
    id: "30000000-0000-4000-8000-000000000004",
    category: "bafa",
    urgency: "mittel",
    status: "neu",
    origin: "formular",
    subject: "Förderfrage",
    summary: "Frage zur BAFA-Förderung für eine Wärmepumpe.",
  },
  {
    id: "30000000-0000-4000-8000-000000000005",
    category: "reklamation",
    urgency: "hoch",
    status: "neu",
    origin: "telefon",
    subject: "Termin verschieben",
    summary: "Der Montagetermin muss verschoben werden.",
  },
];

test("die Inbox-Liste zeigt Kategorie, Dringlichkeit, Status, Herkunft und Kurzfassung", () => {
  render(<InboxList items={items} />);

  const rows = screen.getAllByRole("listitem");
  expect(rows).toHaveLength(5);

  expect(rows[0]).toHaveTextContent("Notdienst / Störung");
  expect(rows[0]).toHaveTextContent("Hoch");
  expect(rows[0]).toHaveTextContent("Neu");
  expect(rows[0]).toHaveTextContent("Telefon");
  expect(rows[0]).toHaveTextContent("Kein Warmwasser seit gestern Abend.");

  expect(rows[1]).toHaveTextContent("Angebot Heizungstausch / Wärmepumpe");
  expect(rows[1]).toHaveTextContent("Mittel");
  expect(rows[1]).toHaveTextContent("Formular");

  expect(rows[2]).toHaveTextContent("Wartung");
  expect(rows[2]).toHaveTextContent("Niedrig");
  expect(rows[2]).toHaveTextContent("In Arbeit");
  expect(rows[2]).toHaveTextContent("E-Mail");

  expect(rows[3]).toHaveTextContent("BAFA-Förderfrage");
  expect(rows[4]).toHaveTextContent("Reklamation / Terminverschiebung");
});

test("ohne Anfragen erscheint ein leerer Hinweis", () => {
  render(<InboxList items={[]} />);
  expect(screen.getByText("Keine Anfragen vorhanden.")).toBeInTheDocument();
});

test("jede Listenzeile führt zur Detailansicht der Anfrage", () => {
  render(<InboxList items={items} />);

  const links = screen.getAllByRole("link");
  expect(links).toHaveLength(5);
  expect(screen.getByRole("link", { name: /Heizung ausgefallen/ })).toHaveAttribute(
    "href",
    "/inbox/30000000-0000-4000-8000-000000000001",
  );
  expect(screen.getByRole("link", { name: /Angebot Wärmepumpe/ })).toHaveAttribute(
    "href",
    "/inbox/30000000-0000-4000-8000-000000000002",
  );
});

test("Filter ohne Treffer zeigt einen verständlichen Text und keinen Fehler", () => {
  render(<InboxList items={[]} hinweis="Keine Anfragen für diese Filter." />);

  expect(screen.getByText("Keine Anfragen für diese Filter.")).toBeInTheDocument();
  expect(screen.queryByRole("alert")).not.toBeInTheDocument();
});
