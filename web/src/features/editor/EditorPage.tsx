import { type DragEvent, useState } from "react";
import { Shell } from "@/app/Shell";
import type { Layout } from "@/domain/types";
import { ActivateDialog } from "@/features/device/ActivateDialog";
import { BackupsDialog } from "@/features/device/BackupsDialog";
import { StateBadge } from "@/features/device/DeviceSection";
import { WledDialog } from "@/features/device/WledDialog";
import { RunBar } from "@/features/shared/RunBar";
import { Button } from "@/ui/Button";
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
import { useShownColors } from "./useLiveColors";

function hoverText({ hovered, leds }: Editor) {
  const led = hovered === null ? undefined : leds[hovered];
  if (!led) return "";
  const zone = [led.hmin, led.hmax, led.vmin, led.vmax].map((value) => value.toFixed(3)).join(" ");
  return `LED ${led.index} · ${led.segmentName} · ${zone}`;
}

function StripTitle({ editor }: { readonly editor: Editor }) {
  const { fromDevice } = useShownColors(editor);
  return (
    <span className="whitespace-nowrap">
      <strong className="font-semibold">Strip in Datenreihenfolge</strong>
      {fromDevice && editor.colors && <span className="text-muted">, oben HyperHDR, unten geöffnetes Layout</span>}
    </span>
  );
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
          <StripTitle editor={editor} />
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

interface LeftPanelProps {
  readonly editor: Editor;
  readonly onActivate: (layout: Layout) => void;
  readonly onBackups: () => void;
}

function LeftPanel(props: LeftPanelProps) {
  const { editor } = props;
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
      {tab === "generator" ? <GeneratorPanel editor={editor} /> : <LibraryPanel {...props} />}
    </>
  );
}

export function EditorPage() {
  const editor = useEditorLogic();
  const [dialog, setDialog] = useState<"import" | "export" | "backups" | null>(null);
  const [activating, setActivating] = useState<Layout | null>(null);
  const [comparing, setComparing] = useState(false);
  const { layout, layoutDraft, layoutDirty, layouts, device, wled, saving } = editor;
  const close = () => setDialog(null);
  const activate = (item: Layout) => {
    device.activate.reset();
    setActivating(item);
  };
  // For the open layout, what is on screen counts and not the last saved state.
  const activateFromList = (item: Layout) => activate(item.id === layout.id ? layout : item);
  const showBackups = () => {
    device.restore.reset();
    setActivating(null);
    setDialog("backups");
  };
  const status = (
    <>
      <StateBadge state={device.stateOf(layout.id, editor.leds)} />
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
      <Button loading={saving} disabled={!layoutDirty || !layout.name.trim()} onClick={() => void editor.save()}>
        Speichern
      </Button>
      <Button
        variant="primary"
        disabled={saving || !layout.name.trim()}
        title="Zeigt zuerst den Vergleich mit dem laufenden Layout"
        onClick={() => activate(layout)}
      >
        Aktiv setzen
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
      left={<LeftPanel editor={editor} onActivate={activateFromList} onBackups={showBackups} />}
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
      {dialog === "backups" && <BackupsDialog device={device} onClose={close} />}
      {activating && (
        <ActivateDialog
          editor={editor}
          layout={activating}
          onClose={() => setActivating(null)}
          onBackups={showBackups}
        />
      )}
      {wled.open && <WledDialog wled={wled} />}
      {dialog === "export" && (
        <ExportDialog name={layout.name} leds={editor.leds} checks={editor.checks} onClose={close} />
      )}
    </Shell>
  );
}
