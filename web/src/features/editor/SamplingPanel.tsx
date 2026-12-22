import { Link } from "@tanstack/react-router";
import { useState } from "react";
import { plural } from "@/domain/format";
import { samplingOf, segmentOfKey, updateSampling } from "@/domain/layout";
import { MODE_TEXT, MODES } from "@/domain/sampling";
import { wiredSegments } from "@/domain/setup";
import type { Sampling, SamplingMode, Segment } from "@/domain/types";
import { cn } from "@/lib/cn";
import { Button } from "@/ui/Button";
import { Slider, Switch } from "@/ui/Field";
import { Title } from "@/ui/Section";
import { Segmented } from "@/ui/Segmented";
import type { Editor } from "./useEditorLogic";

const ALL = "all";

const MODE_INFO: Readonly<Record<SamplingMode, { hint: string; art: string }>> = {
  precise: {
    hint: "Jede LED liest nur ihr eigenes Stück vom Rand.",
    art: "M8 23h5v9H8zM14.5 23h5v9h-5zM21 23h5v9h-5zM27.5 23h5v9h-5zM34 23h5v9h-5zM40.5 23h5v9h-5zM47 23h5v9h-5z",
  },
  vibe: {
    hint: "Breite, überlappende Fenster für weiche Farben.",
    art: "M8 10h22v22H8zM19 10h22v22H19zM30 10h22v22H30z",
  },
  zones: {
    hint: "Mehrere LEDs teilen sich eine Farbe.",
    art: "M8 17h13.5v15H8zM23.2 17h13.5v15H23.2zM38.5 17H52v15H38.5z",
  },
};

interface SliderInfo {
  readonly key: Exclude<keyof Sampling, "mode">;
  readonly label: string;
  readonly min: number;
  readonly max: number;
  readonly unit?: string;
}

const DEPTH: SliderInfo = { key: "depth", label: "Tiefe ins Bild", min: 1, max: 50, unit: " %" };
const SLIDERS: Readonly<Record<SamplingMode, readonly SliderInfo[]>> = {
  precise: [DEPTH],
  vibe: [
    { key: "vibeWidth", label: "Fensterbreite", min: 4, max: 80, unit: " %" },
    { key: "vibeDepth", label: "Tiefe ins Bild", min: 5, max: 60, unit: " %" },
  ],
  zones: [{ key: "zoneNumber", label: "Zonen im Segment", min: 1, max: 24 }, DEPTH],
};

interface ModeCardProps {
  readonly mode: SamplingMode;
  readonly on: boolean;
  readonly onPick: () => void;
}

function ModeCard({ mode, on, onPick }: ModeCardProps) {
  const { hint, art } = MODE_INFO[mode];
  return (
    <button
      type="button"
      aria-pressed={on}
      onClick={onPick}
      className={cn(
        "flex items-center gap-3 rounded-[20px] bg-card p-2.5 text-left text-dim",
        on && "bg-accent-wash text-accent inset-ring-2 inset-ring-accent",
      )}
    >
      <svg width={60} height={44} viewBox="0 0 60 44" aria-hidden className="shrink-0">
        <rect width={60} height={44} rx={11} fill="#131214" />
        <path d={art} fill="currentColor" fillOpacity={0.3} stroke="currentColor" strokeOpacity={0.8} />
        <path d="M9 38h42" stroke="currentColor" strokeWidth={3} strokeLinecap="round" strokeDasharray="0.1 6" />
      </svg>
      <span className="flex min-w-0 flex-col gap-px">
        <span className="font-semibold text-ink">{MODE_TEXT[mode]}</span>
        <span className="text-[12.5px] text-muted leading-[1.3]">{hint}</span>
      </span>
    </button>
  );
}

