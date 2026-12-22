import { ArrowLeftRight } from "lucide-react";
import { formatNumber, leds } from "@/domain/format";
import { directionText, edgeLength, SIDE_TEXT } from "@/domain/geometry";
import { duplicateSegment, splitSegment } from "@/domain/setup";
import { type Segment, type SegmentValue, SIDES } from "@/domain/types";
import { Button } from "@/ui/Button";
import { Label, NumberField, TextField } from "@/ui/Field";
import { Hint, Section } from "@/ui/Section";
import { Segmented } from "@/ui/Segmented";
import type { SetupEditor } from "./useSetupLogic";

const SIDE_OPTIONS = SIDES.map((value) => ({ value, text: SIDE_TEXT[value].name }));
const COMPUTED_OPTIONS: readonly { value: SegmentValue; text: string }[] = [
  { value: "count", text: "LEDs" },
  { value: "density", text: "LEDs/m" },
  { value: "length", text: "Länge" },
];

interface PartProps {
  readonly editor: SetupEditor;
  readonly segment: Segment;
}

function Measurements({ editor, segment }: PartProps) {
  const { changeSegment, resize, draft } = editor;
  const { id, computed, side, position, length } = segment;
  const change = (patch: Partial<Segment>) => changeSegment(id, patch);
  const edge = edgeLength(draft.screen, side);
  const text = SIDE_TEXT[side];
  return (
    <>
      <div className="flex flex-col gap-1 text-[12px] text-muted">
        Berechneter Wert
        <Segmented
          label="Berechneter Wert"
          options={COMPUTED_OPTIONS}
          value={computed}
          onChange={(value) => change({ computed: value })}
        />
      </div>
      <div className="grid grid-cols-3 items-start gap-2">
        <NumberField
          label="LEDs"
          value={segment.count}
          min={1}
          max={5000}
          computed={computed === "count"}
          onChange={(count) => resize(id, { count })}
        />
        <NumberField
          label="LEDs/m"
          value={segment.density}
          decimals={1}
          min={1}
          max={1000}
          computed={computed === "density"}
          onChange={(density) => resize(id, { density })}
        />
        <NumberField
          label="Länge (cm)"
          value={length}
          decimals={1}
          min={1}
          max={5000}
          computed={computed === "length"}
          onChange={(value) => resize(id, { length: value })}
        />
      </div>
      <div className="grid grid-cols-2 items-start gap-2">
        <NumberField
          label={`Überhang ${text.start} (cm)`}
          value={-position}
          decimals={1}
          onChange={(value) => change({ position: -value })}
        />
        <NumberField
          label={`Überhang ${text.end} (cm)`}
          value={position + length - edge}
          decimals={1}
          onChange={(value) => change({ position: value + edge - length })}
        />
      </div>
      <Hint>Ein negativer Überhang heißt, dass der Strip erst innerhalb der Leinwand beginnt.</Hint>
    </>
  );
}

function Marks({ editor, segment }: PartProps) {
  const { marked, setMarked, leds: all, draft, commit } = editor;
  const own = all.filter((led) => led.segmentId === segment.id);
  const [only] = marked;
  const current = marked.length === 1 ? own.find((led) => led.k === only) : undefined;
  const isMissing = marked.length > 0 && marked.every((k) => segment.missing.includes(k));
  const isOff = marked.length > 0 && marked.every((k) => segment.off.includes(k));
  const set = (state: "present" | "missing" | "off") => {
    const without = (list: readonly number[]) => list.filter((k) => !marked.includes(k));
    const missing = state === "missing" ? [...without(segment.missing), ...marked] : without(segment.missing);
    const off = state === "off" ? [...without(segment.off), ...marked] : without(segment.off);
    if (missing.length >= segment.count) return editor.toast("Lösche das Segment, wenn keine LED vorhanden ist.");
    const sorted = { missing: missing.sort((a, b) => a - b), off: off.sort((a, b) => a - b) };
    commit({ ...draft, segments: draft.segments.map((s) => (s.id === segment.id ? { ...s, ...sorted } : s)) });
  };
  const text = SIDE_TEXT[segment.side];
  return (
    <Section title={marked.length > 0 ? `${leds(marked.length)} markiert` : "Einzelne LEDs"}>
      <Hint>
        Klicke im ausgewählten Segment auf eine LED. Mit Umschalt markierst du bis dorthin, mit Strg oder Cmd einzeln
        dazu.
      </Hint>
      <NumberField
        label={`LED Nr. (von ${text.start}, ab 1)`}
        value={marked.length === 1 && only !== undefined ? only + 1 : null}
        placeholder={marked.length > 1 ? "mehrere" : "keine"}
        min={1}
        max={segment.count}
        onChange={(value) => setMarked([value - 1])}
      />
      {current && (
        <Hint>
          {current.index === null ? "Diese LED bekommt kein Signal." : `Im Datensignal ist das LED ${current.index}.`}
        </Hint>
      )}
      <div className="flex flex-col gap-1">
        <Button
          disabled={marked.length === 0}
          pressed={marked.length > 0 && !isMissing && !isOff}
          onClick={() => set("present")}
        >
          Vorhanden
        </Button>
        <Button disabled={marked.length === 0} pressed={isMissing} onClick={() => set("missing")}>
          Nicht vorhanden, nicht mitzählen
        </Button>
        <Button disabled={marked.length === 0} pressed={isOff} onClick={() => set("off")}>
          Dauerhaft aus, aber mitzählen
        </Button>
      </div>
    </Section>
  );
}

export function SegmentDetails({ editor }: { readonly editor: SetupEditor }) {
  const { segment, changeSegment, draft, commit, pick, marked } = editor;
  if (!segment) {
    return (
      <Section title="Segment">
        <p className="text-soft">Wähle ein Segment auf der Leinwand oder in der Liste.</p>
      </Section>
    );
  }
  const duplicate = () => {
    const result = duplicateSegment(draft, segment);
    commit(result.setup);
    pick(result.segment.id);
  };
  const [only] = marked;
  // Split at the marked LED, or in the middle.
  const splitAt = marked.length === 1 && only ? only : Math.floor(segment.count / 2);
  const remove = () => {
    commit({ ...draft, segments: draft.segments.filter((s) => s.id !== segment.id) });
    pick(null);
  };
  return (
    <>
      <Section>
        <Label text="Name">
          <TextField
            value={segment.name}
            onChange={(name) => changeSegment(segment.id, { name }, `name${segment.id}`)}
          />
        </Label>
        <Segmented
          label="Seite"
          options={SIDE_OPTIONS}
          value={segment.side}
          onChange={(side) => changeSegment(segment.id, { side })}
        />
        <div className="flex flex-col gap-1 text-[12px] text-muted">
          Laufrichtung
          <Button title="Richtung umkehren" onClick={() => changeSegment(segment.id, { reversed: !segment.reversed })}>
            {directionText(segment.side, segment.reversed)}
            <ArrowLeftRight aria-hidden size={14} />
          </Button>
        </div>
        <Measurements key={segment.id} editor={editor} segment={segment} />
        <div className="grid grid-cols-3 gap-1.5">
          <Button className="px-1" onClick={duplicate}>
            Duplizieren
          </Button>
          <Button
            disabled={segment.count < 2}
            title={`Teilt nach ${formatNumber(splitAt)} LEDs`}
            onClick={() => commit(splitSegment(draft, segment, splitAt))}
          >
            Teilen
          </Button>
          <Button onClick={remove}>Löschen</Button>
        </div>
      </Section>
      <Marks editor={editor} segment={segment} />
    </>
  );
}
