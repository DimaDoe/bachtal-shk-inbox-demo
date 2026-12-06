import { render, screen } from "@testing-library/react";
import { expect, test } from "vitest";
import { HINWEIS_AUFGENOMMEN } from "@/lib/eingang/meldungen";

test("die Seite /anfrage benennt Formular, Mail und simuliertes Telefon", async () => {
  const { default: AnfrageSeite } = await import("./page");
  render(<AnfrageSeite />);

  expect(
    screen.getByRole("heading", { level: 1, name: "Neue Anfrage" }),
  ).toBeInTheDocument();
  expect(screen.getByText("Portfolio-Demo")).toBeInTheDocument();
  expect(
    screen.getByText("Fiktiver Betrieb, keine echten Kunden, keine echte Beratung."),
  ).toBeInTheDocument();
  expect(screen.getByRole("radio", { name: "Webformular (formular)" })).toBeInTheDocument();
  expect(
    screen.getByRole("radio", { name: "Nachgestellte Mail (mail)" }),
  ).toBeInTheDocument();
  expect(
    screen.getByRole("radio", { name: "Simuliertes Telefon-Protokoll (telefon)" }),
  ).toBeInTheDocument();
  expect(
    screen.getByText(
      "Die E-Mail ist eingefügter Text. In dieser Etappe gibt es kein IMAP-Konto.",
    ),
  ).toBeInTheDocument();
  expect(
    screen.getByText("Das Telefon ist simuliert. Es ist kein echter Voice-Agent."),
  ).toBeInTheDocument();
});

test("die Bestätigung sagt ehrlich, dass nichts versendet wurde und die Attrappe geordnet hat", async () => {
  const { AnfrageBestaetigung } = await import("./anfrage-formular");
  render(
    <AnfrageBestaetigung
      ergebnis={{
        ok: true,
        id: "30000000-0000-4000-8000-0000000000aa",
        status: "neu",
        companyId: "10000000-0000-4000-8000-000000000001",
        category: "wartung",
        urgency: "niedrig",
        summary: "Wartung: jährliche Kontrolle der Gastherme.",
        quelle: "attrappe",
        hinweis: HINWEIS_AUFGENOMMEN,
      }}
    />,
  );

  expect(screen.getByRole("status").textContent).toMatch(/nicht versendet/);
  expect(screen.getByRole("status").textContent).toMatch(/Attrappe/);
  expect(screen.getByRole("status").textContent).toMatch(/kein Live-Modell/);
  expect(screen.getByRole("status").textContent).toMatch(/Kategorie:\s*Wartung/);
  expect(screen.getByRole("status").textContent).toMatch(/Niedrig/);
});

test("die Bestätigung nennt bei Grok das Live-Modell und nicht die Attrappe", async () => {
  const { AnfrageBestaetigung } = await import("./anfrage-formular");
  render(
    <AnfrageBestaetigung
      ergebnis={{
        ok: true,
        id: "30000000-0000-4000-8000-0000000000bb",
        status: "neu",
        companyId: "10000000-0000-4000-8000-000000000001",
        category: "notdienst",
        urgency: "hoch",
        summary: "Notdienst: Heizung kalt. Quelle: grok-4.3.",
        quelle: "grok",
        modell: "grok-4.3",
        hinweis:
          "Die Anfrage ist aufgenommen (Status neu). Der Entwurf wurde nicht versendet. Die Einordnung stammt vom Live-Modell grok-4.3.",
      }}
    />,
  );

  const text = screen.getByRole("status").textContent ?? "";
  expect(text).toMatch(/nicht versendet/);
  expect(text).toMatch(/grok-4\.3/);
  expect(text).toMatch(/Live-Modell/);
  expect(text).not.toMatch(/Quelle: Attrappe/);
  expect(text).not.toMatch(/kein Live-Modell/);
  expect(text).not.toMatch(/stammt von der Attrappe/);
});

test("die Seite sagt, dass Grok nur mit Schlüssel ordnet und die Attrappe offline bleibt", async () => {
  const { default: AnfrageSeite } = await import("./page");
  render(<AnfrageSeite />);

  expect(
    screen.getByText(/Mit einem gültigen Schlüssel auf dem Server ordnet Grok ein/),
  ).toBeInTheDocument();
  expect(
    screen.getByText(/Ohne Schlüssel, in den Tests und offline bleibt die Attrappe/),
  ).toBeInTheDocument();
});