function useSamplingLogic({ setup, layout, layoutDraft }: Editor) {
  const segments = wiredSegments(setup);
  const [picked, setScope] = useState(ALL);
  const scope = segments.some((segment) => segment.id === picked) ? picked : ALL;
  const affected: readonly Segment[] = scope === ALL ? segments : segments.filter((segment) => segment.id === scope);
  const samplings = affected.map((segment) => samplingOf(layout, segment));
  const [first] = samplings;
  const mode = first && samplings.every((sampling) => sampling.mode === first.mode) ? first.mode : null;
  const change = (patch: Partial<Sampling>, tag?: string) =>
    layoutDraft.commit(updateSampling(layout, affected, patch), tag);
  const sliders = (mode && first ? SLIDERS[mode] : []).map((info) => ({
    ...info,
    value: first?.[info.key] ?? info.min,
    mixed: samplings.some((sampling) => sampling[info.key] !== first?.[info.key]),
    onChange: (value: number) => change({ [info.key]: value }, `${scope}${info.key}`),
  }));
  const scopes = [{ value: ALL, text: "Alle" }, ...segments.map(({ id, name }) => ({ value: id, text: name }))];
  return { segments, scope, scopes, setScope, mode, change, sliders };
}

interface CustomNoteProps {
  readonly text: string;
  readonly action: string;
  readonly onClick: () => void;
}

const CustomNote = ({ text, action, onClick }: CustomNoteProps) => (
  <div className="flex items-center gap-2.5 rounded-[18px] bg-card py-3 pr-3 pl-4">
    <span className="flex-1 text-[13px]">{text}</span>
    <Button size="small" variant="raised" onClick={onClick}>
      {action}
    </Button>
  </div>
);

function CustomZones({ editor }: { readonly editor: Editor }) {
  const { setup, layout, layoutDraft } = editor;
  const wired = new Set(wiredSegments(setup).map((segment) => segment.id));
  const count = (keys: readonly string[]) => keys.filter((key) => wired.has(segmentOfKey(key))).length;
  const imported = count(Object.keys(layout.imported).filter((key) => !(key in layout.manual)));
  const manual = count(Object.keys(layout.manual));
  return (
    <>
      {manual > 0 && (
        <CustomNote
          text={`${plural(manual, "Zone", "Zonen")} von Hand angepasst`}
          action="Verwerfen"
          onClick={() => layoutDraft.commit({ ...layout, manual: {} })}
        />
      )}
      {imported > 0 && (
        <CustomNote
          text={`${plural(imported, "Zone stammt", "Zonen stammen")} aus dem Import`}
          action="Neu berechnen"
          onClick={() => layoutDraft.commit({ ...layout, imported: {} })}
        />
      )}
    </>
  );
}

export function SamplingPanel({ editor }: { readonly editor: Editor }) {
  const { layout, layoutDraft, leds } = editor;
  const { segments, scope, scopes, setScope, mode, change, sliders } = useSamplingLogic(editor);
  const overhang = leds.filter((led) => led.overhang).length;
  if (segments.length === 0) {
    return (
      <>
        <Title>Abtastung</Title>
        <p className="text-dim">Der Aufbau hat noch kein verkabeltes Segment.</p>
        <Link to="/aufbau" className="flex min-h-11 items-center justify-center rounded-full bg-control font-semibold">
          Aufbau öffnen
        </Link>
      </>
    );
  }
  return (
    <>
      <div className="flex flex-col gap-2.5">
        <Title>Abtastung</Title>
        <Segmented label="Gilt für" options={scopes} value={scope} onChange={setScope} />
      </div>
      {/* biome-ignore lint/a11y/useSemanticElements: a fieldset would need a visible legend */}
      <div role="group" aria-label="Abtast-Modus" className="flex flex-col gap-1.5">
        {MODES.map((item) => (
          <ModeCard key={item} mode={item} on={item === mode} onPick={() => change({ mode: item })} />
        ))}
      </div>
      {sliders.length > 0 && (
        <div className="flex flex-col gap-3.5">
          {sliders.map(({ key, ...slider }) => (
            <Slider key={key} {...slider} />
          ))}
        </div>
      )}
      <div className="border-line border-t pt-4">
        <Switch
          label="Überhang ausschalten"
          hint={
            overhang > 0
              ? `${plural(overhang, "LED liegt", "LEDs liegen")} neben der Leinwand.`
              : "Keine LED liegt neben der Leinwand."
          }
          disabled={overhang === 0}
          checked={layout.overhangOff && overhang > 0}
          onChange={(overhangOff) => layoutDraft.commit({ ...layout, overhangOff })}
        />
      </div>
      <CustomZones editor={editor} />
    </>
  );
}
