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
import { Notice } from "@/ui/Section";
import { Segmented } from "@/ui/Segmented";
import { LedDot } from "./SetupCanvas";
import type { SetupEditor } from "./useSetupLogic";

const CHOICES = (Object.keys(REBUILD_TEXT) as RebuildChoice[]).map((value) => ({ value, text: REBUILD_TEXT[value] }));

interface PreviewProps {
  readonly title: string;
  readonly setup: Setup;
  readonly color?: string;
}

function Preview({ title, setup, color }: PreviewProps) {
  const dots = useMemo(() => setupLeds(setup), [setup]);
  const { screen } = setup;
  return (
    <figure className="min-w-0 rounded-3xl bg-well p-3.5">
      <figcaption className="flex justify-between font-semibold">
        {title}
        <span className="font-medium text-muted">{leds(totalLeds(setup))}</span>
      </figcaption>
      <svg
        viewBox={viewBoxFor(screen, dots, { x: 16, y: 24 })}
        role="img"
        aria-label={title}
        className="block h-[190px] w-full"
      >
        <rect width={screen.width} height={screen.height} rx={4} fill="#2b2a2e" />
        {dots.map((led) => (
          <LedDot key={`${led.segmentId}${led.k}`} led={led} color={color} />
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
    <div className="flex flex-wrap items-center gap-x-4 gap-y-2.5 rounded-[22px] bg-tile py-3.5 pr-3.5 pl-4.5">
      <div className="min-w-0 flex-[1_1_260px]">
        <div className="wrap-anywhere font-semibold">{layout.name}</div>
        <div className="text-[13px] text-dim">{choiceText(props)}</div>
      </div>
      {asks ? (
        <Segmented
          label={layout.name}
          options={CHOICES}
          value={choice}
          onChange={onChange}
          className="bg-[#1b1a1d] *:px-3.5"
        />
      ) : (
        <span className="font-semibold text-[13px] text-ok">Automatisch</span>
      )}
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
    <Dialog title="Umbau prüfen" className="max-w-[860px]" onClose={onClose}>
      {errors.length > 0 && (
        <Notice>
          <strong>Noch nicht übernehmbar.</strong> {errors.map((error) => error.text).join(" ")}
        </Notice>
      )}
      <div className="grid grid-cols-[repeat(auto-fit,minmax(min(260px,100%),1fr))] gap-3">
        <Preview title="Vorher" setup={before} />
        <Preview title="Nachher" setup={after} color="#ffbd8a" />
      </div>
      <div className="overflow-x-auto">
        <table className="w-full min-w-[480px] text-left">
          <thead className="text-muted">
            <tr>
              {["Geändert", "Vorher", "Nachher"].map((text) => (
                <th key={text} scope="col" className="pr-3 pb-2 font-medium first:w-[24%]">
                  {text}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {describeChanges(before, after).map((row) => (
              <tr key={row.name} className="border-raised border-t align-top *:py-2.5">
                <th scope="row" className="pr-3 font-semibold">
                  {row.name}
                </th>
                <td className="pr-3 text-dim">{row.before}</td>
                <td>{row.after}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {affected && (
        <div className="flex flex-col gap-2">
          <h3 className="font-bold text-[16px]">Auswirkung auf die Layouts</h3>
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
      <div className="flex flex-wrap items-center gap-2">
        <p className="flex-[1_1_260px] text-pretty text-[13px] text-dim">
          Ändert nur die gespeicherten Daten. WLED gleichst du danach unter Verkabelung an.
          {layoutDirty && " Deine offenen Änderungen am Layout werden dabei mitgespeichert."}
        </p>
        <Button variant="raised" size="large" onClick={onClose}>
          Weiter bearbeiten
        </Button>
        <Button
          variant="primary"
          size="large"
          loading={saving}
          disabled={errors.length > 0}
          onClick={() => void apply()}
        >
          Umbau übernehmen
        </Button>
      </div>
    </Dialog>
  );
}
