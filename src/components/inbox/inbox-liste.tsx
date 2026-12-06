import Link from "next/link";
import {
  categoryLabel,
  originLabel,
  statusLabel,
  urgencyLabel,
  type InboxListItem,
} from "@/lib/inbox/modell";

export {
  parseInboxItem,
  type InboxListItem,
} from "@/lib/inbox/modell";

export function InboxList({
  items,
  hinweis,
}: {
  items: InboxListItem[];
  hinweis?: string;
}) {
  if (items.length === 0) {
    return <p>{hinweis ?? "Keine Anfragen vorhanden."}</p>;
  }

  return (
    <ul className="flex flex-col gap-3">
      {items.map((item) => (
        <li key={item.id}>
          <Link
            href={`/inbox/${item.id}`}
            className="flex flex-col gap-1 rounded-lg border border-border px-4 py-3 text-foreground no-underline hover:bg-muted focus-visible:ring-3 focus-visible:ring-ring/50"
          >
            <p className="font-medium">{item.subject}</p>
            <p className="text-sm leading-6 text-muted-foreground">{item.summary}</p>
            <p className="text-sm">
              {categoryLabel[item.category]}
              {" · "}
              {urgencyLabel[item.urgency]}
              {" · "}
              {statusLabel[item.status]}
              {" · "}
              {originLabel[item.origin]}
            </p>
          </Link>
        </li>
      ))}
    </ul>
  );
}
