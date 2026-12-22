import { leds, plural } from "@/domain/format";
import { summarizeOutputs } from "@/domain/wled";
import { Button } from "@/ui/Button";
import { Badge, Section } from "@/ui/Section";
import type { Device, LayoutState } from "./useDevice";
import type { Wled } from "./useWled";

export function StateBadge({ state }: { readonly state: LayoutState }) {
  if (state === "active") return <Badge solid>Aktiv</Badge>;
  if (state === null) return null;
  return (
    <span title="Zuletzt übertragen. HyperHDR läuft inzwischen mit anderen Werten, oder du hast das Layout seitdem geändert.">
      <Badge>Aktiv, weicht ab</Badge>
    </span>
  );
}

function statusText({ status, running, runningLayout }: Device): string {
  if (status.isPending) return "Verbindung wird geprüft …";
  if (status.error) return status.error.message;
  if (!running) return "HyperHDR hat noch kein Layout.";
  const name = runningLayout ? `„${runningLayout.name}“` : "ein Layout, das so nicht im Studio gespeichert ist";
  return `Es läuft ${name} mit ${leds(running.length)}.`;
}

/** Says what runs on HyperHDR. */
export function DeviceSection({ device, onBackups }: { readonly device: Device; readonly onBackups: () => void }) {
  return (
    <Section title="HyperHDR">
      <p>{statusText(device)}</p>
      <div className="flex gap-1.5">
        <Button className="flex-1" onClick={onBackups}>
          Sicherungen
        </Button>
        <Button className="flex-1" loading={device.status.isFetching} onClick={() => void device.status.refetch()}>
          Neu prüfen
        </Button>
      </div>
    </Section>
  );
}

function wledText({ status, current, differing }: Wled): string {
  if (status.isPending) return "Verbindung wird geprüft …";
  if (status.error) return status.error.message;
  if (!current) return "WLED hat noch keine Ausgänge gemeldet.";
  const text = `${summarizeOutputs(current.outputs)}.`;
  if (differing === 0) return `${text} Das passt zum Aufbau.`;
  return `${text} ${plural(differing, "Ausgang weicht", "Ausgänge weichen")} vom Aufbau ab.`;
}

/** Says what WLED is set to. */
export function WledSection({ wled }: { readonly wled: Wled }) {
  return (
    <Section title="WLED">
      <p>{wledText(wled)}</p>
      <Button onClick={wled.show}>WLED-Abgleich</Button>
    </Section>
  );
}
