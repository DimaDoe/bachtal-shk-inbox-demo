"use client";

import { useActionState } from "react";
import { reicheAnfrageEin, type EingangAktionErgebnis } from "@/app/actions/eingang";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { categoryLabel, urgencyLabel } from "@/lib/inbox/modell";

type Erfolg = Extract<EingangAktionErgebnis, { ok: true }>;

const kanaele = [
  { value: "formular", label: "Webformular (formular)" },
  { value: "mail", label: "Nachgestellte Mail (mail)" },
  { value: "telefon", label: "Simuliertes Telefon-Protokoll (telefon)" },
] as const;

function quellenZeile(ergebnis: Erfolg): string {
  if (ergebnis.quelle === "grok") {
    const name =
      ergebnis.modell && /^[A-Za-z0-9._-]{1,64}$/.test(ergebnis.modell)
        ? ergebnis.modell
        : "Grok";
    return `Quelle: ${name}, Live-Modell. Der Entwurf wurde nicht versendet.`;
  }
  return "Quelle: Attrappe, kein Live-Modell.";
}

export function AnfrageBestaetigung({ ergebnis }: { ergebnis: Erfolg }) {
  return (
    <div role="status" className="flex flex-col gap-2 rounded-lg border border-border p-4 text-sm">
      <p>{ergebnis.hinweis}</p>
      <p>{quellenZeile(ergebnis)}</p>
      <p>Kategorie: {categoryLabel[ergebnis.category]}</p>
      <p>Dringlichkeit: {urgencyLabel[ergebnis.urgency]}</p>
      <p>Kurzfassung: {ergebnis.summary}</p>
    </div>
  );
}

export function AnfrageFormular() {
  const [zustand, aktion, pending] = useActionState(reicheAnfrageEin, null);

  return (
    <form action={aktion} className="flex flex-col gap-4">
      <fieldset className="flex flex-col gap-2">
        <legend className="text-sm font-medium">Eingangskanal</legend>
        {kanaele.map((kanal) => (
          <label key={kanal.value} className="flex items-center gap-2 text-sm">
            <input
              type="radio"
              name="kanal"
              value={kanal.value}
              defaultChecked={kanal.value === "formular"}
            />
            {kanal.label}
          </label>
        ))}
      </fieldset>
      <p className="text-sm leading-6 text-muted-foreground">
        Die E-Mail ist eingefügter Text. In dieser Etappe gibt es kein IMAP-Konto.
      </p>
      <p className="text-sm leading-6 text-muted-foreground">
        Das Telefon ist simuliert. Es ist kein echter Voice-Agent.
      </p>
      <div className="flex flex-col gap-2">
        <label className="text-sm font-medium" htmlFor="name">
          Name
        </label>
        <Input id="name" name="name" autoComplete="name" required />
      </div>
      <div className="flex flex-col gap-2">
        <label className="text-sm font-medium" htmlFor="email">
          E-Mail
        </label>
        <Input id="email" name="email" type="email" autoComplete="email" />
      </div>
      <div className="flex flex-col gap-2">
        <label className="text-sm font-medium" htmlFor="telefon">
          Telefon
        </label>
        <Input id="telefon" name="telefon" type="tel" autoComplete="tel" />
      </div>
      <div className="flex flex-col gap-2">
        <label className="text-sm font-medium" htmlFor="betreff">
          Betreff
        </label>
        <Input id="betreff" name="betreff" />
      </div>
      <div className="flex flex-col gap-2">
        <label className="text-sm font-medium" htmlFor="nachricht">
          Text
        </label>
        <Textarea id="nachricht" name="nachricht" required />
      </div>
      {zustand && !zustand.ok ? (
        <p role="alert" className="text-sm text-destructive">
          {zustand.meldung}
        </p>
      ) : null}
      {zustand?.ok ? <AnfrageBestaetigung ergebnis={zustand} /> : null}
      <Button type="submit" disabled={pending}>
        {pending ? "Wird aufgenommen…" : "Anfrage senden"}
      </Button>
    </form>
  );
}
