import { ChevronLeft, ChevronRight } from "lucide-react";
import { plural } from "@/domain/format";
import { round4 } from "@/domain/geometry";
import type { Zone } from "@/domain/types";
import { Button } from "@/ui/Button";
import { NumberField } from "@/ui/Field";
import { Hint, Section } from "@/ui/Section";
import { type Color, cssColor, hexColor } from "./picture";
import type { Editor } from "./useEditorLogic";

const KEYS = ["hmin", "hmax", "vmin", "vmax"] as const;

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
      {KEYS.map((key) => {
        const value = selection[0]?.[key] ?? 0;
        const same = selection.every((led) => Math.abs(led[key] - value) < 5e-5);
        return (
          <NumberField
            key={`${key}${selection.map((led) => led.index).join()}`}
            label={key}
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
  const { selection, layout, layoutDraft, colors } = editor;
  const color = meanColor(
    colors,
    selection.map((led) => led.index),
  );
  const names = [...new Set(selection.map((led) => led.segmentName))].join(", ");
  const manual = selection.filter((led) => led.key in layout.manual);
  const reset = () => {
    const keys = new Set(manual.map((led) => led.key));
    const rest = Object.entries(layout.manual).filter(([key]) => !keys.has(key));
    layoutDraft.commit({ ...layout, manual: Object.fromEntries(rest) });
  };
  const overhang = selection.filter((led) => led.overhang).length;
  return (
    <>
      <div className="flex items-center gap-2.5">
        <span
          className="size-[30px] shrink-0 rounded-[3px] border border-edge-strong"
          style={{ background: color ? cssColor(color) : "transparent" }}
        />
        <div className="min-w-0">
          <div className="wrap-anywhere">{names}</div>
          <div className="num text-[12px] text-muted">{color ? hexColor(color) : "ohne Bild"}</div>
        </div>
      </div>
      <ZoneFields editor={editor} />
      <Hint>
        {manual.length > 0
          ? `${plural(manual.length, "Zone ist", "Zonen sind")} von Hand angepasst.`
          : "Ziehe die Zone auf der Leinwand oder ändere die Zahlen."}
        {overhang > 0 && ` ${plural(overhang, "LED liegt", "LEDs liegen")} neben der Leinwand.`}
      </Hint>
      <div className="flex flex-wrap gap-1.5">
        <Button disabled={manual.length === 0} onClick={reset}>
          Zurücksetzen
        </Button>
        <Button onClick={() => editor.select([])}>Auswahl aufheben</Button>
      </div>
    </>
  );
}

export function SelectionPanel({ editor }: { readonly editor: Editor }) {
  const { selection, leds } = editor;
  const [only] = selection;
  const title =
    selection.length === 0 ? "Auswahl" : selection.length === 1 ? `LED ${only?.index}` : `${selection.length} LEDs`;
  return (
    <Section>
      <div className="flex items-center gap-1.5">
        <h2 className="flex-1 font-semibold text-white">{title}</h2>
        <Button icon aria-label="Vorige LED" title="Vorige LED" onClick={() => editor.step(-1)}>
          <ChevronLeft aria-hidden size={14} />
        </Button>
        <Button icon aria-label="Nächste LED" title="Nächste LED" onClick={() => editor.step(1)}>
          <ChevronRight aria-hidden size={14} />
        </Button>
      </div>
      {selection.length > 0 ? (
        <SelectionDetails editor={editor} />
      ) : (
        <>
          <p className="text-soft">
            Klicke auf eine LED oder Zone. Mit Umschalt+Klick oder einem Rahmen um die Punkte wählst du mehrere aus.
          </p>
          <Button disabled={leds.length === 0} onClick={() => editor.select(leds.map((led) => led.index))}>
            Alle LEDs auswählen
          </Button>
        </>
      )}
    </Section>
  );
}
