import {
  inquiryCategories,
  inquiryOrigins,
  inquiryStatuses,
  istEinerVon,
  type InquiryCategory,
  type InquiryOrigin,
  type InquiryStatus,
} from "./modell";

export type InboxListFilterItem = {
  id: string;
  category: InquiryCategory;
  status: InquiryStatus;
  origin: InquiryOrigin;
};

export type AppliedInboxFilter = {
  status: InquiryStatus | null;
  category: InquiryCategory | null;
  origin: InquiryOrigin | null;
};

export type InboxQueryInput = {
  status?: string | string[] | null;
  category?: string | string[] | null;
  origin?: string | string[] | null;
};

function ersterWert(value: string | string[] | null | undefined): string | null {
  const roh = Array.isArray(value) ? value[0] : value;
  if (typeof roh !== "string") return null;
  const trimmed = roh.trim();
  return trimmed.length > 0 ? trimmed : null;
}

export function parseInboxQuery(query: InboxQueryInput): AppliedInboxFilter {
  const status = ersterWert(query.status);
  const category = ersterWert(query.category);
  const origin = ersterWert(query.origin);

  return {
    status: status && istEinerVon(inquiryStatuses, status) ? status : null,
    category:
      category && istEinerVon(inquiryCategories, category) ? category : null,
    origin: origin && istEinerVon(inquiryOrigins, origin) ? origin : null,
  };
}

export function filterInboxItems<T extends InboxListFilterItem>(
  items: readonly T[],
  filter: AppliedInboxFilter,
): T[] {
  return items.filter((item) => {
    if (filter.status && item.status !== filter.status) return false;
    if (filter.category && item.category !== filter.category) return false;
    if (filter.origin && item.origin !== filter.origin) return false;
    return true;
  });
}

export function leertextFuerFilter(
  filter: AppliedInboxFilter,
  anzahl: number,
): string {
  if (anzahl > 0) return "";
  if (filter.status || filter.category || filter.origin) {
    return "Keine Anfragen für diese Filter.";
  }
  return "Keine Anfragen vorhanden.";
}

export function ersterSuchwert(
  value: string | string[] | undefined,
): string | null {
  return ersterWert(value);
}
