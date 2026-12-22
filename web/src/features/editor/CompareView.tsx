import { useMemo, useState } from "react";
import { stageClass } from "@/app/Shell";
import { coverage, zoneKey } from "@/domain/checks";
import { formatNumber } from "@/domain/format";
import { compileLayout, modeText } from "@/domain/layout";
import type { Layout, Led, Screen } from "@/domain/types";
import { viewBoxFor } from "@/features/shared/StripParts";
import { Button } from "@/ui/Button";
import { Segmented } from "@/ui/Segmented";
import { Table } from "@/ui/Table";
import { Backdrop } from "./EditorCanvas";
import { averageColor, cssColor, type Picture } from "./picture";
import type { Editor } from "./useEditorLogic";

const VIEWS = [
  { value: "side", text: "Nebeneinander" },
  { value: "overlay", text: "Überlagert" },
] as const;

interface Layer {
  readonly leds: readonly Led[];
  readonly dashed: boolean;
}

interface PaneProps {
  readonly title: string;
  readonly layers: readonly Layer[];
  readonly screen: Screen;
  readonly picture: Picture | null;
}

export function Pane({ title, layers, screen, picture }: PaneProps) {
  const leds = layers[0]?.leds ?? [];
  return (
    <figure className="flex min-w-0 flex-1 flex-col bg-ground">
      <figcaption className="px-3.5 pt-2.5 font-semibold">{title}</figcaption>
      <svg viewBox={viewBoxFor(screen, leds)} role="img" aria-label={title} className="min-h-0 w-full flex-1">
        <Backdrop screen={screen} picture={picture} opacity={0.35} />
        {layers.map((layer) =>
          [...new Map(layer.leds.map((led) => [zoneKey(led), led])).values()].map((led) => (
            <rect
              key={`${layer.dashed}${led.key}`}
              x={led.hmin * screen.width}
              y={led.vmin * screen.height}
              width={Math.max(0, (led.hmax - led.hmin) * screen.width)}
              height={Math.max(0, (led.vmax - led.vmin) * screen.height)}
              fill="none"
              stroke="#fff"
              strokeOpacity={0.6}
              strokeWidth={layer.dashed ? 0.7 : 0.4}
              strokeDasharray={layer.dashed ? "2 1.4" : undefined}
            />
          )),
        )}
        {leds.map((led) => (
          <circle
            key={led.key}
            cx={led.x}
            cy={led.y}
            r={1.6}
            fill={led.disabled ? "#050606" : picture ? cssColor(averageColor(picture, led)) : "#8b9197"}
          />
        ))}
      </svg>
    </figure>
  );
}

interface PickerProps {
  readonly label: string;
  readonly layouts: readonly Layout[];
  readonly value: Layout;
  readonly onChange: (id: string) => void;
}

function Picker({ label, layouts, value, onChange }: PickerProps) {
  return (
    <div className="flex flex-wrap items-center gap-1.5">
      <strong className="num w-5">{label}</strong>
      {layouts.map((layout) => (
        <Button key={layout.id} pressed={layout.id === value.id} onClick={() => onChange(layout.id)}>
          {layout.name}
        </Button>
      ))}
    </div>
  );
}

export function CompareView({ editor }: { readonly editor: Editor }) {
  const { setup, layout } = editor;
  const { screen } = setup;
  const { picture } = editor.picture;
  // The open layout takes part with its unsaved changes.
  const layouts = editor.layouts.map((item) => (item.id === layout.id ? layout : item));
  const [idA, setA] = useState(layout.id);
  const [idB, setB] = useState(layouts.find((item) => item.id !== layout.id)?.id);
  const [mode, setMode] = useState<"side" | "overlay">("side");
  const a = layouts.find((item) => item.id === idA) ?? layout;
  const b = layouts.find((item) => item.id === idB) ?? layout;
  const ledsA = useMemo(() => compileLayout(setup, a), [setup, a]);
  const ledsB = useMemo(() => compileLayout(setup, b), [setup, b]);

  const different = ledsA.filter((led, index) => {
    const other = ledsB[index];
    return !other || zoneKey(led) !== zoneKey(other) || led.disabled !== other.disabled;
  }).length;
  const titleA = `A: ${a.name}`;
  const titleB = `B: ${b.name}`;
  const percent = (leds: readonly Led[]) => `${formatNumber(coverage(leds) * 100)} %`;
  return (
    <>
      <div className="flex flex-col gap-2 border-line border-b px-4 py-2.5">
        <Picker label="A" layouts={layouts} value={a} onChange={setA} />
        <Picker label="B" layouts={layouts} value={b} onChange={setB} />
        <Segmented label="Darstellung" options={VIEWS} value={mode} onChange={setMode} className="self-start" />
      </div>
      <div className={`${stageClass} flex gap-px bg-line`}>
        {mode === "side" ? (
          <>
            <Pane title={titleA} layers={[{ leds: ledsA, dashed: false }]} screen={screen} picture={picture} />
            <Pane title={titleB} layers={[{ leds: ledsB, dashed: false }]} screen={screen} picture={picture} />
          </>
        ) : (
          <Pane
            title={`${titleA} (durchgezogen), ${titleB} (gestrichelt)`}
            layers={[
              { leds: ledsA, dashed: false },
              { leds: ledsB, dashed: true },
            ]}
            screen={screen}
            picture={picture}
          />
        )}
      </div>
      <div className="flex flex-wrap gap-x-8 gap-y-3 border-line border-t bg-panel px-4 pt-2.5 pb-3.5">
        <div className="min-w-0 flex-[2_1_320px]">
          <Table
            head={["Kennwert", "A", "B"]}
            rows={[
              { key: "mode", cells: ["Abtast-Modus", modeText(setup, a), modeText(setup, b)] },
              { key: "area", cells: ["Abgedeckte Bildfläche", percent(ledsA), percent(ledsB)] },
              {
                key: "off",
                cells: [
                  "Ausgeschaltete LEDs",
                  ledsA.filter((led) => led.disabled).length,
                  ledsB.filter((led) => led.disabled).length,
                ],
              },
            ]}
          />
        </div>
        <p className="mt-1 flex-[1_1_220px] text-soft">
          {different === 0
            ? "Beide Layouts lesen dieselben Bildbereiche."
            : `${different} von ${ledsA.length} LEDs lesen einen anderen Bildbereich.`}
        </p>
      </div>
    </>
  );
}
