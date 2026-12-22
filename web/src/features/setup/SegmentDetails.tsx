import { ArrowLeftRight, Equal } from "lucide-react";
import { formatNumber } from "@/domain/format";
import { directionText, edgeLength, SIDE_TEXT } from "@/domain/geometry";
import { duplicateSegment, splitSegment } from "@/domain/setup";
import { type Segment, type SegmentValue, SIDES } from "@/domain/types";
import { Button } from "@/ui/Button";
import { Label, NumberField, NumberRow, TextField } from "@/ui/Field";
import { Panel } from "@/ui/Section";
import { Segmented } from "@/ui/Segmented";
import { MarksPanel } from "./MarksPanel";
import type { SetupEditor } from "./useSetupLogic";

const SIDE_OPTIONS = SIDES.map((value) => ({ value, text: SIDE_TEXT[value].name }));
const MEASURES: readonly { key: SegmentValue; label: string; max: number; decimals: number }[] = [
  { key: "count", label: "LEDs", max: 5000, decimals: 0 },
  { key: "density", label: "LEDs pro Meter", max: 1000, decimals: 1 },
  { key: "length", label: "Länge in cm", max: 5000, decimals: 1 },
];
const OVERHANG_HINT = "Negativ heißt: Der Strip beginnt erst innerhalb der Leinwand.";
const COMPUTE_TEXT = "Aus den anderen beiden berechnen";

export interface SegmentPartProps {
  readonly editor: SetupEditor;
  readonly segment: Segment;
}

/** Two of the three values are given, the third one follows from them. */
function Measures({ editor, segment }: SegmentPartProps) {
  const { changeSegment, resize } = editor;
  const { id, computed } = segment;
  return (
    <div className="flex flex-col gap-0.5 overflow-hidden rounded-[20px]">
      {MEASURES.map(({ key, ...measure }) => (
        <NumberRow
          key={key}
          {...measure}
          className="rounded-none first:rounded-t-[20px] last:rounded-b-[20px]"
          value={segment[key]}
          min={1}
          computed={computed === key}
          onChange={(value) => resize(id, { [key]: value })}
        >
          <Button
            icon
            className={computed === key ? "size-9 bg-[#4a4038] text-accent-soft" : "size-9 bg-transparent text-faint"}
            aria-pressed={computed === key}
            aria-label={`${measure.label}: ${COMPUTE_TEXT}`}
            title={COMPUTE_TEXT}
            onClick={() => changeSegment(id, { computed: key })}
          >
            <Equal aria-hidden size={16} strokeWidth={2.4} />
          </Button>
        </NumberRow>
      ))}
    </div>
  );
}

function Overhang({ editor, segment }: SegmentPartProps) {
  const { id, side, position, length } = segment;
  const edge = edgeLength(editor.draft.screen, side);
  const move = (next: number) => editor.changeSegment(id, { position: next });
  return (
    <div className="flex flex-col gap-1.5">
      <span className="text-[13px] text-muted">Überhang in cm</span>
      <div className="grid grid-cols-2 items-start gap-1.5">
        <NumberField
          label={SIDE_TEXT[side].start}
          title={OVERHANG_HINT}
          value={-position}
          decimals={1}
          onChange={(value) => move(-value)}
        />
        <NumberField
          label={SIDE_TEXT[side].end}
          title={OVERHANG_HINT}
          value={position + length - edge}
          decimals={1}
          onChange={(value) => move(value + edge - length)}
        />
      </div>
    </div>
  );
}

function SegmentActions({ editor, segment }: SegmentPartProps) {
  const { draft, commit, pick, marked } = editor;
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
  const className = "flex-auto px-2 text-[13px]";
  return (
    <div className="flex gap-1.5">
      <Button className={className} onClick={duplicate}>
        Duplizieren
      </Button>
      <Button
        className={className}
        disabled={segment.count < 2}
        title={`Teilt nach ${formatNumber(splitAt)} LEDs`}
        onClick={() => commit(splitSegment(draft, segment, splitAt))}
      >
        Teilen
      </Button>
      <Button variant="danger" className={className} onClick={remove}>
        Löschen
      </Button>
    </div>
  );
}

export function SegmentDetails({ editor }: { readonly editor: SetupEditor }) {
  const { segment, changeSegment } = editor;
  if (!segment) {
    return (
      <Panel title="Segment">
        <p className="text-pretty text-dim">Wähle ein Segment auf der Leinwand oder in der Liste.</p>
      </Panel>
    );
  }
  const { id, name, side, reversed } = segment;
  return (
    <>
      <Panel className="gap-3">
        <Label text="Name">
          <TextField
            value={name}
            onChange={(next) => changeSegment(id, { name: next }, `name${id}`)}
            className="h-[46px] rounded-2xl font-bold text-[17px]"
          />
        </Label>
        <Segmented
          label="Seite"
          options={SIDE_OPTIONS}
          value={side}
          onChange={(next) => changeSegment(id, { side: next })}
        />
        <Button
          title="Laufrichtung umkehren"
          className="justify-between px-4"
          onClick={() => changeSegment(id, { reversed: !reversed })}
        >
          <span className="font-medium text-dim">Läuft</span>
          <span className="flex items-center gap-2">
            {directionText(side, reversed)}
            <ArrowLeftRight aria-hidden size={16} />
          </span>
        </Button>
        <Measures key={`measures${id}`} editor={editor} segment={segment} />
        <Overhang key={`overhang${id}`} editor={editor} segment={segment} />
        <SegmentActions editor={editor} segment={segment} />
      </Panel>
      <MarksPanel editor={editor} segment={segment} />
    </>
  );
}
