"use server";

import { redirect } from "next/navigation";
import { angemeldeteSitzung } from "@/lib/auth/session";
import {
  entwurfSpeichernAktion,
  freigebenAktion,
  sendungSimulierenAktion,
  statusSetzenAktion,
  type AktionErgebnis,
} from "@/lib/inbox/aktionen";
import { istAnfrageId } from "@/lib/inbox/modell";
import { supabaseAnfrageSpeicher } from "@/lib/inbox/supabase-anfrage";

function formularText(wert: FormDataEntryValue | null): string {
  return typeof wert === "string" ? wert : "";
}

function zurueck(id: string, ergebnis: AktionErgebnis, hinweis: string): never {
  if (!ergebnis.ok) {
    redirect(`/inbox/${id}?fehler=${ergebnis.code}`);
  }
  redirect(`/inbox/${id}?hinweis=${hinweis}`);
}

export async function speichereEntwurf(formData: FormData) {
  const id = formularText(formData.get("id"));
  if (!istAnfrageId(id)) redirect("/inbox");

  const { supabase, userId } = await angemeldeteSitzung();
  const ergebnis = await entwurfSpeichernAktion(
    supabaseAnfrageSpeicher(supabase),
    userId,
    id,
    formularText(formData.get("entwurf")),
  );
  zurueck(id, ergebnis, "gespeichert");
}

export async function gebeEntwurfFrei(formData: FormData) {
  const id = formularText(formData.get("id"));
  if (!istAnfrageId(id)) redirect("/inbox");

  const { supabase, userId } = await angemeldeteSitzung();
  const ergebnis = await freigebenAktion(
    supabaseAnfrageSpeicher(supabase),
    userId,
    id,
  );
  zurueck(id, ergebnis, "freigegeben");
}

export async function simuliereSendung(formData: FormData) {
  const id = formularText(formData.get("id"));
  if (!istAnfrageId(id)) redirect("/inbox");

  const { supabase, userId } = await angemeldeteSitzung();
  const ergebnis = await sendungSimulierenAktion(
    supabaseAnfrageSpeicher(supabase),
    userId,
    id,
  );
  zurueck(id, ergebnis, "simuliert");
}

export async function setzeAnfrageStatus(formData: FormData) {
  const id = formularText(formData.get("id"));
  if (!istAnfrageId(id)) redirect("/inbox");

  const { supabase, userId } = await angemeldeteSitzung();
  const ergebnis = await statusSetzenAktion(
    supabaseAnfrageSpeicher(supabase),
    userId,
    id,
    formularText(formData.get("status")),
  );
  zurueck(id, ergebnis, "status");
}
