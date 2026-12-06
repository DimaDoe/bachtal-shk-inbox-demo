// @vitest-environment node
import { afterEach, expect, test, vi } from "vitest";

const verarbeitenMock = vi.hoisted(() => ({
  verarbeiteEingang: vi.fn(),
}));

const headerWerte = vi.hoisted(() => ({ map: new Map<string, string>() }));

vi.mock("@/lib/eingang/verarbeiten", () => ({
  verarbeiteEingang: verarbeitenMock.verarbeiteEingang,
}));

vi.mock("next/headers", () => ({
  headers: async () => ({
    get: (name: string) => headerWerte.map.get(name.toLowerCase()) ?? null,
  }),
}));

const MARKER = "marker-aktion-xyz";
const IP_HEADER = "203.0.113.10";
const IP_FORMULAR = "198.51.100.99";

afterEach(() => {
  vi.restoreAllMocks();
  verarbeitenMock.verarbeiteEingang.mockReset();
  headerWerte.map.clear();
});

test("die Aktion liest die Client-IP aus den Headern und nicht aus dem Formular", async () => {
  headerWerte.map.set("x-forwarded-for", `${IP_HEADER}, 10.0.0.8`);
  verarbeitenMock.verarbeiteEingang.mockResolvedValue({
    ok: false,
    status: 400,
    meldung: "Der Text der Anfrage ist leer. Es wurde nichts angelegt.",
  });
  const { reicheAnfrageEin } = await import("./eingang");
  const data = new FormData();
  data.set("kanal", "formular");
  data.set("name", "Erika Sommer");
  data.set("email", "erika.sommer@example.com");
  data.set("nachricht", "Bitte um die jährliche Wartung der Gastherme im März.");
  data.set("client_ip", IP_FORMULAR);
  data.set("ip", IP_FORMULAR);

  await reicheAnfrageEin(null, data);

  const [body, kontext] = verarbeitenMock.verarbeiteEingang.mock.calls[0] ?? [];
  expect(kontext).toEqual({ clientIp: IP_HEADER });
  expect(JSON.stringify(body)).not.toContain(IP_HEADER);
  expect(JSON.stringify(body)).not.toContain(IP_FORMULAR);
});

test("eine Ablehnung bleibt die ursprüngliche Meldung", async () => {
  verarbeitenMock.verarbeiteEingang.mockResolvedValue({
    ok: false,
    status: 400,
    meldung: "Der Text der Anfrage ist leer. Es wurde nichts angelegt.",
  });
  const { reicheAnfrageEin } = await import("./eingang");

  const ergebnis = await reicheAnfrageEin(null, new FormData());

  expect(ergebnis).toEqual({
    ok: false,
    meldung: "Der Text der Anfrage ist leer. Es wurde nichts angelegt.",
  });
});

test("ein unerwarteter Wurf wird zur Formularmeldung und das Protokoll nennt den Marker nicht", async () => {
  verarbeitenMock.verarbeiteEingang.mockRejectedValue(new TypeError(MARKER));
  const log = vi.spyOn(console, "error").mockImplementation(() => {});
  const { reicheAnfrageEin } = await import("./eingang");
  const data = new FormData();
  data.set("kanal", "formular");
  data.set("name", "Erika Sommer");
  data.set("email", "erika.sommer@example.com");
  data.set("nachricht", "Seit gestern ist die Heizung ausgefallen und es gibt kein warmes Wasser.");

  const ergebnis = await reicheAnfrageEin(null, data);

  expect(ergebnis.ok).toBe(false);
  if (ergebnis.ok) return;
  expect(ergebnis.meldung).toMatch(/nichts angelegt/);
  expect(ergebnis.meldung).toMatch(/nicht verarbeitet/);
  expect(ergebnis.meldung).not.toContain(MARKER);
  expect(JSON.stringify(log.mock.calls)).not.toContain(MARKER);
  expect(log).toHaveBeenCalled();
});
