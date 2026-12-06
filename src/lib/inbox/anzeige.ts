export function formatiereZeit(iso: string): string {
  const datum = new Date(iso);
  if (Number.isNaN(datum.getTime())) return "";
  return new Intl.DateTimeFormat("de-DE", {
    dateStyle: "medium",
    timeStyle: "short",
    timeZone: "Europe/Berlin",
  }).format(datum);
}

export function akteurText(actorUserId: string, userId: string): string {
  if (!actorUserId) return "Unbekannt";
  if (actorUserId === userId) return "Eigenes Büro";
  return "Mitarbeiter";
}
