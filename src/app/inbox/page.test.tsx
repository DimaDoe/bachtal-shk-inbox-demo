import { render, screen } from "@testing-library/react";
import { expect, test } from "vitest";
import { InboxKopf } from "./page";

test("die Inbox zeigt den Demo-Hinweis", () => {
  render(<InboxKopf />);

  expect(screen.getByRole("heading", { level: 1, name: "Anfragen" })).toBeInTheDocument();
  expect(screen.getByText("Portfolio-Demo")).toBeInTheDocument();
  expect(
    screen.getByText("Fiktiver Betrieb, keine echten Kunden, keine echte Beratung."),
  ).toBeInTheDocument();
  expect(screen.getByRole("button", { name: "Abmelden" })).toBeInTheDocument();
});
