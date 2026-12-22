import { Plus } from "lucide-react";
import { formatNumber, leds } from "@/domain/format";
import { SIDE_TEXT } from "@/domain/geometry";
import { diagonal, presentCount, RATIOS, resizeScreen } from "@/domain/setup";
import { type Ratio, SIDES } from "@/domain/types";
import { cn } from "@/lib/cn";
import { Button } from "@/ui/Button";
import { NumberField } from "@/ui/Field";
import { Title } from "@/ui/Section";
import { SideArt } from "./SideArt";
import type { SetupEditor } from "./useSetupLogic";

const RATIO_OPTIONS: readonly { value: Ratio; text: string }[] = [
  { value: "16:9", text: "16:9" },
  { value: "21:9", text: "21:9" },
  { value: "4:3", text: "4:3" },
  { value: "free", text: "Frei" },
];

export const dashedClass = "border-[1.5px] border-edge border-dashed bg-transparent";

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
  const limits = { decimals: 1, min: 10, max: 2000, className: "px-3" };
  return (
    <div className="flex flex-col gap-2.5">
      <div className="flex items-baseline justify-between">
        <Title>Leinwand</Title>
        <span className="text-[13px] text-muted">Maße in cm</span>
      </div>
      {/* biome-ignore lint/a11y/useSemanticElements: a fieldset would need a visible legend */}
      <div role="group" aria-label="Seitenverhältnis" className="flex gap-1.5">
        {RATIO_OPTIONS.map(({ value, text }) => (
          <Button
            key={value}
            size="small"
            className="min-h-[38px] flex-1 px-0"
            pressed={screen.ratio === value}
            onClick={() => setHeight(screen.height, value)}
          >
            {text}
          </Button>
        ))}
      </div>
      <div className="grid grid-cols-3 items-start gap-1.5">
        <NumberField label="Breite" value={screen.width} onChange={setWidth} {...limits} />
        <NumberField label="Höhe" value={screen.height} onChange={setHeight} {...limits} />
        <NumberField label="Diagonale" value={diagonal(screen)} onChange={setDiagonal} {...limits} />
      </div>
    </div>
  );
}

function SegmentList({ editor }: { readonly editor: SetupEditor }) {
  const { draft, segment: selected, pick } = editor;
  if (draft.segments.length === 0) {
    return (
      <p className="text-pretty text-dim">
        Noch kein Segment. Füge unten eine Seite hinzu, oder öffne oben links das Aufbau-Menü und wähle eine Vorlage.
      </p>
    );
  }
  return draft.segments.map((segment) => (
    <button
      key={segment.id}
      type="button"
      aria-pressed={segment.id === selected?.id}
      onClick={() => pick(segment.id)}
      className={cn(
        "flex items-center gap-3 rounded-[20px] bg-card p-2.5 text-left text-dim",
        segment.id === selected?.id && "bg-accent-wash text-accent inset-ring-2 inset-ring-accent",
      )}
    >
      <SideArt side={segment.side} />
      <span className="min-w-0 flex-1">
        <span className="wrap-anywhere block font-semibold text-ink">{segment.name}</span>
        <span className="block text-[13px] text-muted">
          {leds(presentCount(segment))}, {formatNumber(segment.length)} cm
        </span>
      </span>
    </button>
  ));
}

export function SegmentsPanel({ editor }: { readonly editor: SetupEditor }) {
  return (
    <>
      <ScreenForm editor={editor} />
      <div className="flex flex-col gap-1.5">
        <Title className="mb-1">Segmente</Title>
        <SegmentList editor={editor} />
        {/* biome-ignore lint/a11y/useSemanticElements: a fieldset would need a visible legend */}
        <div role="group" aria-label="Segment hinzufügen" className="flex gap-1.5 pt-1">
          {SIDES.map((side) => (
            <Button
              key={side}
              size="small"
              title="Segment hinzufügen"
              onClick={() => editor.add(side)}
              className={cn(dashedClass, "min-h-10 flex-auto gap-0.5 px-1 font-medium text-soft")}
            >
              <Plus aria-hidden size={13} />
              {SIDE_TEXT[side].name}
            </Button>
          ))}
        </div>
      </div>
    </>
  );
}
