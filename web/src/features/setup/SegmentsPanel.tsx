import { formatNumber, leds } from "@/domain/format";
import { directionText, SIDE_TEXT } from "@/domain/geometry";
import { diagonal, presentCount, RATIOS, resizeScreen } from "@/domain/setup";
import { type Ratio, SIDES } from "@/domain/types";
import { cn } from "@/lib/cn";
import { Button } from "@/ui/Button";
import { NumberField } from "@/ui/Field";
import { Hint, Section } from "@/ui/Section";
import { Segmented } from "@/ui/Segmented";
import type { SetupEditor } from "./useSetupLogic";

const RATIO_OPTIONS: readonly { value: Ratio; text: string }[] = [
  { value: "16:9", text: "16:9" },
  { value: "21:9", text: "21:9" },
  { value: "4:3", text: "4:3" },
  { value: "free", text: "Frei" },
];

function ScreenForm({ editor }: { readonly editor: SetupEditor }) {
  const { draft, commit } = editor;
  const { screen } = draft;
  const factor = screen.ratio === "free" ? screen.width / screen.height : RATIOS[screen.ratio];
  const setHeight = (height: number, ratio = screen.ratio) => {
    const width = ratio === "free" ? screen.width : height * RATIOS[ratio];
    commit(resizeScreen(draft, { width, height, ratio }), "screen");
  };
  const setWidth = (width: number) => {
    const height = screen.ratio === "free" ? screen.height : width / factor;
    commit(resizeScreen(draft, { ...screen, width, height }), "screen");
  };
  const setDiagonal = (value: number) => {
    const scale = value / diagonal(screen);
    commit(resizeScreen(draft, { ...screen, width: screen.width * scale, height: screen.height * scale }), "screen");
  };
  const limits = { decimals: 1, min: 10, max: 2000 };
  return (
    <Section title="Leinwand">
      <Segmented
        label="Seitenverhältnis"
        options={RATIO_OPTIONS}
        value={screen.ratio}
        onChange={(ratio) => setHeight(screen.height, ratio)}
      />
      <div className="grid grid-cols-3 items-start gap-2">
        <NumberField label="Breite (cm)" value={screen.width} onChange={setWidth} {...limits} />
        <NumberField label="Höhe (cm)" value={screen.height} onChange={setHeight} {...limits} />
        <NumberField label="Diagonale" value={diagonal(screen)} onChange={setDiagonal} {...limits} />
      </div>
      <Hint>Beim Ändern bleibt jedes Segment zur Leinwandmitte ausgerichtet.</Hint>
    </Section>
  );
}

export function SegmentsPanel({ editor, onStart }: { readonly editor: SetupEditor; readonly onStart: () => void }) {
  const { draft, segment: selected, pick, add } = editor;
  return (
    <>
      <ScreenForm editor={editor} />
      <Section title="Strip-Segmente">
        {draft.segments.length === 0 && (
          <>
            <p className="text-soft">Noch kein Segment. Füge unten eine Seite hinzu oder starte mit einer Vorlage.</p>
            <Button variant="primary" onClick={onStart}>
              Vorlage wählen
            </Button>
          </>
        )}
        <div className="flex flex-col gap-1">
          {draft.segments.map((segment) => (
            <Button
              key={segment.id}
              aria-current={segment.id === selected?.id}
              onClick={() => pick(segment.id)}
              className={cn(
                "flex-col items-start gap-0.5 whitespace-normal py-1.5 text-left",
                segment.id === selected?.id && "border-ink bg-hover",
              )}
            >
              <span className="wrap-anywhere font-semibold">{segment.name}</span>
              <span className="font-normal text-[12px] text-muted">
                {leds(presentCount(segment))}, {formatNumber(segment.length)} cm,{" "}
                {directionText(segment.side, segment.reversed)}
              </span>
            </Button>
          ))}
        </div>
        <div className="flex flex-col gap-1 text-[12px] text-muted">
          Segment hinzufügen
          <div className="grid grid-cols-4 gap-1">
            {SIDES.map((side) => (
              <Button key={side} onClick={() => add(side)} className="px-1">
                {SIDE_TEXT[side].name}
              </Button>
            ))}
          </div>
        </div>
      </Section>
    </>
  );
}
