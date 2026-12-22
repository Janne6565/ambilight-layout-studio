import { ArrowLeftRight, ChevronDown, ChevronUp, Plus, X } from "lucide-react";
import { type DragEvent, useState } from "react";
import { leds, newId } from "@/domain/format";
import { moveSegment, type OutputRow, outputRows, presentCount, shiftSegment } from "@/domain/setup";
import type { Output, Segment } from "@/domain/types";
import { WledCard } from "@/features/device/DevicesMenu";
import { NO_OUTPUT_TINT, outputTint } from "@/features/shared/StripParts";
import { cn } from "@/lib/cn";
import { Button } from "@/ui/Button";
import { NumberRow } from "@/ui/Field";
import { Hint, Title } from "@/ui/Section";
import { dashedClass } from "./SegmentsPanel";
import type { SetupEditor } from "./useSetupLogic";

const DRAG_TYPE = "application/x-ambilight-segment";
const MAX_OUTPUTS = 32;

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
  const { id, name, outputId } = segment;
  const { active, handlers } = useDropTarget((dropped) => commit(moveSegment(draft, dropped, outputId, id)));
  const position = siblings.indexOf(segment);
  const targets = [...draft.outputs.map((output) => output.id), null];
  const next = targets[(targets.indexOf(outputId) + 1) % targets.length] ?? null;
  const actions = [
    { text: "Früher im Signal", icon: ChevronUp, off: position <= 0, run: () => shiftSegment(draft, id, -1) },
    {
      text: "Später im Signal",
      icon: ChevronDown,
      off: position === siblings.length - 1,
      run: () => shiftSegment(draft, id, 1),
    },
    { text: "An den nächsten Ausgang", icon: ArrowLeftRight, off: false, run: () => moveSegment(draft, id, next) },
  ];
  return (
    // biome-ignore lint/a11y/noStaticElementInteractions: the buttons inside do the same without dragging
    <div
      draggable
      onDragStart={(event) => event.dataTransfer.setData(DRAG_TYPE, id)}
      {...handlers}
      className={cn(
        "flex cursor-grab items-center gap-0.5 rounded-[20px] bg-card p-1.5 pl-3.5",
        id === selected?.id && "bg-accent-wash inset-ring-2 inset-ring-accent",
        active && "inset-ring-2 inset-ring-ink",
      )}
    >
      <button type="button" onClick={() => pick(id)} className="min-h-10 min-w-0 flex-1 text-left">
        <span className="wrap-anywhere block font-semibold">{name}</span>
        <span className="block text-[13px] text-muted">{leds(presentCount(segment))}</span>
      </button>
      {actions.map(({ text, icon: Icon, off, run }) => (
        <Button
          key={text}
          icon
          variant="ghost"
          className="h-10 w-9"
          aria-label={`${name}: ${text}`}
          title={text}
          disabled={off}
          onClick={() => commit(run())}
        >
          <Icon aria-hidden size={16} />
        </Button>
      ))}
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
    <section
      {...handlers}
      aria-label={`Ausgang ${number}`}
      className={cn("flex flex-col gap-2 rounded-[20px]", active && "outline-2 outline-accent outline-offset-4")}
    >
      <div className="flex items-center gap-2.5">
        <span aria-hidden className="size-3 rounded-full" style={{ background: outputTint(number - 1) }} />
        <Title className="flex-1">Ausgang {number}</Title>
        <span className="text-[13px] text-muted">{count > 0 ? `LED ${from}–${to}` : "frei"}</span>
        <Button
          icon
          variant="ghost"
          className="-mr-2 size-9 text-faint"
          aria-label={`Ausgang ${number} entfernen`}
          title="Ausgang entfernen"
          onClick={remove}
        >
          <X aria-hidden size={16} />
        </Button>
      </div>
      <div className="flex items-start gap-1.5">
        <NumberRow
          label="GPIO"
          className="min-h-[42px] w-[100px] pr-3 pl-3 text-[12.5px]"
          value={output.gpio}
          min={0}
          max={48}
          onChange={(gpio) => change({ gpio })}
        />
        <Button
          className="flex-1"
          pressed={output.reversed}
          title="Das Kabel kommt am Ende mit der höchsten Nummer an"
          onClick={() => change({ reversed: !output.reversed })}
        >
          Umgekehrt
        </Button>
      </div>
      {segments.length === 0 && (
        <p className={cn(dashedClass, "rounded-[20px] p-3.5 text-[13px] text-muted")}>Noch kein Segment</p>
      )}
      {segments.map((segment) => (
        <SegmentCard key={segment.id} editor={editor} segment={segment} siblings={segments} />
      ))}
    </section>
  );
}

function LooseSegments({ editor }: { readonly editor: SetupEditor }) {
  const { draft, commit } = editor;
  const { active, handlers } = useDropTarget((id) => commit(moveSegment(draft, id, null)));
  const loose = draft.segments.filter((segment) => !segment.outputId);
  if (loose.length === 0) return null;
  return (
    <section
      {...handlers}
      aria-label="Ohne Ausgang"
      className={cn("flex flex-col gap-2 rounded-[20px]", active && "outline-2 outline-accent outline-offset-4")}
    >
      <div className="flex items-center gap-2.5">
        <span aria-hidden className="size-3 rounded-full" style={{ background: NO_OUTPUT_TINT }} />
        <Title>Ohne Ausgang</Title>
      </div>
      {loose.map((segment) => (
        <SegmentCard key={segment.id} editor={editor} segment={segment} siblings={loose} />
      ))}
    </section>
  );
}

export function WiringPanel({ editor }: { readonly editor: SetupEditor }) {
  const { draft, commit } = editor;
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
      <LooseSegments editor={editor} />
      <Button
        className={cn(dashedClass, "shrink-0")}
        disabled={draft.outputs.length >= MAX_OUTPUTS}
        onClick={addOutput}
      >
        <Plus aria-hidden size={16} />
        Ausgang hinzufügen
      </Button>
      <Hint>Hier beschreibst du die Verkabelung nur. WLED ändert sich erst mit dem Abgleich.</Hint>
      <WledCard wled={editor.wled} className="bg-card" buttonClass="bg-raised" />
    </>
  );
}
