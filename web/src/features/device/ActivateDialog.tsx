import { CircleCheck } from "lucide-react";
import { useMemo } from "react";
import { checkLayout } from "@/domain/checks";
import { countDifferences } from "@/domain/exchange";
import { leds as ledText } from "@/domain/format";
import { compileLayout } from "@/domain/layout";
import type { Layout, LayoutCheck, Led, Screen, Zone } from "@/domain/types";
import { Pane } from "@/features/editor/CompareView";
import type { Editor } from "@/features/editor/useEditorLogic";
import { Button } from "@/ui/Button";
import { CheckList } from "@/ui/CheckList";
import { Dialog } from "@/ui/Dialog";
import { Notice } from "@/ui/Section";
import { checkItems } from "./checkItems";
import { LoginForm } from "./LoginForm";

interface ActivateDialogProps {
  readonly editor: Editor;
  readonly layout: Layout;
  readonly onClose: () => void;
  readonly onBackups: () => void;
}

/** The running zones on the wall. With another LED count the places are unknown and the zone centres stand in. */
function placeZones(zones: readonly Zone[], leds: readonly Led[], screen: Screen): Led[] {
  const [template] = leds;
  if (!template) return [];
  return zones.map((zone, index) => {
    const x = ((zone.hmin + zone.hmax) / 2) * screen.width;
    const y = ((zone.vmin + zone.vmax) / 2) * screen.height;
    const place = zones.length === leds.length ? leds[index] : { ...template, x, y };
    return { ...(place ?? template), ...zone, index, key: `${index}`, disabled: zone.disabled ?? false };
  });
}

function describe(leds: readonly Led[], running: readonly Zone[]): string {
  if (leds.length !== running.length) {
    return `Die LED-Anzahl ändert sich von ${running.length} auf ${leds.length}.`;
  }
  const changed = countDifferences(leds, running);
  if (changed === 0) return "Genau dieses Layout läuft bereits auf HyperHDR.";
  return `${changed} von ${ledText(leds.length)} lesen das Bild danach anders.`;
}

function useActivateLogic({ editor, layout }: ActivateDialogProps) {
  const { setup, wled, device } = editor;
  const { activate, running, loggedIn, status } = device;
  const leds = useMemo(() => compileLayout(setup, layout), [setup, layout]);
  const before = useMemo(() => placeZones(running ?? [], leds, setup.screen), [running, leds, setup]);
  const checks: LayoutCheck[] = checkLayout(leds, wled.count, wled.differing === 0);
  if (running && running.length !== leds.length && !wled.current) {
    const text = "HyperHDR lief bisher mit einer anderen LED-Anzahl, und WLED lässt sich gerade nicht prüfen.";
    checks.push({ level: "warning", text });
  }
  const identical = running !== null && running.length === leds.length && countDifferences(leds, running) === 0;
  const blocked = !loggedIn || !running || identical || checks.some((check) => check.level === "error");
  return { leds, before, running, checks, identical, blocked, loggedIn, status, activate };
}

function Done({ layout, onClose, onBackups }: ActivateDialogProps) {
  return (
    <>
      <div role="status" className="flex items-start gap-3">
        <CircleCheck aria-hidden size={28} className="shrink-0 text-white" />
        <div className="flex flex-col gap-1">
          <strong className="font-semibold text-[16px] text-white">„{layout.name}“ ist aktiv</strong>
          <p>HyperHDR hat das Layout übernommen. Das vorherige liegt in den Sicherungen.</p>
        </div>
      </div>
      <Notice>
        Ist die HyperHDR-Oberfläche noch in einem Tab offen, lade sie dort neu. Sonst überschreibt sie das Layout beim
        nächsten Speichern mit dem alten Stand.
      </Notice>
      <div className="flex flex-wrap gap-2">
        <Button variant="primary" onClick={onClose}>
          Fertig
        </Button>
        <Button onClick={onBackups}>Sicherungen öffnen</Button>
      </div>
    </>
  );
}

export function ActivateDialog(props: ActivateDialogProps) {
  const { editor, layout } = props;
  const logic = useActivateLogic(props);
  const { activate, status, running } = logic;
  const { screen } = editor.setup;
  const close = () => {
    if (!activate.isPending) props.onClose();
  };
  if (activate.isSuccess) {
    return (
      <Dialog title="Aktiv setzen" onClose={close}>
        <Done {...props} />
      </Dialog>
    );
  }
  return (
    <Dialog title={`„${layout.name}“ aktiv setzen`} onClose={close} wide>
      {status.isPending && <p>Frage HyperHDR nach dem laufenden Layout …</p>}
      {status.error && <Notice>{status.error.message}</Notice>}
      {running && (
        <>
          <div className="flex h-[250px] gap-3 max-[640px]:h-[420px] max-[640px]:flex-col">
            <Pane
              title={`Bisher: ${editor.device.runningLayout?.name ?? "nicht im Studio gespeichert"}`}
              layers={[{ leds: logic.before, dashed: false }]}
              screen={screen}
              picture={null}
            />
            <Pane title="Neu" layers={[{ leds: logic.leds, dashed: false }]} screen={screen} picture={null} />
          </div>
          <p className="font-medium text-white">{describe(logic.leds, running)}</p>
        </>
      )}
      <CheckList items={checkItems(logic.checks, editor.wled)} />
      {running && !logic.loggedIn && <LoginForm />}
      {activate.error && <Notice>{activate.error.message}</Notice>}
      <div className="flex flex-wrap items-center gap-2">
        <p className="flex-[1_1_300px]">
          {activate.isPending
            ? "Sicherung anlegen, Layout übertragen, Ergebnis prüfen …"
            : "Vor dem Übertragen wird das bisherige Layout automatisch gesichert."}
        </p>
        {status.error && (
          <Button loading={status.isFetching} onClick={() => void status.refetch()}>
            Erneut verbinden
          </Button>
        )}
        <Button disabled={activate.isPending} onClick={close}>
          Abbrechen
        </Button>
        <Button
          variant="primary"
          disabled={logic.blocked || editor.saving}
          loading={activate.isPending}
          onClick={() => activate.mutate(layout)}
        >
          Jetzt aktiv setzen
        </Button>
      </div>
    </Dialog>
  );
}
