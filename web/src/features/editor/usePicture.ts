import { useEffect, useMemo, useState } from "react";
import { useToast } from "@/app/Toast";
import { loadPicture, type Picture, type SceneId, scenePicture } from "./picture";
import { useLivePicture } from "./useLivePicture";

export type PictureSource = "scene" | "screenshot" | "live" | "none";

const STORAGE_KEY = "ambilight-studio-screenshot";

function readStored(): string | null {
  try {
    return globalThis.localStorage.getItem(STORAGE_KEY);
  } catch {
    return null;
  }
}

function store(url: string) {
  try {
    globalThis.localStorage.setItem(STORAGE_KEY, url);
  } catch {
    // Without storage the screenshot lasts until the page is closed.
  }
}

/** The picture behind the zones: a test scene, a screenshot that stays in this browser, or live. */
export function usePicture(screenRatio: number) {
  const toast = useToast();
  const [source, setSource] = useState<PictureSource>("scene");
  const [scene, setScene] = useState<SceneId>("night");
  const [screenshot, setScreenshot] = useState<Picture | null>(null);

  const live = useLivePicture(source === "live");

  useEffect(() => {
    const stored = readStored();
    if (stored)
      loadPicture(stored).then(
        ({ picture }) => setScreenshot(picture),
        () => {},
      );
  }, []);

  const loadFile = async (file: File) => {
    const url = URL.createObjectURL(file);
    try {
      const { picture, ratio } = await loadPicture(url);
      setScreenshot(picture);
      setSource("screenshot");
      store(picture.url);
      if (Math.abs(ratio / screenRatio - 1) > 0.03) {
        toast("Das Bild hat ein anderes Seitenverhältnis und wurde auf die Leinwand gestreckt.");
      }
    } catch {
      toast("Das Bild konnte nicht gelesen werden. Nimm zum Beispiel PNG oder JPG.");
    } finally {
      URL.revokeObjectURL(url);
    }
  };

  const picture = useMemo(() => {
    if (source === "none") return null;
    if (source === "live") return live.picture;
    return source === "scene" ? scenePicture(scene) : screenshot;
  }, [source, scene, screenshot, live.picture]);
  const showScene = (id: SceneId) => {
    setScene(id);
    setSource("scene");
  };
  return { picture, live, source, setSource, scene, showScene, screenshot, loadFile };
}
