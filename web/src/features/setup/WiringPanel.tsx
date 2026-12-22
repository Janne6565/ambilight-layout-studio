import { ArrowDown, ArrowUp, GripVertical, X } from "lucide-react";
import { type DragEvent, useState } from "react";
import { leds, newId } from "@/domain/format";
import { directionText } from "@/domain/geometry";
import { moveSegment, type OutputRow, outputRows, presentCount, shiftSegment } from "@/domain/setup";
import type { Output, Segment } from "@/domain/types";
import { WledSection } from "@/features/device/DeviceSection";
import { cn } from "@/lib/cn";
import { Button } from "@/ui/Button";
import { NumberField, Switch } from "@/ui/Field";
import { Hint, Section } from "@/ui/Section";
import { Segmented } from "@/ui/Segmented";
import type { SetupEditor } from "./useSetupLogic";

const DRAG_TYPE = "application/x-ambilight-segment";
const NO_OUTPUT = "none";

function useDropTarget(onDropSegment: (id: string) => void) {
  const [active, setActive] = useState(false);
  const handlers = {
    onDragOver: (event: DragEvent) => {
      if (!event.dataTransfer.types.includes(DRAG_TYPE)) return;
      event.preventDefault();
      event.stopPropagation();
      setActive(true);
    },
    onDragLeave: () => setActive(false),
    onDrop: (event: DragEvent) => {
      event.preventDefault();
      event.stopPropagation();
      setActive(false);
      onDropSegment(event.dataTransfer.getData(DRAG_TYPE));
    },
  };
  return { active, handlers };
}

interface SegmentCardProps {
  readonly editor: SetupEditor;
  readonly segment: Segment;
  readonly siblings: readonly Segment[];
}

function SegmentCard({ editor, segment, siblings }: SegmentCardProps) {
  const { draft, commit, pick, segment: selected } = editor;
  const { active, handlers } = useDropTarget((id) => commit(moveSegment(draft, id, segment.outputId, segment.id)));
  const position = siblings.indexOf(segment);
  const options = [
    ...draft.outputs.map((output, index) => ({ value: output.id, text: `Ausg. ${index + 1}` })),
    { value: NO_OUTPUT, text: "Keiner" },
  ];
  return (
    // biome-ignore lint/a11y/noStaticElementInteractions: the buttons inside do the same without dragging
    <div
      draggable
      onDragStart={(event) => event.dataTransfer.setData(DRAG_TYPE, segment.id)}
      {...handlers}
      className={cn(
        "flex cursor-grab flex-col gap-1.5 rounded-[3px] border border-edge bg-sheet p-1.5",
        segment.id === selected?.id && "border-ink",
        active && "border-white border-t-4",
      )}
    >
      <div className="flex items-center gap-1">
        <GripVertical aria-hidden size={14} className="shrink-0 text-muted" />
        <Button
          variant="ghost"
          onClick={() => pick(segment.id)}
          className="min-w-0 flex-1 flex-col items-start gap-0 whitespace-normal px-1.5 text-left"
        >
          <span className="wrap-anywhere text-ink">{segment.name}</span>
          <span className="font-normal text-[12px] text-muted">
            {leds(presentCount(segment))}, {directionText(segment.side, segment.reversed)}
          </span>
        </Button>
        <Button
          icon
          variant="ghost"
          aria-label={`${segment.name} früher im Signal`}
          disabled={position <= 0}
          onClick={() => commit(shiftSegment(draft, segment.id, -1))}
        >
          <ArrowUp aria-hidden size={14} />
        </Button>
        <Button
          icon
          variant="ghost"
          aria-label={`${segment.name} später im Signal`}
          disabled={position === siblings.length - 1}
          onClick={() => commit(shiftSegment(draft, segment.id, 1))}
        >
          <ArrowDown aria-hidden size={14} />
        </Button>
      </div>
      <Segmented
        label={`Ausgang für ${segment.name}`}
        options={options}
        value={segment.outputId ?? NO_OUTPUT}
        onChange={(id) => commit(moveSegment(draft, segment.id, id === NO_OUTPUT ? null : id))}
      />
    </div>
  );
}

function OutputCard({ editor, row }: { readonly editor: SetupEditor; readonly row: OutputRow }) {
  const { draft, commit } = editor;
  const { output, segments, number, count, from, to } = row;
  const { active, handlers } = useDropTarget((id) => commit(moveSegment(draft, id, output.id)));
  const change = (patch: Partial<Output>) =>
    commit({ ...draft, outputs: draft.outputs.map((o) => (o.id === output.id ? { ...o, ...patch } : o)) });
  const remove = () =>
    commit({
      ...draft,
      outputs: draft.outputs.filter((o) => o.id !== output.id),
      segments: draft.segments.map((s) => (s.outputId === output.id ? { ...s, outputId: null } : s)),
    });
  return (
    <div {...handlers} className={cn(active && "bg-raised")}>
      <Section>
        <div className="flex items-center gap-2">
          <h2 className="flex-1 font-semibold text-white">Ausgang {number}</h2>
          <span className="num text-[12px]">{count > 0 ? `LED ${from}–${to}` : "frei"}</span>
        </div>
        <div className="flex items-end gap-2.5">
          <NumberField
            label="GPIO"
            className="w-[76px]"
            value={output.gpio}
            min={0}
            max={48}
            onChange={(gpio) => change({ gpio })}
          />
          <div className="flex-1">
            <Switch label="Umgekehrt" checked={output.reversed} onChange={(reversed) => change({ reversed })} />
          </div>
          <Button
            icon
            variant="ghost"
            aria-label={`Ausgang ${number} entfernen`}
            title="Ausgang entfernen"
            onClick={remove}
          >
            <X aria-hidden size={14} />
          </Button>
        </div>
        {output.reversed && (
          <Hint>Das Kabel kommt am Ende mit der höchsten Nummer an. WLED dreht die Reihenfolge um.</Hint>
        )}
        {segments.length === 0 && (
          <p className="rounded-[3px] border border-edge-strong border-dashed p-2.5 text-[12px] text-muted">
            Segment hierher ziehen
          </p>
        )}
        {segments.map((segment) => (
          <SegmentCard key={segment.id} editor={editor} segment={segment} siblings={segments} />
        ))}
      </Section>
    </div>
  );
}

export function WiringPanel({ editor }: { readonly editor: SetupEditor }) {
  const { draft, commit } = editor;
  const loose = draft.segments.filter((segment) => !segment.outputId);
  const addOutput = () => {
    const used = draft.outputs.map((output) => output.gpio);
    let gpio = 16;
    while (used.includes(gpio)) gpio++;
    commit({ ...draft, outputs: [...draft.outputs, { id: newId("o"), gpio, reversed: false }] });
  };
  return (
    <>
      {outputRows(draft).map((row) => (
        <OutputCard key={row.output.id} editor={editor} row={row} />
      ))}
      {loose.length > 0 && (
        <Section title="Ohne Ausgang">
          {loose.map((segment) => (
            <SegmentCard key={segment.id} editor={editor} segment={segment} siblings={loose} />
          ))}
        </Section>
      )}
      <Section>
        <Button disabled={draft.outputs.length >= 32} onClick={addOutput}>
          Ausgang hinzufügen
        </Button>
        <Hint>Hier beschreibst du die Verkabelung nur. WLED ändert sich erst mit dem Abgleich.</Hint>
      </Section>
      <WledSection wled={editor.wled} />
    </>
  );
}
