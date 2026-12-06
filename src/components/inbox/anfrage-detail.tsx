import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { fassungSchonSimuliert } from "@/lib/inbox/freigabe";
import { MELDUNG_SCHON_SIMULIERT } from "@/lib/inbox/meldungen";
import {
  categoryLabel,
  originLabel,
  statusLabel,
  urgencyLabel,
  type InquiryCategory,
  type InquiryOrigin,
  type InquiryStatus,
  type InquiryUrgency,
} from "@/lib/inbox/modell";

export type AnfrageProtokollZeile = {
  action: string;
  akteur: string;
  detail: string;
  zeit: string;
};

export type AnfrageDetailDaten = {
  id: string;
  subject: string;
  rawText: string;
  summary: string;
  replyDraft: string;
  status: InquiryStatus;
  category: InquiryCategory;
  urgency: InquiryUrgency;
  origin: InquiryOrigin;
  customerName: string;
  freigegeben: boolean;
  events: AnfrageProtokollZeile[];
  meldung: string | null;
  meldungArt?: "fehler" | "hinweis";
};

type FormularAktion = (formData: FormData) => void | Promise<void>;

const aktionLabel: Record<string, string> = {
  angelegt: "Angelegt",
  entwurf_geaendert: "Entwurf geändert",
  freigegeben: "Freigegeben",
  status_geaendert: "Status geändert",
  sendung_simuliert: "Sendung simuliert",
};

const fassungsAktion = new Set(["entwurf_geaendert", "freigegeben"]);

function ProtokollZeile({ eintrag }: { eintrag: AnfrageProtokollZeile }) {
  const fassung = fassungsAktion.has(eintrag.action) && eintrag.detail.length > 0;

  return (
    <li className="rounded-lg border border-border px-4 py-3">
      <p className="font-medium">{aktionLabel[eintrag.action] ?? eintrag.action}</p>
      <dl className="mt-2 flex flex-col gap-2 text-sm">
        <div>
          <dt className="text-muted-foreground">Wer</dt>
          <dd>{eintrag.akteur}</dd>
        </div>
        {eintrag.zeit ? (
          <div>
            <dt className="text-muted-foreground">Wann</dt>
            <dd>{eintrag.zeit}</dd>
          </div>
        ) : null}
        {fassung ? (
          <div>
            <dt className="text-muted-foreground">Fassung</dt>
            <dd className="whitespace-pre-wrap leading-6">{eintrag.detail}</dd>
          </div>
        ) : null}
      </dl>
      {!fassung && eintrag.detail ? (
        <p className="mt-2 text-sm leading-6">{eintrag.detail}</p>
      ) : null}
    </li>
  );
}

export function AnfrageNichtGefunden() {
  return <p>Anfrage nicht gefunden</p>;
}

export function AnfrageDetail({
  anfrage,
  speichern,
  freigeben,
  simulieren,
  statusSetzen,
}: {
  anfrage: AnfrageDetailDaten;
  speichern: FormularAktion;
  freigeben: FormularAktion;
  simulieren: FormularAktion;
  statusSetzen: FormularAktion;
}) {
  const schonSimuliert =
    anfrage.freigegeben &&
    fassungSchonSimuliert({
      replyDraft: anfrage.replyDraft,
      events: anfrage.events,
    });

  return (
    <div className="flex flex-col gap-8">
      <div className="flex flex-col gap-2">
        <p className="text-sm text-muted-foreground">
          {categoryLabel[anfrage.category]}
          {" · "}
          {urgencyLabel[anfrage.urgency]}
          {" · "}
          {statusLabel[anfrage.status]}
          {" · "}
          {originLabel[anfrage.origin]}
        </p>
        <p className="text-sm text-foreground">Kunde: {anfrage.customerName}</p>
      </div>

      {anfrage.meldung ? (
        <p
          role={anfrage.meldungArt === "fehler" ? "alert" : "status"}
          className="text-sm text-foreground"
        >
          {anfrage.meldung}
        </p>
      ) : null}

      <p className="text-sm leading-6 text-muted-foreground">
        Es wird nichts wirklich versendet. Die simulierte Sendung schreibt nur
        einen Eintrag ins Protokoll.
      </p>

      <section className="flex flex-col gap-2">
        <h2 className="text-lg font-semibold">Rohtext</h2>
        <p className="whitespace-pre-wrap text-sm leading-6">{anfrage.rawText}</p>
      </section>

      <section className="flex flex-col gap-2">
        <h2 className="text-lg font-semibold">Kurzfassung</h2>
        <p className="text-sm leading-6">{anfrage.summary}</p>
      </section>

      <form action={speichern} className="flex flex-col gap-3">
        <input type="hidden" name="id" value={anfrage.id} />
        <label className="text-sm font-medium" htmlFor="antwortentwurf">
          Antwortentwurf
        </label>
        <Textarea
          id="antwortentwurf"
          name="entwurf"
          rows={8}
          defaultValue={anfrage.replyDraft}
        />
        <div>
          <Button type="submit">Entwurf speichern</Button>
        </div>
      </form>

      <form action={freigeben} className="flex flex-col items-start gap-2">
        <input type="hidden" name="id" value={anfrage.id} />
        <Button type="submit">Freigeben</Button>
        <p className="text-sm text-muted-foreground">
          Freigegeben wird der zuletzt gespeicherte Entwurf.
        </p>
      </form>

      {anfrage.freigegeben && !schonSimuliert ? (
        <form action={simulieren}>
          <input type="hidden" name="id" value={anfrage.id} />
          <Button type="submit" variant="secondary">
            Sendung simulieren
          </Button>
        </form>
      ) : schonSimuliert ? (
        <p className="text-sm text-muted-foreground">{MELDUNG_SCHON_SIMULIERT}</p>
      ) : (
        <p className="text-sm text-muted-foreground">
          Sendung simulieren ist erst nach der Freigabe möglich.
        </p>
      )}

      <form action={statusSetzen} className="flex flex-wrap gap-3">
        <input type="hidden" name="id" value={anfrage.id} />
        <Button type="submit" name="status" value="in_arbeit" variant="outline">
          Auf In Arbeit setzen
        </Button>
        <Button type="submit" name="status" value="erledigt" variant="outline">
          Auf Erledigt setzen
        </Button>
      </form>

      <section className="flex flex-col gap-3">
        <h2 className="text-lg font-semibold">Protokoll</h2>
        <ul className="flex flex-col gap-3">
          {anfrage.events.map((eintrag, index) => (
            <ProtokollZeile
              key={`${eintrag.action}-${eintrag.zeit}-${index}`}
              eintrag={eintrag}
            />
          ))}
        </ul>
      </section>
    </div>
  );
}
