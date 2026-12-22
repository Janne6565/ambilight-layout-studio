import { useState } from "react";
import { LoginForm } from "@/features/device/LoginForm";
import { Button } from "@/ui/Button";
import { Dialog } from "@/ui/Dialog";
import { StatusDot } from "@/ui/Section";
import { Segmented } from "@/ui/Segmented";
import type { Editor } from "./useEditorLogic";
import { useShownColors } from "./useLiveColors";

function LiveControls({ editor }: { readonly editor: Editor }) {
  const { liveColors, picture, device } = editor;
  const { live } = picture;
  const running = device.runningLayout ? `HyperHDR mit „${device.runningLayout.name}“` : "HyperHDR";
  const sources = [
    { value: "device", text: running, title: "Vor Glättung, Helligkeit und Farbkalibrierung" },
    { value: "computed", text: "Berechnet", title: "Aus dem Bild berechnet für das geöffnete Layout" },
  ] as const;
  return (
    <>
      <span className="text-[13px] text-muted phone:hidden">LED-Farben</span>
      <Segmented
        label="LED-Farben"
        options={sources}
        value={liveColors.source}
        onChange={liveColors.setSource}
        className="bg-ground"
      />
      <Button
        size="small"
        variant="ghost"
        className="min-h-10 px-4"
        pressed={live.paused}
        disabled={!picture.picture}
        title="Hält das aktuelle Bild und die LED-Farben fest"
        onClick={() => live.setPaused(!live.paused)}
      >
        Standbild
      </Button>
    </>
  );
}

/** With the live picture: where the LED colours come from, or why there is no picture. */
export function LiveBar({ editor }: { readonly editor: Editor }) {
  const { fromDevice, problem: colorProblem } = useShownColors(editor);
  const { live, source } = editor.picture;
  const [open, setOpen] = useState(false);
  if (source !== "live") return null;
  const done = () => {
    setOpen(false);
    live.retry();
  };
  const problem = live.problem?.text ?? (editor.liveColors.wanted ? colorProblem : null);
  return (
    <div className="relative z-2 flex flex-wrap items-center justify-center gap-x-2.5 gap-y-1 self-center rounded-3xl bg-panel py-1 pr-1 pl-4">
      <span className="flex items-center gap-2 font-bold">
        {live.problem || live.paused ? (
          <StatusDot state="unknown" />
        ) : (
          <span aria-hidden className="size-[9px] rounded-full bg-[#ff7a6b]" />
        )}
        {live.paused ? "Standbild" : "Live"}
      </span>
      {(!live.problem || fromDevice) && <LiveControls editor={editor} />}
      {problem && (
        <span role="status" className="py-2.5 pr-3.5 text-warn-soft">
          {problem}
        </span>
      )}
      {live.problem?.needsLogin && (
        <Button variant="light" className="min-h-10" onClick={() => setOpen(true)}>
          Anmelden
        </Button>
      )}
      {open && (
        <Dialog title="Bei HyperHDR anmelden" className="max-w-[520px]" onClose={() => setOpen(false)}>
          <LoginForm onDone={done} />
        </Dialog>
      )}
    </div>
  );
}
