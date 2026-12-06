import type { SupabaseClient } from "@supabase/supabase-js";
import { expect, test, vi } from "vitest";
import { AktionFehler } from "./aktionen";
import {
  aktionFehlerAusDatenbank,
  supabaseAnfrageSpeicher,
} from "./supabase-anfrage";

const ID = "30000000-0000-4000-8000-000000000001";
const COMPANY = "10000000-0000-4000-8000-000000000001";
const AKTOR = "20000000-0000-4000-8000-000000000001";
const TEXT = "Guten Tag, ein gemeinsamer Schreibaufruf ohne zweiten Request.";

test("fehlende Freigabe aus der Datenbank wird keine_freigabe ohne Text im Fehler", () => {
  const fehler = aktionFehlerAusDatenbank(
    {
      code: "23514",
      message:
        "Sendung simulieren ist nur nach Freigabe des aktuellen Entwurfs erlaubt",
    },
    "sendung",
    ID,
  );

  expect(fehler).toBeInstanceOf(AktionFehler);
  expect(fehler.code).toBe("keine_freigabe");
  expect(fehler.operation).toBe("sendung");
  expect(fehler.inquiryId).toBe(ID);
  expect(fehler.errorCode).toBe("23514");
  expect(fehler.message).toBe("keine_freigabe");
});

test("eine andere Check-Verletzung bleibt speichern", () => {
  const fehler = aktionFehlerAusDatenbank(
    {
      code: "23514",
      message: 'new row violates check constraint "inquiry_events_action_check"',
    },
    "entwurf",
    ID,
  );

  expect(fehler.code).toBe("speichern");
  expect(fehler.errorCode).toBe("23514");
});

test("Entwurf und Protokoll gehen in genau einen RPC", async () => {
  const rpc = vi.fn().mockResolvedValue({ data: null, error: null });
  const from = vi.fn();
  const client = { rpc, from } as unknown as SupabaseClient;
  const speicher = supabaseAnfrageSpeicher(client);

  await speicher.aenderungSchreiben(ID, COMPANY, {
    operation: "entwurf",
    replyDraft: TEXT,
    status: null,
    eintrag: {
      action: "entwurf_geaendert",
      actorUserId: AKTOR,
      detail: TEXT,
    },
  });

  expect(from).not.toHaveBeenCalled();
  expect(rpc).toHaveBeenCalledTimes(1);
  expect(rpc.mock.calls[0]?.[0]).toBe("schreibe_anfrage_aenderung");
  const args = rpc.mock.calls[0]?.[1] as Record<string, unknown>;
  expect(args.p_inquiry_id).toBe(ID);
  expect(args.p_company_id).toBe(COMPANY);
  expect(args.p_reply_draft).toBe(TEXT);
  expect(args.p_status).toBeNull();
  expect(args.p_action).toBe("entwurf_geaendert");
  expect(args.p_detail).toBe(TEXT);
  expect(args).not.toHaveProperty("actor_user_id");
  expect(args.p_event_id).toEqual(expect.any(String));
});

test("RPC-Ablehnung wegen fehlender Freigabe wirft keine_freigabe", async () => {
  const rpc = vi.fn().mockResolvedValue({
    data: null,
    error: {
      code: "23514",
      message:
        "Sendung simulieren ist nur nach Freigabe des aktuellen Entwurfs erlaubt",
      details: "",
      hint: "",
    },
  });
  const client = { rpc, from: vi.fn() } as unknown as SupabaseClient;
  const speicher = supabaseAnfrageSpeicher(client);

  await expect(
    speicher.aenderungSchreiben(ID, COMPANY, {
      operation: "sendung",
      replyDraft: null,
      status: "erledigt",
      eintrag: {
        action: "sendung_simuliert",
        actorUserId: AKTOR,
        detail: "Sendung simuliert",
      },
    }),
  ).rejects.toMatchObject({
    code: "keine_freigabe",
    operation: "sendung",
    inquiryId: ID,
    errorCode: "23514",
  });
});

test("ein unlesbarer Datensatz wird ein Speicherfehler", async () => {
  const inquiries = {
    select() {
      return inquiries;
    },
    eq() {
      return inquiries;
    },
    maybeSingle() {
      return Promise.resolve({ data: { id: "kaputt" }, error: null });
    },
  };
  const events = {
    select() {
      return events;
    },
    eq() {
      return events;
    },
    order() {
      return Promise.resolve({ data: [], error: null });
    },
  };
  const client = {
    from(table: string) {
      return table === "inquiries" ? inquiries : events;
    },
    rpc: vi.fn(),
  } as unknown as SupabaseClient;

  await expect(supabaseAnfrageSpeicher(client).lesen(ID)).rejects.toMatchObject({
    code: "speichern",
    operation: "lesen",
    inquiryId: ID,
    errorCode: "parse",
  });
});

test("ein Lesefehler der Datenbank wird ein AktionFehler", async () => {
  const builder = {
    select() {
      return builder;
    },
    eq() {
      return builder;
    },
    maybeSingle() {
      return Promise.resolve({
        data: null,
        error: { code: "08006", message: "connection" },
      });
    },
  };
  const client = {
    from: () => builder,
    rpc: vi.fn(),
  } as unknown as SupabaseClient;
  const speicher = supabaseAnfrageSpeicher(client);

  await expect(speicher.lesen(ID)).rejects.toMatchObject({
    name: "AktionFehler",
    code: "speichern",
    operation: "lesen",
    inquiryId: ID,
    errorCode: "08006",
  });
});
