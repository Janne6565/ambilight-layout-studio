import { useState } from "react";
import { formatDate } from "@/domain/format";
import { createLayout, modeText } from "@/domain/layout";
import { totalLeds } from "@/domain/setup";
import type { Layout } from "@/domain/types";
import { cn } from "@/lib/cn";
import { Button } from "@/ui/Button";
import { Badge, Hint, Section } from "@/ui/Section";
import type { Editor } from "./useEditorLogic";

function LayoutRow({ editor, layout }: { readonly editor: Editor; readonly layout: Layout }) {
  const [confirming, setConfirming] = useState(false);
  const { setup, workspace, layouts, saving } = editor;
  const isOpen = editor.layout.id === layout.id;
  const isActive = workspace.activeLayoutId === layout.id;
  return (
    <Section className={cn("gap-2", isOpen && "bg-sheet")}>
      <div className="flex items-center gap-2">
        <strong className="wrap-anywhere min-w-0 flex-1 font-semibold text-white">{layout.name}</strong>
        {isActive && <Badge solid>Aktiv</Badge>}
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
        <Button disabled={isActive || saving} onClick={() => void editor.markActive(layout.id)}>
          Als aktiv markieren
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

export function LibraryPanel({ editor }: { readonly editor: Editor }) {
  const { setup, layouts, saving } = editor;
  return (
    <>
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
        <Hint>
          „Aktiv“ ist vorerst nur eine Markierung im Studio. Das Übertragen nach HyperHDR folgt in Etappe 2, bis dahin
          kopierst du das JSON über „Exportieren“.
        </Hint>
      </Section>
      {layouts.map((layout) => (
        <LayoutRow key={layout.id} editor={editor} layout={layout} />
      ))}
    </>
  );
}
