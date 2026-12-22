import { Button } from "@/ui/Button";
import { FileButton } from "@/ui/FileButton";
import { Segmented } from "@/ui/Segmented";
import { SCENE_OPTIONS } from "./picture";
import type { Editor, NumberMode } from "./useEditorLogic";

const SOURCES = [
  { value: "scene", text: "Testbild" },
  { value: "screenshot", text: "Screenshot" },
  { value: "live", text: "Live" },
  { value: "none", text: "Ohne Bild" },
] as const;

const COLOR_SOURCES = [
  { value: "device", text: "LED-Farben: HyperHDR" },
  { value: "computed", text: "Berechnet" },
] as const;

const NUMBERS: Readonly<Record<NumberMode, { text: string; next: NumberMode }>> = {
  off: { text: "Nummern", next: "tens" },
  tens: { text: "Nummern: jede 10.", next: "all" },
  all: { text: "Nummern: alle", next: "off" },
};

export function EditorToolbar({ editor }: { readonly editor: Editor }) {
  const { view, picture, liveColors } = editor;
  return (
    <div className="flex flex-wrap items-center gap-x-4 gap-y-2 border-line border-b px-4 py-2.5">
      <div className="flex flex-wrap items-center gap-2">
        <Segmented label="Bildquelle" options={SOURCES} value={picture.source} onChange={picture.setSource} />
        {picture.source === "scene" && (
          <Segmented label="Testbild" options={SCENE_OPTIONS} value={picture.scene} onChange={picture.setScene} />
        )}
        {picture.source === "screenshot" && (
          <FileButton accept="image/*" onPick={(file) => void picture.loadFile(file)}>
            Screenshot laden
          </FileButton>
        )}
        {picture.source === "live" && (
          <>
            <Button
              pressed={picture.live.paused}
              disabled={!picture.picture}
              title="Hält das aktuelle Bild und die LED-Farben fest"
              onClick={() => picture.live.setPaused(!picture.live.paused)}
            >
              Standbild
            </Button>
            <Segmented
              label="LED-Farben"
              options={COLOR_SOURCES}
              value={liveColors.source}
              onChange={liveColors.setSource}
            />
          </>
        )}
        {picture.source !== "none" && (
          <label className="flex items-center gap-1.5 text-[12px] text-muted">
            Bild
            <input
              type="range"
              min={0}
              max={100}
              value={view.dim}
              onChange={(event) => view.setDim(event.target.valueAsNumber)}
              className="w-[72px] accent-ink"
            />
          </label>
        )}
      </div>
      <div className="ml-auto flex flex-wrap gap-1.5">
        <Button pressed={view.zones} onClick={() => view.setZones(!view.zones)}>
          Zonen
        </Button>
        <Button pressed={view.flow} onClick={() => view.setFlow(!view.flow)}>
          Datenfluss
        </Button>
        <Button pressed={view.glow} onClick={() => view.setGlow(!view.glow)}>
          Wandlicht
        </Button>
        <Button pressed={view.numbers !== "off"} onClick={() => view.setNumbers(NUMBERS[view.numbers].next)}>
          {NUMBERS[view.numbers].text}
        </Button>
        <Button
          pressed={view.multi}
          title="Tippen fügt LEDs zur Auswahl hinzu"
          onClick={() => view.setMulti(!view.multi)}
        >
          Mehrfach
        </Button>
      </div>
    </div>
  );
}
