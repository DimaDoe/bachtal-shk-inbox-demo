// @vitest-environment node
import { NextRequest } from "next/server";
import { afterEach, expect, test, vi } from "vitest";
import { proxy } from "./proxy";

afterEach(() => {
  vi.unstubAllEnvs();
});

test("ohne Anmeldung landet /inbox beim Login und nicht bei den Daten", async () => {
  vi.stubEnv(
    "NEXT_PUBLIC_SUPABASE_URL",
    "https://YOUR_PROJECT_REF.supabase.co",
  );
  vi.stubEnv("NEXT_PUBLIC_SUPABASE_ANON_KEY", "YOUR_SUPABASE_ANON_KEY");

  const response = await proxy(
    new NextRequest("http://localhost:3000/inbox"),
  );

  expect(response.headers.get("location")).toBe("http://localhost:3000/login");
});

test("ohne Anmeldung landet eine Detail-URL beim Login und nicht bei den Daten", async () => {
  vi.stubEnv(
    "NEXT_PUBLIC_SUPABASE_URL",
    "https://YOUR_PROJECT_REF.supabase.co",
  );
  vi.stubEnv("NEXT_PUBLIC_SUPABASE_ANON_KEY", "YOUR_SUPABASE_ANON_KEY");

  const response = await proxy(
    new NextRequest(
      "http://localhost:3000/inbox/30000000-0000-4000-8000-000000000001",
    ),
  );

  expect(response.headers.get("location")).toBe("http://localhost:3000/login");
  expect(response.headers.get("location")).not.toContain("30000000");
});

test("die Startseite bleibt ohne Anmeldung erreichbar", async () => {
  vi.stubEnv(
    "NEXT_PUBLIC_SUPABASE_URL",
    "https://YOUR_PROJECT_REF.supabase.co",
  );
  vi.stubEnv("NEXT_PUBLIC_SUPABASE_ANON_KEY", "YOUR_SUPABASE_ANON_KEY");

  const response = await proxy(new NextRequest("http://localhost:3000/"));

  expect(response.status).toBe(200);
  expect(response.headers.get("location")).toBeNull();
});

test("unangemeldet bleibt /anfrage erreichbar", async () => {
  vi.stubEnv(
    "NEXT_PUBLIC_SUPABASE_URL",
    "https://YOUR_PROJECT_REF.supabase.co",
  );
  vi.stubEnv("NEXT_PUBLIC_SUPABASE_ANON_KEY", "YOUR_SUPABASE_ANON_KEY");

  const response = await proxy(new NextRequest("http://localhost:3000/anfrage"));

  expect(response.status).toBe(200);
  expect(response.headers.get("location")).toBeNull();
});

test("unangemeldet bleibt /api/ingest ohne Login-Umleitung erreichbar", async () => {
  vi.stubEnv(
    "NEXT_PUBLIC_SUPABASE_URL",
    "https://YOUR_PROJECT_REF.supabase.co",
  );
  vi.stubEnv("NEXT_PUBLIC_SUPABASE_ANON_KEY", "YOUR_SUPABASE_ANON_KEY");

  const response = await proxy(
    new NextRequest("http://localhost:3000/api/ingest", { method: "POST" }),
  );

  expect(response.headers.get("location")).toBeNull();
});
