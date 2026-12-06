import { render, screen } from "@testing-library/react";
import { expect, test, vi } from "vitest";

vi.mock("next/navigation", () => ({
  useRouter: () => ({
    push: vi.fn(),
    refresh: vi.fn(),
  }),
}));

test("die Anmeldeseite zeigt den Demo-Hinweis", async () => {
  const { default: LoginPage } = await import("./page");
  render(<LoginPage />);

  expect(screen.getByRole("heading", { level: 1, name: "Anmelden" })).toBeInTheDocument();
  expect(screen.getByText("Portfolio-Demo")).toBeInTheDocument();
  expect(
    screen.getByText("Fiktiver Betrieb, keine echten Kunden, keine echte Beratung."),
  ).toBeInTheDocument();
});
