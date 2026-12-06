import { render, screen } from "@testing-library/react";
import { expect, test } from "vitest";
import { AnfrageKopf } from "./page";

test("die Detailseite zeigt den Demo-Hinweis", () => {
  render(<AnfrageKopf />);

  expect(screen.getByRole("heading", { level: 1, name: "Anfrage" })).toBeInTheDocument();
  expect(screen.getByText("Portfolio-Demo")).toBeInTheDocument();
  expect(
    screen.getByText("Fiktiver Betrieb, keine echten Kunden, keine echte Beratung."),
  ).toBeInTheDocument();
  expect(screen.getByRole("link", { name: "Zurück zur Liste" })).toHaveAttribute("href", "/inbox");
  expect(screen.getByRole("button", { name: "Abmelden" })).toBeInTheDocument();
});
