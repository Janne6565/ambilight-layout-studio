import { type DragEvent, useState } from "react";
import { Shell } from "@/app/Shell";
import { RunBar } from "@/features/shared/RunBar";
import { Button } from "@/ui/Button";
import { Badge } from "@/ui/Section";
import { Segmented } from "@/ui/Segmented";
import { CheckPanel, StatsPanel } from "./CheckPanel";
import { CompareView } from "./CompareView";
import { DataStrip, EditorCanvas } from "./EditorCanvas";
import { EditorToolbar } from "./EditorToolbar";
import { ExportDialog } from "./ExportDialog";
import { GeneratorPanel } from "./GeneratorPanel";
import { ImportDialog } from "./ImportDialog";
import { LibraryPanel } from "./LibraryPanel";
import { LiveStatus } from "./LiveLogin";
import { SelectionPanel } from "./SelectionPanel";
import { type Editor, useEditorLogic } from "./useEditorLogic";

function hoverText({ hovered, leds }: Editor) {
  const led = hovered === null ? undefined : leds[hovered];
  if (!led) return "";
  const zone = [led.hmin, led.hmax, led.vmin, led.vmax].map((value) => value.toFixed(3)).join(" ");
  return `LED ${led.index} · ${led.segmentName} · ${zone}`;
}

function Workbench({ editor }: { readonly editor: Editor }) {
  const drop = (event: DragEvent) => {
    event.preventDefault();
    const [file] = event.dataTransfer.files;
    if (file) void editor.picture.loadFile(file);
  };
  return (
    // biome-ignore lint/a11y/noStaticElementInteractions: dropping a file is a shortcut for the button
    <div className="flex min-h-0 flex-1 flex-col" onDragOver={(event) => event.preventDefault()} onDrop={drop}>
      <EditorToolbar editor={editor} />
      <LiveStatus editor={editor} />
      <EditorCanvas editor={editor} />
      <div className="flex flex-col gap-1.5 border-line border-t bg-panel px-4 pt-2.5 pb-3">
        <div className="flex min-h-[18px] justify-between gap-3">
          <strong className="whitespace-nowrap font-semibold">Strip in Datenreihenfolge</strong>
          <span className="num truncate text-[12px]">{hoverText(editor)}</span>
        </div>
        <DataStrip editor={editor} />
        <RunBar
          runs={editor.runs}
          onPick={(run) =>
            editor.select(editor.leds.filter((led) => led.segmentId === run.key).map((led) => led.index))
          }
        />
      </div>
    </div>
  );
}

function LeftPanel({ editor }: { readonly editor: Editor }) {
  const [tab, setTab] = useState<"generator" | "library">("generator");
  const options = [
    { value: "generator", text: "Generator" },
    { value: "library", text: `Layouts (${editor.layouts.length})` },
  ] as const;
  return (
    <>
      <div className="border-line border-b px-4 py-3">
        <Segmented label="Bereich" options={options} value={tab} onChange={setTab} />
      </div>
      {tab === "generator" ? <GeneratorPanel editor={editor} /> : <LibraryPanel editor={editor} />}
    </>
  );
}

export function EditorPage() {
  const editor = useEditorLogic();
  const [dialog, setDialog] = useState<"import" | "export" | null>(null);
  const [comparing, setComparing] = useState(false);
  const { layout, layoutDraft, layoutDirty, layouts, workspace, saving } = editor;
  const close = () => setDialog(null);
  const status = (
    <>
      {workspace.activeLayoutId === layout.id && <Badge solid>Aktiv</Badge>}
      <span className="whitespace-nowrap">{layoutDirty ? "Nicht gespeichert" : "Gespeichert"}</span>
    </>
  );
  const actions = (
    <>
      <Button pressed={comparing} disabled={layouts.length < 2 && !comparing} onClick={() => setComparing(!comparing)}>
        Vergleichen
      </Button>
      <Button onClick={() => setDialog("import")}>Importieren</Button>
      <Button onClick={() => setDialog("export")}>Exportieren</Button>
      <Button
        variant="primary"
        loading={saving}
        disabled={!layoutDirty || !layout.name.trim()}
        onClick={() => void editor.save()}
      >
        Speichern
      </Button>
    </>
  );
  return (
    <Shell
      name={layout.name}
      nameLabel="Name des Layouts"
      onRename={(name) => layoutDraft.commit({ ...layout, name }, "name")}
      status={status}
      history={layoutDraft}
      actions={actions}
      left={<LeftPanel editor={editor} />}
      right={
        <>
          <SelectionPanel editor={editor} />
          <CheckPanel editor={editor} />
          <StatsPanel editor={editor} />
        </>
      }
    >
      {comparing ? <CompareView editor={editor} /> : <Workbench editor={editor} />}
      {dialog === "import" && <ImportDialog editor={editor} onClose={close} />}
      {dialog === "export" && (
        <ExportDialog name={layout.name} leds={editor.leds} checks={editor.checks} onClose={close} />
      )}
    </Shell>
  );
}
