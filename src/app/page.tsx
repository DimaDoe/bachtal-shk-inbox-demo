import Link from "next/link";
import { DemoHinweis } from "@/components/demo-hinweis";
import { buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/utils";

export default function Home() {
  return (
    <main className="mx-auto flex w-full max-w-2xl flex-1 flex-col justify-center gap-8 px-6 py-16">
      <header className="flex flex-col gap-3">
        <p className="text-sm font-medium text-muted-foreground">
          Portfolio-Demo
        </p>
        <DemoHinweis />
        <h1 className="text-3xl font-semibold tracking-tight text-foreground">
          Bachtal SHK – Anfragen-Inbox
        </h1>
      </header>
      <p className="text-base leading-7 text-muted-foreground">
        Dies ist eine Portfolio-Demo. Die Firma Bachtal SHK ist fiktiv. Alle
        sichtbaren Anfragen sind Beispieldaten. Nach der Anmeldung zeigt die
        Inbox nur die Anfragen der eigenen Firma. Eine neue Anfrage kann ohne
        Anmeldung über das Formular eingehen.
      </p>
      <div className="flex flex-wrap gap-3">
        <Link href="/anfrage" className={cn(buttonVariants())}>
          Anfrage stellen
        </Link>
        <Link href="/login" className={cn(buttonVariants({ variant: "outline" }))}>
          Anmelden
        </Link>
        <Link
          href="/inbox"
          className={cn(buttonVariants({ variant: "outline" }))}
        >
          Zur Inbox
        </Link>
      </div>
    </main>
  );
}
