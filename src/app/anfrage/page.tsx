import type { Metadata } from "next";
import { DemoHinweis } from "@/components/demo-hinweis";
import { AnfrageFormular } from "./anfrage-formular";

export const metadata: Metadata = {
  title: "Neue Anfrage – Bachtal SHK",
  description:
    "Öffentliches Demo-Formular. Telefon ist simuliert, E-Mail ist eingefügter Text. Es wird nichts versendet.",
};

export default function AnfrageSeite() {
  return (
    <main className="mx-auto flex w-full max-w-2xl flex-1 flex-col gap-8 px-6 py-16">
      <header className="flex flex-col gap-3">
        <p className="text-sm font-medium text-muted-foreground">Portfolio-Demo</p>
        <DemoHinweis />
        <h1 className="text-3xl font-semibold tracking-tight text-foreground">
          Neue Anfrage
        </h1>
      </header>
      <p className="text-base leading-7 text-muted-foreground">
        Die Firma Bachtal SHK ist fiktiv. Eine Anfrage landet in der Inbox mit
        dem Status neu. Der Antwortentwurf wird nicht versendet. Mit einem
        gültigen Schlüssel auf dem Server ordnet Grok ein. Ohne Schlüssel, in
        den Tests und offline bleibt die Attrappe.
      </p>
      <AnfrageFormular />
    </main>
  );
}
