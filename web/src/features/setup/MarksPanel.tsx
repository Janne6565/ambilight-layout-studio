import { Circle, X } from "lucide-react";
import { leds } from "@/domain/format";
import { SIDE_TEXT } from "@/domain/geometry";
import { cn } from "@/lib/cn";
import { Button } from "@/ui/Button";
import { NumberField } from "@/ui/Field";
import { Hint, Panel } from "@/ui/Section";
import type { SegmentPartProps } from "./SegmentDetails";

type LedState = "present" | "missing" | "off";

const STATES = [
  { value: "present", text: "Vorhanden", icon: <Circle aria-hidden size={14} fill="currentColor" /> },
  { value: "missing", text: "Fehlt, nicht mitzählen", icon: <X aria-hidden size={14} strokeWidth={2.4} /> },
  { value: "off", text: "Immer aus, mitzählen", icon: <Circle aria-hidden size={14} strokeWidth={2.4} /> },
] as const;

function useMarksLogic({ editor, segment }: SegmentPartProps) {
  const { marked, draft, commit } = editor;
  const all = (list: readonly number[]) => marked.length > 0 && marked.every((k) => list.includes(k));
  const none = marked.every((k) => !segment.missing.includes(k) && !segment.off.includes(k));
  const isPresent = marked.length > 0 && none;
  const state = all(segment.missing) ? "missing" : all(segment.off) ? "off" : isPresent ? "present" : null;
  const setState = (next: LedState) => {
    const without = (list: readonly number[]) => list.filter((k) => !marked.includes(k));
    const missing = next === "missing" ? [...without(segment.missing), ...marked] : without(segment.missing);
    const off = next === "off" ? [...without(segment.off), ...marked] : without(segment.off);
    if (missing.length >= segment.count) return editor.toast("Lösche das Segment, wenn keine LED vorhanden ist.");
    const sorted = { missing: missing.sort((a, b) => a - b), off: off.sort((a, b) => a - b) };
    commit({ ...draft, segments: draft.segments.map((s) => (s.id === segment.id ? { ...s, ...sorted } : s)) });
  };
  const [only] = marked;
  const current =
    marked.length === 1 ? editor.leds.find((led) => led.segmentId === segment.id && led.k === only) : undefined;
  return { state, setState, only, current };
}

/** LEDs that are broken, covered or cut off. */
export function MarksPanel(props: SegmentPartProps) {
  const { marked, setMarked } = props.editor;
  const { count, side } = props.segment;
  const { state, setState, only, current } = useMarksLogic(props);
  const signal =
    current &&
    (current.index === null ? "Diese LED bekommt kein Signal." : `Im Datensignal ist das LED ${current.index}.`);
  return (
    <Panel title={marked.length > 0 ? `${leds(marked.length)} markiert` : "Einzelne LEDs"} className="gap-2.5">
      <Hint>
        {signal ??
          "Klicke im ausgewählten Segment auf eine LED. Mit Umschalt markierst du bis dorthin, mit Strg oder Cmd einzeln dazu."}
      </Hint>
      <NumberField
        label={`Nummer, von ${SIDE_TEXT[side].start} gezählt`}
        value={marked.length === 1 && only !== undefined ? only + 1 : null}
        placeholder={marked.length > 1 ? "mehrere" : "keine"}
        min={1}
        max={count}
        onChange={(value) => setMarked([value - 1])}
      />
      {/* biome-ignore lint/a11y/useSemanticElements: a fieldset would need a visible legend */}
      <div role="group" aria-label="Zustand" className="flex flex-col gap-1">
        {STATES.map(({ value, text, icon }) => (
          <Button
            key={value}
            aria-pressed={state === value}
            disabled={marked.length === 0}
            onClick={() => setState(value)}
            className={cn("justify-start gap-3 bg-transparent px-3.5 font-medium", state === value && "bg-raised")}
          >
            {icon}
            {text}
          </Button>
        ))}
      </div>
    </Panel>
  );
}
