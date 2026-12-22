import { Link } from "@tanstack/react-router";
import { ChevronDown, ChevronRight } from "lucide-react";
import { useState } from "react";
import { plural } from "@/domain/format";
import { samplingOf, updateSampling } from "@/domain/layout";
import { MODE_TEXT, MODES } from "@/domain/sampling";
import { presentCount, wiredSegments } from "@/domain/setup";
import type { Sampling, Segment } from "@/domain/types";
import { cn } from "@/lib/cn";
import { Button } from "@/ui/Button";
import { Slider, Switch } from "@/ui/Field";
import { Hint, Section } from "@/ui/Section";
import { Segmented } from "@/ui/Segmented";
import type { Editor } from "./useEditorLogic";

const MODE_OPTIONS = MODES.map((value) => ({ value, text: MODE_TEXT[value] }));

interface SlidersProps {
  readonly sampling: Sampling;
  readonly onChange: (patch: Partial<Sampling>) => void;
}

function Sliders({ sampling, onChange }: SlidersProps) {
  if (sampling.mode === "vibe") {
    const { vibeWidth, vibeDepth } = sampling;
    return (
      <>
        <Slider
          label="Fensterbreite"
          unit=" %"
          min={4}
          max={80}
          value={vibeWidth}
          onChange={(v) => onChange({ vibeWidth: v })}
        />
        <Slider
          label="Tiefe ins Bild"
          unit=" %"
          min={5}
          max={60}
          value={vibeDepth}
          onChange={(v) => onChange({ vibeDepth: v })}
        />
      </>
    );
  }
  return (
    <>
      {sampling.mode === "zones" && (
        <Slider
          label="Zonen im Segment"
          min={1}
          max={24}
          value={sampling.zoneNumber}
          onChange={(v) => onChange({ zoneNumber: v })}
        />
      )}
      <Slider
        label="Tiefe ins Bild"
        unit=" %"
        min={1}
        max={50}
        value={sampling.depth}
        onChange={(v) => onChange({ depth: v })}
      />
    </>
  );
}

interface SegmentSamplingProps {
  readonly editor: Editor;
  readonly segment: Segment;
  readonly number: number;
  readonly open: boolean;
  readonly onToggle: () => void;
}

function SegmentSampling({ editor, segment, number, open, onToggle }: SegmentSamplingProps) {
  const { layout, layoutDraft, setup, toast } = editor;
  const sampling = samplingOf(layout, segment);
  const change = (patch: Partial<Sampling>) =>
    layoutDraft.commit(updateSampling(layout, [segment], patch), `${segment.id}${Object.keys(patch).join()}`);
  const copyToAll = () => {
    const { mode, vibeWidth, vibeDepth, zoneNumber, depth } = sampling;
    const patch = { mode, vibeWidth, vibeDepth, zoneNumber, depth };
    layoutDraft.commit(updateSampling(layout, wiredSegments(setup), patch));
    toast(`„${MODE_TEXT[mode]}“ und die Regler gelten jetzt für alle Segmente.`);
  };
  const Chevron = open ? ChevronDown : ChevronRight;
  return (
    <section className={cn("border-line border-b", open && "bg-sheet")}>
      <Button
        variant="ghost"
        aria-expanded={open}
        onClick={onToggle}
        className="my-1.5 ml-2 min-w-0 justify-start px-2 text-left"
        style={{ width: "calc(100% - 16px)" }}
      >
        <Chevron aria-hidden size={14} />
        <span className="num text-muted">{number}</span>
        <span className="min-w-0 truncate font-semibold text-white">{segment.name}</span>
        <span className="ml-auto text-[12px] text-muted">
          <span className="num">{presentCount(segment)}</span> {MODE_TEXT[sampling.mode]}
        </span>
      </Button>
      {open && (
        <div className="flex flex-col gap-3 px-4 pt-1 pb-4">
          <Segmented
            label={`Abtast-Modus für ${segment.name}`}
            options={MODE_OPTIONS}
            value={sampling.mode}
            onChange={(mode) => change({ mode })}
          />
          <Sliders sampling={sampling} onChange={change} />
          <Button onClick={copyToAll}>Modus und Regler auf alle übertragen</Button>
        </div>
      )}
    </section>
  );
}

function CustomZones({ editor }: { readonly editor: Editor }) {
  const { layout, layoutDraft } = editor;
  const imported = Object.keys(layout.imported).filter((key) => !(key in layout.manual)).length;
  const manual = Object.keys(layout.manual).length;
  return (
    <>
      {imported > 0 && (
        <Section>
          <Hint>
            {plural(imported, "Zone stammt", "Zonen stammen")} aus dem Import. Sobald du ein Segment im Generator
            änderst, werden seine Zonen neu berechnet.
          </Hint>
          <Button onClick={() => layoutDraft.commit({ ...layout, imported: {} })}>
            Importierte Zonen neu berechnen
          </Button>
        </Section>
      )}
      {manual > 0 && (
        <Section>
          <Hint>
            {plural(manual, "Zone ist", "Zonen sind")} von Hand angepasst. Der Generator lässt sie unverändert.
          </Hint>
          <Button onClick={() => layoutDraft.commit({ ...layout, manual: {} })}>Handanpassungen verwerfen</Button>
        </Section>
      )}
    </>
  );
}

export function GeneratorPanel({ editor }: { readonly editor: Editor }) {
  const { setup, layout, layoutDraft, leds } = editor;
  const segments = wiredSegments(setup);
  const [open, setOpen] = useState<string | null>(segments[0]?.id ?? null);
  const modes = new Set(segments.map((segment) => samplingOf(layout, segment).mode));
  const [mode] = modes;
  const overhang = leds.filter((led) => led.overhang).length;
  return (
    <>
      <Section className="flex-row items-center">
        <div className="min-w-0 flex-1">
          <div className="text-[12px] text-muted">Aufbau</div>
          <div className="wrap-anywhere">{setup.name}</div>
        </div>
        <Link
          to="/aufbau"
          className="flex min-h-[30px] items-center rounded-[3px] border border-edge bg-raised px-2.5 font-medium text-[12.5px] hover:bg-hover pointer-coarse:min-h-11"
        >
          Aufbau ändern
        </Link>
      </Section>
      <Section title="Abtast-Modus für alle Segmente">
        <Segmented
          label="Abtast-Modus für alle Segmente"
          options={MODE_OPTIONS}
          value={modes.size === 1 && mode ? mode : null}
          onChange={(next) => layoutDraft.commit(updateSampling(layout, segments, { mode: next }))}
        />
        <Switch
          label="Überhang-LEDs ausschalten"
          hint={overhang > 0 ? `${overhang} LEDs liegen neben der Leinwand.` : "Keine LED liegt neben der Leinwand."}
          disabled={overhang === 0}
          checked={layout.overhangOff && overhang > 0}
          onChange={(overhangOff) => layoutDraft.commit({ ...layout, overhangOff })}
        />
      </Section>
      {segments.map((segment, index) => (
        <SegmentSampling
          key={segment.id}
          editor={editor}
          segment={segment}
          number={index + 1}
          open={open === segment.id}
          onToggle={() => setOpen(open === segment.id ? null : segment.id)}
        />
      ))}
      <CustomZones editor={editor} />
    </>
  );
}
