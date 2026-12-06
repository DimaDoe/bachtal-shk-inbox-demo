import { Suspense } from "react";
import { signOut } from "@/app/actions/auth";
import { DemoHinweis } from "@/components/demo-hinweis";
import { InboxFilter } from "@/components/inbox/inbox-filter";
import { InboxList, parseInboxItem } from "@/components/inbox/inbox-liste";
import { Button } from "@/components/ui/button";
import { angemeldeteSitzung } from "@/lib/auth/session";
import {
  ersterSuchwert,
  filterInboxItems,
  leertextFuerFilter,
  parseInboxQuery,
} from "@/lib/inbox/filter";
import { textFuerFehler, textFuerHinweis } from "@/lib/inbox/hinweis";

export function InboxKopf() {
  return (
    <header className="flex flex-wrap items-center justify-between gap-4">
      <div className="flex flex-col gap-3">
        <p className="text-sm font-medium text-muted-foreground">
          Portfolio-Demo
        </p>
        <DemoHinweis />
        <h1 className="text-3xl font-semibold tracking-tight text-foreground">
          Anfragen
        </h1>
      </div>
      <form action={signOut}>
        <Button type="submit" variant="outline">
          Abmelden
        </Button>
      </form>
    </header>
  );
}

export default function InboxPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  return (
    <main className="mx-auto flex w-full max-w-3xl flex-1 flex-col gap-8 px-6 py-16">
      <InboxKopf />
      <Suspense fallback={<p>Anfragen werden geladen…</p>}>
        <InboxContent searchParams={searchParams} />
      </Suspense>
    </main>
  );
}

async function InboxContent({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const query = await searchParams;
  const filter = parseInboxQuery({
    status: ersterSuchwert(query.status),
    category: ersterSuchwert(query.category),
    origin: ersterSuchwert(query.origin),
  });
  const meldung =
    textFuerFehler(ersterSuchwert(query.fehler)) ??
    textFuerHinweis(ersterSuchwert(query.hinweis));
  const { supabase } = await angemeldeteSitzung();
  let abfrage = supabase
    .from("inquiries")
    .select("id, category, urgency, status, origin, summary, subject")
    .order("created_at", { ascending: false });

  if (filter.status) abfrage = abfrage.eq("status", filter.status);
  if (filter.category) abfrage = abfrage.eq("category", filter.category);
  if (filter.origin) abfrage = abfrage.eq("origin", filter.origin);

  const { data, error } = await abfrage;

  if (error) {
    return <p role="alert">Die Anfragen konnten nicht geladen werden.</p>;
  }

  const items = filterInboxItems(
    (data ?? []).flatMap((row) => {
      const item = parseInboxItem(row);
      return item ? [item] : [];
    }),
    filter,
  );

  return (
    <div className="flex flex-col gap-6">
      {meldung ? (
        <p role="status" className="text-sm">
          {meldung}
        </p>
      ) : null}
      <InboxFilter wert={filter} />
      <InboxList
        items={items}
        hinweis={
          items.length === 0 ? leertextFuerFilter(filter, 0) : undefined
        }
      />
    </div>
  );
}
