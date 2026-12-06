import { fireEvent, render, screen } from "@testing-library/react";
import { afterEach, expect, test, vi } from "vitest";
import { LoginForm } from "./login-form";

vi.mock("next/navigation", () => ({
  useRouter: () => ({
    push: vi.fn(),
    refresh: vi.fn(),
  }),
}));

afterEach(() => {
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

test("die Anmeldeseite zeigt E-Mail, Passwort und eine deutsche Beschriftung", () => {
  render(<LoginForm />);

  expect(screen.getByLabelText("E-Mail")).toBeInTheDocument();
  expect(screen.getByLabelText("Passwort")).toBeInTheDocument();
  expect(
    screen.getByRole("button", { name: "Anmelden" }),
  ).toBeInTheDocument();
});

test("leere Felder melden den Fehler und rufen Supabase nicht auf", () => {
  const fetchSpy = vi.spyOn(globalThis, "fetch");
  render(<LoginForm />);

  fireEvent.click(screen.getByRole("button", { name: "Anmelden" }));

  expect(
    screen.getByText("Bitte eine E-Mail-Adresse eingeben."),
  ).toBeInTheDocument();
  expect(screen.getByText("Bitte ein Passwort eingeben.")).toBeInTheDocument();
  expect(fetchSpy).not.toHaveBeenCalled();
});

test("eine unsinnige E-Mail wird gemeldet, ohne das Backend zu fragen", () => {
  const fetchSpy = vi.spyOn(globalThis, "fetch");
  render(<LoginForm />);

  fireEvent.change(screen.getByLabelText("E-Mail"), {
    target: { value: "keine-adresse" },
  });
  fireEvent.change(screen.getByLabelText("Passwort"), {
    target: { value: "geheim" },
  });
  fireEvent.click(screen.getByRole("button", { name: "Anmelden" }));

  expect(screen.getByText(/ungültig/)).toBeInTheDocument();
  expect(fetchSpy).not.toHaveBeenCalled();
});

test("ohne hinterlegte Supabase-Zugangsdaten bleibt die Meldung verständlich", () => {
  vi.stubEnv(
    "NEXT_PUBLIC_SUPABASE_URL",
    "https://YOUR_PROJECT_REF.supabase.co",
  );
  vi.stubEnv("NEXT_PUBLIC_SUPABASE_ANON_KEY", "YOUR_SUPABASE_ANON_KEY");
  const fetchSpy = vi.spyOn(globalThis, "fetch");
  render(<LoginForm />);

  fireEvent.change(screen.getByLabelText("E-Mail"), {
    target: { value: "buero@bachtal-shk.example" },
  });
  fireEvent.change(screen.getByLabelText("Passwort"), {
    target: { value: "geheim" },
  });
  fireEvent.click(screen.getByRole("button", { name: "Anmelden" }));

  expect(screen.getByRole("alert")).toHaveTextContent(/\.env\.local/);
  expect(fetchSpy).not.toHaveBeenCalled();
});
