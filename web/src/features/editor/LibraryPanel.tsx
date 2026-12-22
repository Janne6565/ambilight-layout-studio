import { useMemo, useState } from "react";
import { formatDate } from "@/domain/format";
import { compileLayout, createLayout, modeText } from "@/domain/layout";
import { totalLeds } from "@/domain/setup";
import type { Layout } from "@/domain/types";
import { DeviceSection, StateBadge, WledSection } from "@/features/device/DeviceSection";
import { cn } from "@/lib/cn";
import { Button } from "@/ui/Button";
import { Hint, Section } from "@/ui/Section";
import type { Editor } from "./useEditorLogic";

interface LibraryPanelProps {
  readonly editor: Editor;
  readonly onActivate: (layout: Layout) => void;
  readonly onBackups: () => void;
}

interface LayoutRowProps extends Pick<LibraryPanelProps, "editor" | "onActivate"> {
  readonly layout: Layout;
}

function LayoutRow({ editor, layout, onActivate }: LayoutRowProps) {
  const [confirming, setConfirming] = useState(false);
  const { setup, device, layouts, saving } = editor;
  const isOpen = editor.layout.id === layout.id;
  const zones = useMemo(() => compileLayout(setup, layout), [setup, layout]);
  const state = device.stateOf(layout.id, zones);
  return (
    <Section className={cn("gap-2", isOpen && "bg-sheet")}>
      <div className="flex items-center gap-2">
        <strong className="wrap-anywhere min-w-0 flex-1 font-semibold text-white">{layout.name}</strong>
        <StateBadge state={state} />
      </div>
      <div className="text-[12px] text-muted">
        <span className="num">{totalLeds(setup)}</span> LEDs, {modeText(setup, layout)}
        <br />
        Geändert am {formatDate(layout.updatedAt)}
      </div>
      <div className="flex flex-wrap gap-1.5">
        <Button disabled={isOpen} onClick={() => editor.open(layout)}>
          {isOpen ? "Geöffnet" : "Öffnen"}
        </Button>
        <Button disabled={state === "active" || saving} onClick={() => onActivate(layout)}>
          Aktiv setzen
        </Button>
        {confirming ? (
          <Button variant="primary" disabled={saving} onClick={() => void editor.remove(layout.id)}>
            Wirklich löschen
          </Button>
        ) : (
          <Button variant="ghost" disabled={layouts.length < 2} onClick={() => setConfirming(true)}>
            Löschen
          </Button>
        )}
      </div>
    </Section>
  );
}

export function LibraryPanel({ editor, onActivate, onBackups }: LibraryPanelProps) {
  const { setup, layouts, saving } = editor;
  return (
    <>
      <DeviceSection device={editor.device} onBackups={onBackups} />
      <WledSection wled={editor.wled} />
      <Section>
        <div className="flex gap-1.5">
          <Button className="flex-1" disabled={saving} onClick={() => void editor.saveCopy()}>
            Als Kopie speichern
          </Button>
          <Button
            className="flex-1"
            disabled={saving}
            onClick={() => void editor.add(createLayout(setup, "Neues Layout"), "Neues Layout angelegt.")}
          >
            Neues Layout
          </Button>
        </div>
        <Hint>„Speichern“ ändert nur das Studio. Erst „Aktiv setzen“ überträgt ein Layout nach HyperHDR.</Hint>
      </Section>
      {layouts.map((layout) => (
        <LayoutRow key={layout.id} editor={editor} layout={layout} onActivate={onActivate} />
      ))}
    </>
  );
}
