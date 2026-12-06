import { render, screen } from "@testing-library/react";
import { expect, test } from "vitest";
import { InboxFilter } from "./inbox-filter";

test("Filter zurücksetzen setzt die Auswahl auf die angewendeten Werte zurück", () => {
  const { rerender } = render(
    <InboxFilter
      wert={{ status: "erledigt", category: "notdienst", origin: "telefon" }}
    />,
  );

  expect(screen.getByLabelText("Status")).toHaveValue("erledigt");
  expect(screen.getByLabelText("Kategorie")).toHaveValue("notdienst");
  expect(screen.getByLabelText("Herkunft")).toHaveValue("telefon");

  rerender(
    <InboxFilter wert={{ status: null, category: null, origin: null }} />,
  );

  expect(screen.getByLabelText("Status")).toHaveValue("");
  expect(screen.getByLabelText("Kategorie")).toHaveValue("");
  expect(screen.getByLabelText("Herkunft")).toHaveValue("");
});

test("der Filter nutzt die Suchparameter status, category und origin", () => {
  render(
    <InboxFilter
      wert={{ status: "erledigt", category: "notdienst", origin: "telefon" }}
    />,
  );

  const formular = screen.getByRole("form", { name: "Anfragen filtern" });
  expect(formular).toHaveAttribute("action", "/inbox");
  expect(formular).toHaveAttribute("method", "get");

  expect(screen.getByLabelText("Status")).toHaveAttribute("name", "status");
  expect(screen.getByLabelText("Status")).toHaveValue("erledigt");
  expect(screen.getByLabelText("Kategorie")).toHaveAttribute("name", "category");
  expect(screen.getByLabelText("Kategorie")).toHaveValue("notdienst");
  expect(screen.getByLabelText("Herkunft")).toHaveAttribute("name", "origin");
  expect(screen.getByLabelText("Herkunft")).toHaveValue("telefon");
  expect(screen.getByRole("button", { name: "Filtern" })).toBeInTheDocument();
  expect(screen.getByRole("link", { name: "Filter zurücksetzen" })).toHaveAttribute(
    "href",
    "/inbox",
  );
});
