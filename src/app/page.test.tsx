import { render, screen } from "@testing-library/react";
import { expect, test } from "vitest";
import Home from "./page";

test("Startseite zeigt Titel, Demo-Hinweis und den Weg zur Anmeldung", () => {
  render(<Home />);

  expect(
    screen.getByRole("heading", {
      level: 1,
      name: "Bachtal SHK – Anfragen-Inbox",
    }),
  ).toBeInTheDocument();

  expect(screen.getByText("Portfolio-Demo")).toBeInTheDocument();
  expect(
    screen.getByText("Fiktiver Betrieb, keine echten Kunden, keine echte Beratung."),
  ).toBeInTheDocument();
  expect(
    screen.getByText(/Die Firma Bachtal SHK ist fiktiv/),
  ).toBeInTheDocument();
  expect(screen.getByText(/Beispieldaten/)).toBeInTheDocument();
  expect(
    screen.queryByRole("button", { name: "Inbox folgt später" }),
  ).not.toBeInTheDocument();
  expect(
    screen.queryByText(/gibt es in dieser Etappe noch nicht/),
  ).not.toBeInTheDocument();
  expect(screen.getByRole("link", { name: "Anmelden" })).toHaveAttribute(
    "href",
    "/login",
  );
  expect(screen.getByRole("link", { name: "Zur Inbox" })).toHaveAttribute(
    "href",
    "/inbox",
  );
});

test("die Startseite verweist auf das öffentliche Anfrageformular", () => {
  render(<Home />);

  expect(screen.getByRole("link", { name: "Anfrage stellen" })).toHaveAttribute(
    "href",
    "/anfrage",
  );
});
