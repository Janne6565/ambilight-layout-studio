import { ChevronLeft, ChevronRight } from "lucide-react";
import { round4 } from "@/domain/geometry";
import type { Zone } from "@/domain/types";
import { Button } from "@/ui/Button";
import { NumberField } from "@/ui/Field";
import { Panel, Title } from "@/ui/Section";
import { type Color, cssColor, hexColor } from "./picture";
import type { Editor } from "./useEditorLogic";

const KEYS = [
  { key: "hmin", label: "Links" },
  { key: "hmax", label: "Rechts" },
  { key: "vmin", label: "Oben" },
  { key: "vmax", label: "Unten" },
] as const;

function meanColor(colors: readonly Color[] | null, indices: readonly number[]): Color | null {
  if (!colors || indices.length === 0) return null;
  const mean = (channel: 0 | 1 | 2) =>
    Math.round(indices.reduce((sum, index) => sum + (colors[index]?.[channel] ?? 0), 0) / indices.length);
  return [mean(0), mean(1), mean(2)];
}

function ZoneFields({ editor }: { readonly editor: Editor }) {
  const { selection } = editor;
  const set = (key: keyof Zone, value: number) => {
    const zones = selection.map(({ key: led, hmin, hmax, vmin, vmax }) => [
      led,
      { hmin, hmax, vmin, vmax, [key]: round4(value) },
    ]);
    editor.setZones(Object.fromEntries(zones), `${key}${selection.map((led) => led.index).join()}`);
  };
  return (
    <div className="grid grid-cols-2 gap-2">
      {KEYS.map(({ key, label }) => {
        const value = selection[0]?.[key] ?? 0;
        const same = selection.every((led) => Math.abs(led[key] - value) < 5e-5);
        return (
          <NumberField
            key={`${key}${selection.map((led) => led.index).join()}`}
            label={label}
            code={key}
            value={same ? value : null}
            placeholder="gemischt"
            decimals={4}
            min={0}
            max={1}
            step={0.01}
            onChange={(next) => set(key, next)}
          />
        );
      })}
    </div>
  );
}

function SelectionDetails({ editor }: { readonly editor: Editor }) {
  const { selection, layout, layoutDraft } = editor;
  const manual = selection.filter((led) => led.key in layout.manual);
  const reset = () => {
    const keys = new Set(manual.map((led) => led.key));
    const rest = Object.entries(layout.manual).filter(([key]) => !keys.has(key));
    layoutDraft.commit({ ...layout, manual: Object.fromEntries(rest) });
  };
  return (
    <>
      <ZoneFields editor={editor} />
      <div className="flex gap-2">
        <Button className="flex-1 px-2" disabled={manual.length === 0} onClick={reset}>
          Zurücksetzen
        </Button>
        <Button className="flex-1 px-2" onClick={() => editor.select([])}>
          Aufheben
        </Button>
      </div>
    </>
  );
}

function SelectionHead({ editor }: { readonly editor: Editor }) {
  const { selection, colors, step } = editor;
  const [only] = selection;
  const color = meanColor(
    colors,
    selection.map((led) => led.index),
  );
  const title =
    selection.length === 0 ? "Auswahl" : selection.length === 1 ? `LED ${only?.index}` : `${selection.length} LEDs`;
  const names = [...new Set(selection.map((led) => led.segmentName))].join(", ");
  const info = selection.length === 0 ? "Nichts ausgewählt" : `${names}, ${color ? hexColor(color) : "ohne Bild"}`;
  return (
    <div className="flex items-center gap-1.5">
      <span
        aria-hidden
        className="mr-1.5 size-12 shrink-0 rounded-[18px] bg-raised"
        style={color ? { background: cssColor(color) } : undefined}
      />
      <div className="min-w-0 flex-1">
        <Title>{title}</Title>
        <div className="wrap-anywhere text-[13px] text-muted">{info}</div>
      </div>
      <Button icon className="size-10" aria-label="Vorige LED" title="Vorige LED" onClick={() => step(-1)}>
        <ChevronLeft aria-hidden size={18} />
      </Button>
      <Button icon className="size-10" aria-label="Nächste LED" title="Nächste LED" onClick={() => step(1)}>
        <ChevronRight aria-hidden size={18} />
      </Button>
    </div>
  );
}

export function SelectionPanel({ editor }: { readonly editor: Editor }) {
  const { selection, leds } = editor;
  return (
    <Panel>
      <SelectionHead editor={editor} />
      {selection.length > 0 ? (
        <SelectionDetails editor={editor} />
      ) : (
        <>
          <p className="text-pretty text-dim">
            Klicke auf eine LED oder ziehe einen Rahmen um mehrere. Mit Umschalt kommen weitere dazu.
          </p>
          <Button disabled={leds.length === 0} onClick={() => editor.select(leds.map((led) => led.index))}>
            Alle LEDs auswählen
          </Button>
        </>
      )}
    </Panel>
  );
}
