export const inquiryCategories = [
  "notdienst",
  "heizungstausch",
  "wartung",
  "bafa",
  "reklamation",
] as const;

export const inquiryUrgencies = ["hoch", "mittel", "niedrig"] as const;
export const inquiryStatuses = ["neu", "in_arbeit", "erledigt"] as const;
export const inquiryOrigins = ["formular", "mail", "telefon"] as const;

export type InquiryCategory = (typeof inquiryCategories)[number];
export type InquiryUrgency = (typeof inquiryUrgencies)[number];
export type InquiryStatus = (typeof inquiryStatuses)[number];
export type InquiryOrigin = (typeof inquiryOrigins)[number];

export type InboxListItem = {
  id: string;
  category: InquiryCategory;
  urgency: InquiryUrgency;
  status: InquiryStatus;
  origin: InquiryOrigin;
  subject: string;
  summary: string;
};

export const categoryLabel: Record<InquiryCategory, string> = {
  notdienst: "Notdienst / Störung",
  heizungstausch: "Angebot Heizungstausch / Wärmepumpe",
  wartung: "Wartung",
  bafa: "BAFA-Förderfrage",
  reklamation: "Reklamation / Terminverschiebung",
};

export const urgencyLabel: Record<InquiryUrgency, string> = {
  hoch: "Hoch",
  mittel: "Mittel",
  niedrig: "Niedrig",
};

export const statusLabel: Record<InquiryStatus, string> = {
  neu: "Neu",
  in_arbeit: "In Arbeit",
  erledigt: "Erledigt",
};

export const originLabel: Record<InquiryOrigin, string> = {
  formular: "Formular",
  mail: "E-Mail",
  telefon: "Telefon",
};

const anfrageIdMuster =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export function istAnfrageId(value: string): boolean {
  return anfrageIdMuster.test(value);
}

export function istEinerVon<T extends string>(
  values: readonly T[],
  value: string,
): value is T {
  return values.some((entry) => entry === value);
}

export function parseInboxItem(value: unknown): InboxListItem | null {
  if (!value || typeof value !== "object") return null;
  const row = value as Record<string, unknown>;
  if (
    typeof row.id !== "string" ||
    typeof row.category !== "string" ||
    typeof row.urgency !== "string" ||
    typeof row.status !== "string" ||
    typeof row.origin !== "string" ||
    typeof row.subject !== "string" ||
    typeof row.summary !== "string"
  ) {
    return null;
  }
  if (
    !istEinerVon(inquiryCategories, row.category) ||
    !istEinerVon(inquiryUrgencies, row.urgency) ||
    !istEinerVon(inquiryStatuses, row.status) ||
    !istEinerVon(inquiryOrigins, row.origin)
  ) {
    return null;
  }
  return {
    id: row.id,
    category: row.category,
    urgency: row.urgency,
    status: row.status,
    origin: row.origin,
    subject: row.subject,
    summary: row.summary,
  };
}
