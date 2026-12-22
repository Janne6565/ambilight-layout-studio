import { cn } from "@/lib/cn";
import type { Editor } from "./useEditorLogic";
import { useShownColors } from "./useLiveColors";

/** Says where the LED colours in live mode come from. */
export function LiveTag({ editor }: { readonly editor: Editor }) {
  const { fromDevice, problem } = useShownColors(editor);
  const { picture, liveColors, device } = editor;
  // Without a picture, the line above the canvas already says what is wrong.
  if (picture.source !== "live" || (picture.live.problem && !fromDevice)) return null;
  const state = picture.live.paused ? "Standbild" : "Live";
  const name = device.runningLayout ? `„${device.runningLayout.name}“` : "dem laufenden Layout";
  const text = fromDevice
    ? `${state}: LED-Farben aus HyperHDR mit ${name}`
    : liveColors.wanted && problem
      ? problem
      : `${state}: aus dem Bild berechnet für das geöffnete Layout`;
  return (
    <div
      title={fromDevice ? "Vor Glättung, Helligkeit und Farbkalibrierung" : undefined}
      className={cn(
        "absolute top-2.5 left-3 rounded-[2px] border px-2 py-0.5 font-medium text-[12px]",
        fromDevice ? "border-ink bg-ink text-ground" : "border-faint bg-ground text-soft",
      )}
    >
      {text}
    </div>
  );
}
