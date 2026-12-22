import { useState } from "react";
import { getWledBackups } from "@/app/api";
import { useToast } from "@/app/Toast";
import { plural } from "@/domain/format";
import { type OutputComparison, outputText, summarizeOutputs } from "@/domain/wled";
import { Button } from "@/ui/Button";
import { Dialog } from "@/ui/Dialog";
import { Badge, Hint, Notice } from "@/ui/Section";
import { BackupList } from "./BackupList";
import { WLED_BACKUPS_KEY, type Wled } from "./useWled";

const HEAD = ["Ausgang", "Soll laut Aufbau", "Ist in WLED", "Abweichung"] as const;

function Difference({ row, known }: { readonly row: OutputComparison; readonly known: boolean }) {
  if (!known) return <Badge>Nicht prüfbar</Badge>;
  if (row.differences.length === 0) return <Badge>Gleich</Badge>;
  return (
    <span className="flex flex-wrap items-center gap-1.5">
      <Badge solid>Abweichung</Badge>
      {row.differences.join(", ")}
    </span>
  );
}

function ComparisonTable({ wled }: { readonly wled: Wled }) {
  const known = wled.current !== undefined;
  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[560px] text-left">
        <thead className="text-[12px] text-muted">
          <tr className="border-line border-b">
            {HEAD.map((text) => (
              <th key={text} scope="col" className="py-1.5 pr-3 font-normal">
                {text}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {wled.rows.map((row) => (
            <tr key={row.number} className="border-line border-b last:border-b-0">
              <th scope="row" className="py-2 pr-3 font-semibold text-white">
                {row.number}
              </th>
              <td className="py-2 pr-3">{row.want ? outputText(row.want) : "nicht vorhanden"}</td>
              <td className="py-2 pr-3">{row.have ? outputText(row.have) : known ? "nicht vorhanden" : "unbekannt"}</td>
              <td className="py-2">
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
      <div className="flex flex-wrap items-center gap-2.5 rounded-[3px] border border-ink px-3 py-2.5">
        <p className="flex-[1_1_300px]">
          WLED auf {summarizeOutputs(want)} einstellen? Der bisherige Stand wird vorher gesichert, die LEDs können kurz
          flackern.
        </p>
        <Button onClick={() => setAsking(false)}>Abbrechen</Button>
        <Button variant="primary" onClick={run}>
          Ja, angleichen
        </Button>
      </div>
    );
  }
  const possible = current?.supported && differing > 0 && want.length > 0;
  return (
    <div className="flex flex-wrap items-center gap-2.5">
      <p className="flex-[1_1_300px]">
        {apply.isPending ? "Sicherung anlegen, Ausgänge übertragen, Ergebnis prüfen …" : noteFor(wled)}
      </p>
      <Button loading={status.isFetching && !apply.isPending} onClick={() => void status.refetch()}>
        Neu prüfen
      </Button>
      <Button
        variant="primary"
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
    <Dialog title="WLED-Abgleich" wide onClose={() => !busy && close()}>
      {status.isPending && <p>Frage WLED nach den Ausgängen …</p>}
      {status.error && <Notice>{status.error.message}</Notice>}
      {apply.error && <Notice>{apply.error.message}</Notice>}
      {setupDirty && (
        <Notice>Dein offener Umbau ist noch nicht übernommen und zählt hier nicht mit. Übernimm ihn zuerst.</Notice>
      )}
      <ComparisonTable wled={wled} />
      <Adjust wled={wled} />
      <h2 className="font-semibold text-white">Sicherungen von WLED</h2>
      <Hint>
        Vor jeder Änderung an WLED sichert das Studio die Einstellungen, auch vor einer Wiederherstellung. Es behält die
        letzten 50 und immer die allererste. Zurückgespielt werden nur die Ausgänge, nichts anderes.
      </Hint>
      <BackupList
        queryKey={WLED_BACKUPS_KEY}
        load={getWledBackups}
        restore={restore}
        disabled={!wled.current || apply.isPending}
      />
    </Dialog>
  );
}
