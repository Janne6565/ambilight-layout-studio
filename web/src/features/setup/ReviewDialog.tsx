import { useMemo, useState } from "react";
import { leds, plural } from "@/domain/format";
import { customZoneCount } from "@/domain/layout";
import {
  applyRebuild,
  describeChanges,
  geometryChanged,
  keepZones,
  REBUILD_TEXT,
  type RebuildChoice,
} from "@/domain/rebuild";
import { setupLeds, totalLeds } from "@/domain/setup";
import type { Layout, Setup } from "@/domain/types";
import { viewBoxFor } from "@/features/shared/StripParts";
import { Button } from "@/ui/Button";
import { Dialog } from "@/ui/Dialog";
import { Badge, Notice } from "@/ui/Section";
import { Segmented } from "@/ui/Segmented";
import { LedDot } from "./SetupCanvas";
import type { SetupEditor } from "./useSetupLogic";

const CHOICES = (Object.keys(REBUILD_TEXT) as RebuildChoice[]).map((value) => ({ value, text: REBUILD_TEXT[value] }));

function Preview({ title, setup }: { readonly title: string; readonly setup: Setup }) {
  const dots = useMemo(() => setupLeds(setup), [setup]);
  const { screen } = setup;
  return (
    <figure className="min-w-0 rounded-[3px] border border-edge bg-ground p-3">
      <figcaption className="flex items-baseline gap-2.5">
        <strong className="flex-1 font-semibold text-white">{title}</strong>
        <span className="num font-medium text-[26px]/none text-white">{totalLeds(setup)}</span>
        <span className="text-[12px] text-muted">LEDs</span>
      </figcaption>
      <svg
        viewBox={viewBoxFor(screen, dots, { x: 14, y: 26 })}
        role="img"
        aria-label={title}
        className="mt-2 h-[190px] w-full"
      >
        <rect width={screen.width} height={screen.height} fill="#17191a" stroke="#7c8389" strokeWidth={0.6} />
        {dots.map((led) => (
          <LedDot key={`${led.segmentId}${led.k}`} led={led} />
        ))}
      </svg>
    </figure>
  );
}

interface LayoutChoiceProps {
  readonly layout: Layout;
  readonly before: Setup;
  readonly after: Setup;
  readonly choice: RebuildChoice;
  readonly onChange: (choice: RebuildChoice) => void;
}

function choiceText({ layout, before, after, choice }: Omit<LayoutChoiceProps, "onChange">): string {
  const custom = customZoneCount(layout);
  if (custom === 0) return `Wird für ${leds(totalLeds(after))} neu berechnet. Modus und Regler bleiben.`;
  if (choice === "recompute")
    return `Alle Zonen werden neu berechnet, ${plural(custom, "eigene Zone entfällt", "eigene Zonen entfallen")}.`;
  if (choice === "copy")
    return "Der alte Stand bleibt samt altem Aufbau als Kopie erhalten, das Layout wird neu berechnet.";
  const { lost } = keepZones(layout, before, after);
  const rest = lost > 0 ? `, ${lost} passen nicht mehr und werden neu berechnet` : "";
  return `${custom - lost} von ${plural(custom, "eigenen Zone", "eigenen Zonen")} bleiben${rest}.`;
}

function LayoutChoice(props: LayoutChoiceProps) {
  const { layout, choice, onChange } = props;
  const asks = customZoneCount(layout) > 0;
  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-2 rounded-[3px] border border-edge px-3 py-2.5">
      <div className="min-w-0 flex-[1_1_260px]">
        <strong className="wrap-anywhere font-semibold text-white">{layout.name}</strong>
        <div className="text-[12px] text-soft">{choiceText(props)}</div>
      </div>
      <Badge solid={asks}>{asks ? "Bitte prüfen" : "Automatisch"}</Badge>
      {asks && <Segmented label={layout.name} options={CHOICES} value={choice} onChange={onChange} />}
    </div>
  );
}

interface ReviewDialogProps {
  readonly editor: SetupEditor;
  readonly onClose: () => void;
}

export function ReviewDialog({ editor, onClose }: ReviewDialogProps) {
  const { setup: before, draft: after, workspace, checks, layoutDraft, layoutDirty, saving } = editor;
  const [choices, setChoices] = useState<Readonly<Record<string, RebuildChoice>>>({});
  const errors = checks.filter((check) => check.level === "error");
  const affected = geometryChanged(before, after);
  const open = layoutDraft.value;
  // Unsaved layout changes come along, otherwise the rebuild would silently drop them.
  const layouts = editor.layouts.map((layout) => (layout.id === open.id ? open : layout));

  const apply = async () => {
    const current = {
      ...workspace,
      layouts: workspace.layouts.map((layout) => (layout.id === open.id ? open : layout)),
    };
    const next = applyRebuild(current, after, choices);
    const message = `Umbau übernommen, ${leds(totalLeds(after))}. An den Geräten hat sich nichts geändert.`;
    if (await editor.replace(next, message, open.id)) onClose();
  };
  return (
    <Dialog title="Umbau prüfen" wide onClose={onClose}>
      {errors.length > 0 && (
        <Notice>
          <strong>Noch nicht übernehmbar.</strong> {errors.map((error) => error.text).join(" ")}
        </Notice>
      )}
      <div className="grid grid-cols-2 gap-4 max-[640px]:grid-cols-1">
        <Preview title="Vorher" setup={before} />
        <Preview title="Nachher" setup={after} />
      </div>
      <div className="overflow-x-auto">
        <table className="w-full min-w-[560px] text-left text-[12px]">
          <thead className="text-muted">
            <tr className="border-line border-b">
              {["Geändert", "Vorher", "Nachher"].map((text) => (
                <th key={text} scope="col" className="py-1.5 pr-3 font-normal">
                  {text}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {describeChanges(before, after).map((row) => (
              <tr key={row.name} className="border-line border-b align-top last:border-b-0">
                <th scope="row" className="py-1.5 pr-3 font-semibold text-white">
                  {row.name}
                </th>
                <td className="py-1.5 pr-3">{row.before}</td>
                <td className="py-1.5">{row.after}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {affected && (
        <div className="flex flex-col gap-2">
          <h2 className="font-semibold text-white">Auswirkung auf die Layouts</h2>
          {layouts.map((layout) => (
            <LayoutChoice
              key={layout.id}
              layout={layout}
              before={before}
              after={after}
              choice={choices[layout.id] ?? "keep"}
              onChange={(choice) => setChoices({ ...choices, [layout.id]: choice })}
            />
          ))}
        </div>
      )}
      <div className="flex flex-wrap items-center gap-2.5">
        <p className="flex-[1_1_300px]">
          Das Übernehmen ändert nur die gespeicherten Daten, HyperHDR und WLED bleiben unverändert.
          {layoutDirty && " Deine offenen Änderungen am Layout werden dabei mitgespeichert."}
        </p>
        <Button onClick={onClose}>Weiter bearbeiten</Button>
        <Button variant="primary" loading={saving} disabled={errors.length > 0} onClick={() => void apply()}>
          Umbau übernehmen
        </Button>
      </div>
    </Dialog>
  );
}
