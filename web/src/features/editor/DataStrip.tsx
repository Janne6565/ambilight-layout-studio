import type { PointerEvent } from "react";
import { clamp } from "@/domain/geometry";
import type { Led } from "@/domain/types";
import type { Run } from "@/features/shared/StripParts";
import { colorAt } from "@/features/shared/WallParts";
import { cn } from "@/lib/cn";
import type { Editor } from "./useEditorLogic";
import { useShownColors } from "./useLiveColors";

/** Inner distance of the bar, in pixels. */
const PADDING = 9;

interface RunStripProps {
  readonly editor: Editor;
  readonly run: Run;
}

function StripLeds({ editor, leds }: { readonly editor: Editor; readonly leds: readonly Led[] }) {
  const { hovered, selected } = editor;
  const { colors, fromDevice } = useShownColors(editor);
  return leds.map((led) => {
    const marked = led.index === hovered || selected.includes(led.index);
    const shown = colorAt(led, colors);
    const own = colorAt(led, editor.colors);
    return (
      <span
        key={led.key}
        className={cn(
          "min-w-0 flex-1 rounded-sm",
          marked ? "h-7 shadow-[0_0_0_1.5px_var(--color-accent)]" : fromDevice ? "h-6" : "h-4.5",
        )}
        style={{ background: fromDevice ? `linear-gradient(${shown} 52%, #131214 52% 62%, ${own} 62%)` : shown }}
      />
    );
  });
}

function RunStrip({ editor, run }: RunStripProps) {
  const { selected, select, setHovered } = editor;
  const leds = editor.leds.slice(run.from, run.to + 1);
  const indexAt = (event: PointerEvent) => {
    const { left, width } = event.currentTarget.getBoundingClientRect();
    const share = (event.clientX - left - PADDING) / (width - 2 * PADDING);
    return run.from + clamp(Math.floor(share * leds.length), 0, leds.length - 1);
  };
  const press = (event: PointerEvent) => {
    const index = indexAt(event);
    const adding = event.shiftKey || event.ctrlKey || event.metaKey || editor.view.multi;
    if (!adding) return select([index]);
    select(selected.includes(index) ? selected.filter((i) => i !== index) : [...selected, index]);
  };
  return (
    <div className="flex min-w-0 flex-col gap-1.5 narrow:flex-none!" style={{ flex: `${leds.length} 1 0` }}>
      <button
        type="button"
        title={`${run.name} auswählen`}
        onClick={() => select(leds.map((led) => led.index))}
        className="flex min-h-7 max-w-full items-center gap-2 self-start whitespace-nowrap rounded-[14px] px-2.5 font-semibold"
      >
        <span className="truncate">{run.name}</span>
        <span className="font-medium text-muted">
          {run.from}–{run.to}
        </span>
      </button>
      <div
        className="flex h-[34px] cursor-pointer touch-pan-y items-center gap-px rounded-full bg-ground px-[9px]"
        onPointerMove={(event) => setHovered(indexAt(event))}
        onPointerLeave={() => setHovered(null)}
        onPointerDown={press}
      >
        <StripLeds editor={editor} leds={leds} />
      </div>
    </div>
  );
}

function SourceNote({ editor }: { readonly editor: Editor }) {
  const { fromDevice } = useShownColors(editor);
  if (!fromDevice || !editor.colors) return null;
  return (
    <p className="absolute top-4 right-7 text-[13px] text-muted narrow:static">oben HyperHDR, unten dieses Layout</p>
  );
}

/** All LEDs in data order. With live colours, the lower half shows the computed ones. */
export function DataStrip({ editor }: { readonly editor: Editor }) {
  if (editor.runs.length === 0) return null;
  return (
    <section
      aria-label="Strip in Datenreihenfolge"
      className="relative z-2 flex gap-2.5 rounded-[28px] bg-panel/92 px-4 pt-3 pb-3.5 narrow:flex-col"
    >
      <SourceNote editor={editor} />
      {editor.runs.map((run) => (
        <RunStrip key={`${run.key}${run.from}`} editor={editor} run={run} />
      ))}
    </section>
  );
}
