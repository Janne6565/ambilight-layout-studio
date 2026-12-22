import { useMemo, useRef } from "react";
import { useToast } from "@/app/Toast";
import { exportFileName, exportLayout } from "@/domain/exchange";
import { leds as ledText } from "@/domain/format";
import type { LayoutCheck, Led } from "@/domain/types";
import { cn } from "@/lib/cn";
import { Button } from "@/ui/Button";
import { Dialog } from "@/ui/Dialog";
import { inputClass, Label } from "@/ui/Field";
import { Notice } from "@/ui/Section";

interface ExportDialogProps {
  readonly name: string;
  readonly leds: readonly Led[];
  readonly checks: readonly LayoutCheck[];
  readonly onClose: () => void;
}

function download(name: string, text: string) {
  const url = URL.createObjectURL(new Blob([text], { type: "application/json" }));
  const link = document.createElement("a");
  link.href = url;
  link.download = exportFileName(name);
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 5000);
}

export function ExportDialog({ name, leds, checks, onClose }: ExportDialogProps) {
  const toast = useToast();
  const area = useRef<HTMLTextAreaElement>(null);
  const text = useMemo(() => exportLayout(leds), [leds]);
  const errors = checks.filter((check) => check.level === "error");

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(text);
      toast("JSON kopiert.");
    } catch {
      // Browsers only offer the clipboard API over HTTPS. The old command also works in the home network.
      area.current?.select();
      const copied = document.execCommand("copy");
      toast(copied ? "JSON kopiert." : "Der Text ist markiert. Kopiere ihn mit Strg+C oder Cmd+C.");
    }
  };
  return (
    <Dialog title="Layout exportieren" onClose={onClose}>
      <p>
        Lass die „Eingangsposition“ in HyperHDR auf 0 und generiere das Layout dort nicht neu, sonst wird es
        überschrieben.
      </p>
      {errors.map((error) => (
        <Notice key={error.text}>{error.text}</Notice>
      ))}
      <Label text={`„${name}“, ${ledText(leds.length)}`}>
        <textarea
          ref={area}
          readOnly
          value={text}
          spellCheck={false}
          className={cn(inputClass, "num h-[260px] resize-y whitespace-pre p-2.5 text-[12px] pointer-coarse:h-[260px]")}
        />
      </Label>
      <div className="flex gap-2">
        <Button variant="primary" className="flex-1" onClick={() => void copy()}>
          JSON kopieren
        </Button>
        <Button className="flex-1" onClick={() => download(name, text)}>
          Als Datei herunterladen
        </Button>
      </div>
    </Dialog>
  );
}
