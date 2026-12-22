import { ChevronDown, Sun } from "lucide-react";
import type { ReactNode } from "react";
import { FileButton } from "@/ui/FileButton";
import { menuItemClass, Popover } from "@/ui/Popover";
import { Toggles } from "@/ui/Toggles";
import { SCENE_IDS, sceneName, scenePicture } from "./picture";
import type { Editor, NumberMode } from "./useEditorLogic";
import type { usePicture } from "./usePicture";

type PictureState = ReturnType<typeof usePicture>;

const NEXT_NUMBERS: Readonly<Record<NumberMode, NumberMode>> = { off: "tens", tens: "all", all: "off" };
const SOURCE_NAMES = { screenshot: "Screenshot", live: "Live-Bild", none: "Ohne Bild" } as const;

const cover = (url: string | undefined) => (url ? { backgroundImage: `url("${url}")` } : undefined);

interface ThumbProps {
  readonly name: string;
  readonly url: string;
  readonly on: boolean;
  readonly onPick: () => void;
}

const Thumb = ({ name, url, on, onPick }: ThumbProps) => (
  <button
    type="button"
    aria-pressed={on}
    onClick={onPick}
    className="group flex min-w-0 flex-col items-center gap-1.5 font-medium text-[13px]"
  >
    <span
      className="h-[62px] w-full rounded-2xl bg-center bg-cover ring-offset-2 ring-offset-card group-aria-pressed:ring-2 group-aria-pressed:ring-accent"
      style={cover(url)}
    />
    {name}
  </button>
);

function PictureMenu({ picture }: { readonly picture: PictureState }) {
  const { source, setSource, scene, showScene, screenshot, loadFile } = picture;
  const name = source === "scene" ? sceneName(scene) : SOURCE_NAMES[source];
  const button = (
    <>
      <span
        aria-hidden
        className="h-8 w-[50px] rounded-2xl bg-raised bg-center bg-cover"
        style={cover(picture.picture?.url)}
      />
      {name}
      <ChevronDown aria-hidden size={16} />
    </>
  );
  const item = (text: ReactNode, onClick: () => void) => (
    <button type="button" className={menuItemClass} onClick={onClick}>
      {text}
    </button>
  );
  return (
    <Popover
      label="Bildquelle"
      button={button}
      buttonClass="flex min-h-11 items-center gap-2.5 rounded-full bg-panel pr-3.5 pl-1.5 font-semibold"
    >
      {(close) => {
        const pick = (change: () => void) => () => {
          change();
          close();
        };
        return (
          <>
            <div className="grid grid-cols-3 gap-2 p-1">
              {SCENE_IDS.map((id) => (
                <Thumb
                  key={id}
                  name={sceneName(id)}
                  url={scenePicture(id).url}
                  on={source === "scene" && scene === id}
                  onPick={pick(() => showScene(id))}
                />
              ))}
              {screenshot && (
                <Thumb
                  name="Screenshot"
                  url={screenshot.url}
                  on={source === "screenshot"}
                  onPick={pick(() => setSource("screenshot"))}
                />
              )}
            </div>
            <div className="flex flex-col gap-0.5">
              <FileButton
                accept="image/*"
                className={menuItemClass}
                onPick={(file) => {
                  void loadFile(file);
                  close();
                }}
              >
                Screenshot laden
              </FileButton>
              {item(
                "Live-Bild von HyperHDR",
                pick(() => setSource("live")),
              )}
              {item(
                "Ohne Bild",
                pick(() => setSource("none")),
              )}
            </div>
          </>
        );
      }}
    </Popover>
  );
}

/** Above the canvas: which picture lies behind the zones, and what is drawn over it. */
export function StageBar({ editor }: { readonly editor: Editor }) {
  const { view, picture } = editor;
  const toggles = [
    { text: "Zonen", on: view.zones, flip: () => view.setZones(!view.zones) },
    { text: "Datenfluss", on: view.flow, flip: () => view.setFlow(!view.flow) },
    { text: "Wandlicht", on: view.glow, flip: () => view.setGlow(!view.glow) },
    {
      text: view.numbers === "all" ? "Alle Nummern" : "Nummern",
      on: view.numbers !== "off",
      flip: () => view.setNumbers(NEXT_NUMBERS[view.numbers]),
    },
    {
      // Stands in for the shift key, which touch screens do not have.
      text: "Mehrfach",
      title: "Tippen fügt LEDs zur Auswahl hinzu",
      on: view.multi,
      flip: () => view.setMulti(!view.multi),
      className: "not-pointer-coarse:hidden",
    },
  ];
  return (
    <div className="relative z-3 flex flex-wrap items-center justify-center gap-1.5">
      <PictureMenu picture={picture} />
      {picture.source !== "none" && (
        <label title="Bildhelligkeit" className="flex min-h-11 items-center gap-2 rounded-full bg-panel px-3.5">
          <Sun role="img" aria-label="Bildhelligkeit" size={18} className="text-dim" />
          <input
            type="range"
            min={0}
            max={100}
            value={view.dim}
            onChange={(event) => view.setDim(event.target.valueAsNumber)}
            className="w-[76px]"
          />
        </label>
      )}
      <Toggles items={toggles} />
    </div>
  );
}
