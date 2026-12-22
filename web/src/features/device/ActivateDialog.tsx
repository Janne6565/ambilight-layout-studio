import { Check } from "lucide-react";
import { useMemo } from "react";
import { checkLayout } from "@/domain/checks";
import { countDifferences } from "@/domain/exchange";
import { leds as ledText } from "@/domain/format";
import { compileLayout } from "@/domain/layout";
import type { Layout, LayoutCheck, Led, Screen, Zone } from "@/domain/types";
import type { Editor } from "@/features/editor/useEditorLogic";
import { Button } from "@/ui/Button";
import { CheckList } from "@/ui/CheckList";
import { Dialog } from "@/ui/Dialog";
import { Notice } from "@/ui/Section";
import { checkItems } from "./checkItems";
import { LayoutFigure } from "./LayoutFigure";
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
  const comparable = running !== null && running.length === leds.length;
  const changed = new Set(
    comparable ? leds.filter((led) => countDifferences([led], running.slice(led.index, led.index + 1)) > 0) : [],
  );
  return { leds, before, changed, running, checks, identical, blocked, loggedIn, status, activate };
}

function Done({ onClose, onBackups }: ActivateDialogProps) {
  return (
    <>
      <div role="status" className="flex items-center gap-4">
        <span className="grid size-13 shrink-0 place-items-center rounded-full bg-ok-wash text-ok">
          <Check aria-hidden size={26} strokeWidth={2.2} />
        </span>
        <p className="text-pretty text-soft">
          HyperHDR hat das Layout übernommen. Das vorherige liegt in den Sicherungen.
        </p>
      </div>
      <Notice>
        Ist die HyperHDR-Oberfläche noch in einem Tab offen, lade sie dort neu. Sonst überschreibt sie das Layout beim
        nächsten Speichern mit dem alten Stand.
      </Notice>
      <div className="flex flex-wrap justify-end gap-2">
        <Button variant="raised" size="large" onClick={onBackups}>
          Sicherungen öffnen
        </Button>
        <Button variant="primary" size="large" onClick={onClose}>
          Fertig
        </Button>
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
      <Dialog title={`„${layout.name}“ ist aktiv`} onClose={close}>
        <Done {...props} />
      </Dialog>
    );
  }
  return (
    <Dialog title={`„${layout.name}“ aktiv setzen`} onClose={close} className="max-w-[900px]">
      {status.isPending && <p>Frage HyperHDR nach dem laufenden Layout …</p>}
      {status.error && <Notice>{status.error.message}</Notice>}
      {running && (
        <>
          <div className="grid grid-cols-[repeat(auto-fit,minmax(min(260px,100%),1fr))] gap-3">
            <LayoutFigure
              title="Bisher"
              name={editor.device.runningLayout?.name ?? "nicht im Studio gespeichert"}
              leds={logic.before}
              screen={screen}
            />
            <LayoutFigure title="Neu" name={layout.name} leds={logic.leds} changed={logic.changed} screen={screen} />
          </div>
          <p className="font-semibold text-[16px]">{describe(logic.leds, running)}</p>
        </>
      )}
      <CheckList items={checkItems(logic.checks, editor.wled, undefined, "bg-raised")} />
      {running && !logic.loggedIn && <LoginForm />}
      {activate.error && <Notice>{activate.error.message}</Notice>}
      <div className="flex flex-wrap items-center gap-2">
        <p aria-live="polite" className="flex-[1_1_260px] text-pretty text-[13px] text-dim">
          {activate.isPending
            ? "Sicherung anlegen, Layout übertragen, Ergebnis prüfen …"
            : "Vor dem Übertragen wird das bisherige Layout automatisch gesichert."}
        </p>
        {status.error && (
          <Button variant="raised" size="large" loading={status.isFetching} onClick={() => void status.refetch()}>
            Erneut verbinden
          </Button>
        )}
        <Button variant="raised" size="large" disabled={activate.isPending} onClick={close}>
          Abbrechen
        </Button>
        <Button
          variant="primary"
          size="large"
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
