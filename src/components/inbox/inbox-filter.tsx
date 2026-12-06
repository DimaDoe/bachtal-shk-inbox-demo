import Link from "next/link";
import type { ReactNode } from "react";
import { Button, buttonVariants } from "@/components/ui/button";
import type { AppliedInboxFilter } from "@/lib/inbox/filter";
import {
  categoryLabel,
  inquiryCategories,
  inquiryOrigins,
  inquiryStatuses,
  originLabel,
  statusLabel,
} from "@/lib/inbox/modell";
import { cn } from "@/lib/utils";

const auswahlKlasse =
  "h-8 w-full rounded-lg border border-input bg-transparent px-2.5 text-sm text-foreground";

function Auswahl({
  id,
  name,
  label,
  value,
  children,
}: {
  id: string;
  name: string;
  label: string;
  value: string;
  children: ReactNode;
}) {
  return (
    <div className="flex min-w-40 flex-1 flex-col gap-2">
      <label className="text-sm font-medium" htmlFor={id}>
        {label}
      </label>
      <select id={id} name={name} defaultValue={value} className={auswahlKlasse}>
        {children}
      </select>
    </div>
  );
}

export function InboxFilter({ wert }: { wert: AppliedInboxFilter }) {
  const schluessel = `${wert.status ?? ""}|${wert.category ?? ""}|${wert.origin ?? ""}`;
  return (
    <form
      key={schluessel}
      action="/inbox"
      method="get"
      aria-label="Anfragen filtern"
      className="flex flex-col gap-4 rounded-lg border border-border p-4"
    >
      <div className="flex flex-col gap-4 sm:flex-row">
        <Auswahl id="filter-status" name="status" label="Status" value={wert.status ?? ""}>
          <option value="">Alle Status</option>
          {inquiryStatuses.map((status) => (
            <option key={status} value={status}>
              {statusLabel[status]}
            </option>
          ))}
        </Auswahl>
        <Auswahl
          id="filter-category"
          name="category"
          label="Kategorie"
          value={wert.category ?? ""}
        >
          <option value="">Alle Kategorien</option>
          {inquiryCategories.map((category) => (
            <option key={category} value={category}>
              {categoryLabel[category]}
            </option>
          ))}
        </Auswahl>
        <Auswahl id="filter-origin" name="origin" label="Herkunft" value={wert.origin ?? ""}>
          <option value="">Alle Herkünfte</option>
          {inquiryOrigins.map((origin) => (
            <option key={origin} value={origin}>
              {originLabel[origin]}
            </option>
          ))}
        </Auswahl>
      </div>
      <div className="flex flex-wrap gap-3">
        <Button type="submit">Filtern</Button>
        <Link
          href="/inbox"
          className={cn(buttonVariants({ variant: "outline" }))}
        >
          Filter zurücksetzen
        </Link>
      </div>
    </form>
  );
}
