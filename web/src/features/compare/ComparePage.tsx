import { Shell } from "@/app/Shell";
import { SCENE_IDS, sceneName, scenePicture } from "@/features/editor/picture";
import { Button } from "@/ui/Button";
import { KeyFigures, StripColors } from "./CompareFigures";
import { ComparePane } from "./ComparePane";
import { type Compare, useCompareLogic } from "./useCompareLogic";

interface PictureButtonProps {
  readonly name: string;
  readonly url: string;
  readonly on: boolean;
  readonly onPick: () => void;
}

const PictureButton = ({ name, url, on, onPick }: PictureButtonProps) => (
  <button
    type="button"
    aria-pressed={on}
    aria-label={name}
    title={name}
    onClick={onPick}
    className="h-11 w-15 rounded-full bg-center bg-cover ring-offset-2 ring-offset-ground aria-pressed:ring-2 aria-pressed:ring-accent"
    style={{ backgroundImage: `url("${url}")` }}
  />
);

function PictureButtons({ picture }: { readonly picture: Compare["picture"] }) {
  const { source, scene, showScene, screenshot, setSource } = picture;
  return (
    <>
      {SCENE_IDS.map((id) => (
        <PictureButton
          key={id}
          name={sceneName(id)}
          url={scenePicture(id).url}
          on={source === "scene" && scene === id}
          onPick={() => showScene(id)}
        />
      ))}
      {screenshot && (
        <PictureButton
          name="Screenshot"
          url={screenshot.url}
          on={source === "screenshot"}
          onPick={() => setSource("screenshot")}
        />
      )}
    </>
  );
}

export function ComparePage() {
  const compare = useCompareLogic();
  const { a, b, setA, setB, overlay, setOverlay } = compare;
  return (
    <Shell
      lead={<h1 className="font-bold text-[18px]">Layouts vergleichen</h1>}
      actions={
        <>
          <Button className="mr-1.5" pressed={overlay} onClick={() => setOverlay(!overlay)}>
            Überlagern
          </Button>
          <PictureButtons picture={compare.picture} />
        </>
      }
    >
      <main className="flex flex-auto flex-wrap gap-3">
        <ComparePane compare={compare} name="A" side={a} over={overlay ? b.leds : undefined} onPick={setA} />
        {!overlay && <ComparePane compare={compare} name="B" side={b} onPick={setB} />}
      </main>
      <div className="flex flex-wrap gap-3">
        <StripColors compare={compare} />
        <KeyFigures compare={compare} />
      </div>
    </Shell>
  );
}
