import Link from "next/link";
import { Suspense } from "react";
import {
  gebeEntwurfFrei,
  setzeAnfrageStatus,
  simuliereSendung,
  speichereEntwurf,
} from "@/app/actions/anfrage";
import { signOut } from "@/app/actions/auth";
import { DemoHinweis } from "@/components/demo-hinweis";
import {
  AnfrageDetail,
  AnfrageNichtGefunden,
} from "@/components/inbox/anfrage-detail";
import { Button, buttonVariants } from "@/components/ui/button";
import { angemeldeteSitzung } from "@/lib/auth/session";
import { akteurText, formatiereZeit } from "@/lib/inbox/anzeige";
import { ersterSuchwert } from "@/lib/inbox/filter";
import { istAktuellFreigegeben } from "@/lib/inbox/freigabe";
import { textFuerFehler, textFuerHinweis } from "@/lib/inbox/hinweis";
import { istAnfrageId } from "@/lib/inbox/modell";
import { ladeAnfrage } from "@/lib/inbox/supabase-anfrage";
import { cn } from "@/lib/utils";

export function AnfrageKopf() {
  return (
    <header className="flex flex-wrap items-center justify-between gap-4">
      <div className="flex flex-col gap-3">
        <p className="text-sm font-medium text-muted-foreground">
          Portfolio-Demo
        </p>
        <DemoHinweis />
        <h1 className="text-3xl font-semibold tracking-tight text-foreground">
          Anfrage
        </h1>
      </div>
      <div className="flex flex-wrap gap-3">
        <Link href="/inbox" className={cn(buttonVariants({ variant: "outline" }))}>
          Zurück zur Liste
        </Link>
        <form action={signOut}>
          <Button type="submit" variant="outline">
            Abmelden
          </Button>
        </form>
      </div>
    </header>
  );
}

export default function AnfragePage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  return (
    <main className="mx-auto flex w-full max-w-3xl flex-1 flex-col gap-8 px-6 py-16">
      <AnfrageKopf />
      <Suspense fallback={<p>Anfrage wird geladen…</p>}>
        <AnfrageInhalt params={params} searchParams={searchParams} />
      </Suspense>
    </main>
  );
}

async function AnfrageInhalt({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { id } = await params;
  const query = await searchParams;
  const { supabase, userId } = await angemeldeteSitzung();
  const fehlerText = textFuerFehler(ersterSuchwert(query.fehler));
  const hinweisText = textFuerHinweis(ersterSuchwert(query.hinweis));
  const meldung = fehlerText ?? hinweisText;
  const meldungArt = fehlerText ? "fehler" : hinweisText ? "hinweis" : undefined;

  const inhalt = !istAnfrageId(id)
    ? <AnfrageNichtGefunden />
    : await detailOderHinweis(supabase, id, userId, meldung, meldungArt);

  return inhalt;
}

async function detailOderHinweis(
  supabase: Awaited<ReturnType<typeof angemeldeteSitzung>>["supabase"],
  id: string,
  userId: string,
  meldung: string | null,
  meldungArt: "fehler" | "hinweis" | undefined,
) {
  const geladen = await ladeAnfrage(supabase, id);
  if (!geladen.ok) {
    if (geladen.grund === "nicht_gefunden") return <AnfrageNichtGefunden />;
    return <p role="alert">Die Anfrage konnte nicht geladen werden.</p>;
  }

  const { anfrage } = geladen;
  return (
    <div className="flex flex-col gap-4">
      <h2 className="text-xl font-semibold">{anfrage.subject}</h2>
      <AnfrageDetail
        anfrage={{
          id: anfrage.zustand.id,
          subject: anfrage.subject,
          rawText: anfrage.rawText,
          summary: anfrage.summary,
          replyDraft: anfrage.zustand.replyDraft,
          status: anfrage.zustand.status,
          category: anfrage.category,
          urgency: anfrage.urgency,
          origin: anfrage.origin,
          customerName: anfrage.customerName,
          freigegeben: istAktuellFreigegeben(anfrage.zustand),
          meldung,
          meldungArt,
          events: anfrage.ereignisse.map((eintrag) => ({
            action: eintrag.action,
            akteur: akteurText(eintrag.actorUserId, userId),
            detail: eintrag.detail,
            zeit: formatiereZeit(eintrag.createdAt),
          })),
        }}
        speichern={speichereEntwurf}
        freigeben={gebeEntwurfFrei}
        simulieren={simuliereSendung}
        statusSetzen={setzeAnfrageStatus}
      />
    </div>
  );
}
