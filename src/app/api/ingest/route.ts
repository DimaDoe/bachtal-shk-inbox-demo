import { geheimnisErlaubt } from "@/lib/eingang/geheimnis";
import { clientIpAusHeadern } from "@/lib/eingang/kontingent";
import { MELDUNG_ABGEWIESEN, MELDUNG_UNERWARTET, MELDUNG_UNGUELTIG } from "@/lib/eingang/meldungen";
import { loggeEingang, sichererFehlercode } from "@/lib/eingang/protokoll";
import { verarbeiteEingang } from "@/lib/eingang/verarbeiten";

function istJsonSyntax(error: unknown): boolean {
  return error instanceof SyntaxError || (error instanceof Error && error.name === "SyntaxError");
}

export async function POST(request: Request): Promise<Response> {
  if (!geheimnisErlaubt(request.headers.get("authorization"), process.env.INGEST_API_SECRET)) {
    return Response.json({ ok: false, fehler: MELDUNG_ABGEWIESEN }, { status: 401 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch (error) {
    if (istJsonSyntax(error)) {
      return Response.json({ ok: false, fehler: MELDUNG_UNGUELTIG }, { status: 400 });
    }
    loggeEingang({
      operation: "lesen",
      anfrageId: "",
      firmaId: "",
      fehlercode: sichererFehlercode(error, "lesen"),
    });
    return Response.json({ ok: false, fehler: MELDUNG_UNERWARTET }, { status: 500 });
  }

  try {
    const ergebnis = await verarbeiteEingang(body, {
      clientIp: clientIpAusHeadern(request.headers),
    });
    if (!ergebnis.ok) {
      return Response.json(
        { ok: false, fehler: ergebnis.meldung },
        { status: ergebnis.status },
      );
    }
    return Response.json(
      {
        ok: true,
        id: ergebnis.id,
        status: "neu",
        company_id: ergebnis.companyId,
        category: ergebnis.category,
        urgency: ergebnis.urgency,
        summary: ergebnis.summary,
        reply_draft: ergebnis.replyDraft,
        quelle: ergebnis.quelle,
        ...(ergebnis.modell ? { modell: ergebnis.modell } : {}),
        hinweis: ergebnis.hinweis,
      },
      { status: 201 },
    );
  } catch (error) {
    loggeEingang({
      operation: "verarbeiten",
      anfrageId: "",
      firmaId: "",
      fehlercode: sichererFehlercode(error, "verarbeiten"),
    });
    return Response.json({ ok: false, fehler: MELDUNG_UNERWARTET }, { status: 500 });
  }
}
