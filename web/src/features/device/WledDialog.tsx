import { useState } from "react";
import { getWledBackups } from "@/app/api";
import { useToast } from "@/app/Toast";
import { plural } from "@/domain/format";
import { type OutputComparison, outputText, summarizeOutputs } from "@/domain/wled";
import { outputTint } from "@/features/shared/StripParts";
import { cn } from "@/lib/cn";
import { Button } from "@/ui/Button";
import { Dialog } from "@/ui/Dialog";
import { Hint, Notice } from "@/ui/Section";
import { BackupList } from "./BackupList";
import { WLED_BACKUPS_KEY, type Wled } from "./useWled";

const HEAD = ["Ausgang", "Soll laut Aufbau", "Ist in WLED", "Abweichung"] as const;

function Difference({ row, known }: { readonly row: OutputComparison; readonly known: boolean }) {
  const same = row.differences.length === 0;
  const text = known ? (same ? "Gleich" : row.differences.join(", ")) : "Nicht prüfbar";
  const color = !known ? "bg-raised text-soft" : same ? "bg-ok-wash text-ok" : "bg-[#453c20] text-warn-soft";
  return <span className={cn("inline-block rounded-[14px] px-3 py-1 font-semibold", color)}>{text}</span>;
}

function ComparisonTable({ wled }: { readonly wled: Wled }) {
  const known = wled.current !== undefined;
  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[560px] text-left">
        <thead className="text-muted">
          <tr>
            {HEAD.map((text) => (
              <th key={text} scope="col" className="pr-3.5 pb-2 font-medium first:w-[13%]">
                {text}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {wled.rows.map((row) => (
            <tr key={row.number} className="border-raised border-t *:py-3 *:pr-3.5">
              <th scope="row" className="font-bold">
                <span className="flex items-center gap-2">
                  <span
                    aria-hidden
                    className="size-3 rounded-full"
                    style={{ background: outputTint(row.number - 1) }}
                  />
                  {row.number}
                </span>
              </th>
              <td>{row.want ? outputText(row.want) : "nicht vorhanden"}</td>
              <td>{row.have ? outputText(row.have) : known ? "nicht vorhanden" : "unbekannt"}</td>
              <td>
                <Difference row={row} known={known} />
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function noteFor({ current, differing, setupName }: Wled): string {
  if (!current) return "Ohne Verbindung zu WLED ist kein Abgleich möglich.";
  if (!current.supported) {
    return "WLED hat Ausgänge, die das Studio nicht abbilden kann. Stelle sie in der WLED-Oberfläche ein.";
  }
  if (differing === 0) return "WLED stimmt mit dem Aufbau überein.";
  return `${plural(differing, "Ausgang weicht", "Ausgänge weichen")} ab. Es zählt der übernommene Aufbau „${setupName}“.`;
}

function Adjust({ wled }: { readonly wled: Wled }) {
  const toast = useToast();
  const [asking, setAsking] = useState(false);
  const { apply, restore, status, current, differing, want } = wled;
  const run = () => {
    setAsking(false);
    apply.mutate(undefined, { onSuccess: () => toast("WLED ist angeglichen.") });
  };
  if (asking) {
    return (
      <div className="flex flex-wrap items-center gap-2.5 rounded-[22px] bg-[#3a2e27] p-4">
        <p className="flex-[1_1_280px] text-pretty">
          WLED auf {summarizeOutputs(want)} einstellen? Der bisherige Stand wird vorher gesichert, die LEDs können kurz
          flackern.
        </p>
        <Button size="large" className="bg-[#544840]" onClick={() => setAsking(false)}>
          Abbrechen
        </Button>
        <Button variant="primary" size="large" onClick={run}>
          Ja, angleichen
        </Button>
      </div>
    );
  }
  const possible = current?.supported && differing > 0 && want.length > 0;
  return (
    <div className="flex flex-wrap items-center gap-2">
      <p aria-live="polite" className="flex-[1_1_280px] text-pretty text-soft">
        {apply.isPending ? "Sicherung anlegen, Ausgänge übertragen, Ergebnis prüfen …" : noteFor(wled)}
      </p>
      <Button
        variant="raised"
        size="large"
        loading={status.isFetching && !apply.isPending}
        onClick={() => void status.refetch()}
      >
        Neu prüfen
      </Button>
      <Button
        variant="primary"
        size="large"
        disabled={!possible || restore.isPending}
        loading={apply.isPending}
        onClick={() => setAsking(true)}
      >
        In WLED angleichen
      </Button>
    </div>
  );
}

export function WledDialog({ wled }: { readonly wled: Wled }) {
  const { status, apply, restore, setupDirty, close } = wled;
  const busy = apply.isPending || restore.isPending;
  return (
    <Dialog title="WLED-Abgleich" className="max-w-[820px]" onClose={() => !busy && close()}>
      {status.isPending && <p>Frage WLED nach den Ausgängen …</p>}
      {status.error && <Notice>{status.error.message}</Notice>}
      {apply.error && <Notice>{apply.error.message}</Notice>}
      {setupDirty && (
        <Notice>Dein offener Umbau ist noch nicht übernommen und zählt hier nicht mit. Übernimm ihn zuerst.</Notice>
      )}
      <ComparisonTable wled={wled} />
      <Adjust wled={wled} />
      <section className="flex flex-col gap-2.5 border-raised border-t pt-4">
        <h3 className="font-bold text-[16px]">Sicherungen von WLED</h3>
        <Hint>
          Vor jeder Änderung sichert das Studio die Einstellungen, auch vor einer Wiederherstellung. Es behält die
          letzten 50 und immer die allererste. Zurückgespielt werden nur die Ausgänge.
        </Hint>
        <BackupList
          queryKey={WLED_BACKUPS_KEY}
          load={getWledBackups}
          restore={restore}
          disabled={!wled.current || apply.isPending}
        />
      </section>
    </Dialog>
  );
}
