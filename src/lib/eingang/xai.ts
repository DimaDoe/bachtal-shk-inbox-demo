import { loggeEingang } from "./protokoll";
import {
  type Env,
  type GrokEinordnung,
  XAI_CHAT_URL,
  anfrageKoerper,
  interpretiereGrok,
  istNutzbarerSchluessel,
  liveEinordnungErlaubt,
  modellName,
  timeoutMs,
} from "./xai-anfrage";

function umgebung(): Env {
  return {
    XAI_API_KEY: process.env["XAI_API_KEY"],
    XAI_MODEL: process.env["XAI_MODEL"],
    XAI_TIMEOUT_MS: process.env["XAI_TIMEOUT_MS"],
    EINGANG_KI: process.env["EINGANG_KI"],
    VITEST: process.env["VITEST"],
  };
}

export function liveErlaubt(): boolean {
  return liveEinordnungErlaubt(umgebung());
}

function httpCode(status: number): string {
  if (Number.isInteger(status) && status >= 100 && status <= 599) {
    return `xai-http-${status}`;
  }
  return "xai-http";
}

export async function ordneMitGrok(eingabe: {
  rawText: string;
  subject?: string;
  customerName?: string;
}): Promise<GrokEinordnung | null> {
  const env = umgebung();
  const schluessel = env.XAI_API_KEY?.trim() ?? "";
  if (!istNutzbarerSchluessel(schluessel)) return null;

  const modell = modellName(env);
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs(env));
  try {
    const response = await fetch(XAI_CHAT_URL, {
      method: "POST",
      headers: {
        authorization: `Bearer ${schluessel}`,
        "content-type": "application/json",
      },
      body: JSON.stringify(anfrageKoerper({ ...eingabe, modell })),
      signal: controller.signal,
      cache: "no-store",
    });
    if (!response.ok) {
      await response.arrayBuffer().catch(() => undefined);
      loggeEingang({
        operation: "einordnung",
        anfrageId: "",
        firmaId: "",
        fehlercode: httpCode(response.status),
      });
      return null;
    }
    const text = await response.text();
    const deutung = interpretiereGrok(text, modell, schluessel);
    if (!deutung.ok) {
      loggeEingang({
        operation: "einordnung",
        anfrageId: "",
        firmaId: "",
        fehlercode: deutung.grund === "sicherheit" ? "xai-sicherheit" : "xai-antwort",
      });
      return null;
    }
    return deutung.einordnung;
  } catch (error) {
    const abbruch = error instanceof Error && error.name === "AbortError";
    loggeEingang({
      operation: "einordnung",
      anfrageId: "",
      firmaId: "",
      fehlercode: abbruch ? "xai-timeout" : "xai-netz",
    });
    return null;
  } finally {
    clearTimeout(timer);
  }
}
