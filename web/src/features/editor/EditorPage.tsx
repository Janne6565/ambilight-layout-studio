import { type DragEvent, useState } from "react";
import { HistoryButtons, SavedText, Shell, Workbench } from "@/app/Shell";
import type { Layout } from "@/domain/types";
import { ActivateDialog } from "@/features/device/ActivateDialog";
import { BackupsDialog } from "@/features/device/BackupsDialog";
import { DevicesMenu } from "@/features/device/DevicesMenu";
import { WledDialog } from "@/features/device/WledDialog";
import { WebhooksDialog } from "@/features/webhooks/WebhooksDialog";
import { Button } from "@/ui/Button";
import { CheckPanel } from "./CheckPanel";
import { DataStrip } from "./DataStrip";
import { EditorCanvas } from "./EditorCanvas";
import { ExportDialog } from "./ExportDialog";
import { ImportDialog } from "./ImportDialog";
import { LayoutMenu } from "./LayoutMenu";
import { LiveBar } from "./LiveBar";
import { MoreMenu } from "./MoreMenu";
import { SamplingPanel } from "./SamplingPanel";
import { SelectionPanel } from "./SelectionPanel";
import { StageBar } from "./StageBar";
import { type Editor, useEditorLogic } from "./useEditorLogic";

type OpenDialog = "import" | "export" | "backups" | "webhooks" | null;

function useDialogs({ device }: Editor) {
  const [dialog, setDialog] = useState<OpenDialog>(null);
  const [activating, setActivating] = useState<Layout | null>(null);
  const activate = (layout: Layout) => {
    device.activate.reset();
    setActivating(layout);
  };
  const showBackups = () => {
    device.restore.reset();
    setActivating(null);
    setDialog("backups");
  };
  const close = () => {
    setDialog(null);
    setActivating(null);
  };
  return { dialog, setDialog, activating, activate, showBackups, close };
}

function Stage({ editor }: { readonly editor: Editor }) {
  const drop = (event: DragEvent) => {
    event.preventDefault();
    const [file] = event.dataTransfer.files;
    if (file) void editor.picture.loadFile(file);
  };
  return (
    // biome-ignore lint/a11y/noStaticElementInteractions: dropping a file is a shortcut for the button
    <div className="flex min-h-0 flex-1 flex-col gap-1" onDragOver={(event) => event.preventDefault()} onDrop={drop}>
      <StageBar editor={editor} />
      <LiveBar editor={editor} />
      <EditorCanvas editor={editor} />
    </div>
  );
}

export function EditorPage() {
  const editor = useEditorLogic();
  const { dialog, setDialog, activating, activate, showBackups, close } = useDialogs(editor);
  const { layout, layoutDraft, layoutDirty, device, wled, saving } = editor;
  const named = layout.name.trim() !== "";
  const actions = (
    <>
      <HistoryButtons history={layoutDraft} />
      {layoutDirty ? (
        <Button loading={saving} disabled={!named} onClick={() => void editor.save()}>
          Speichern
        </Button>
      ) : (
        <SavedText />
      )}
      <Button
        variant="primary"
        disabled={saving || !named}
        title="Zeigt zuerst den Vergleich mit dem laufenden Layout"
        onClick={() => activate(layout)}
      >
        Aktiv setzen
      </Button>
      <MoreMenu
        onImport={() => setDialog("import")}
        onExport={() => setDialog("export")}
        onBackups={showBackups}
        onWebhooks={() => setDialog("webhooks")}
      />
    </>
  );
  return (
    <Shell
      lead={
        <>
          <LayoutMenu editor={editor} onActivate={activate} />
          <DevicesMenu device={device} wled={wled} onBackups={showBackups} />
        </>
      }
      actions={actions}
    >
      <Workbench
        leftLabel="Abtastung"
        left={<SamplingPanel editor={editor} />}
        rightLabel="Auswahl und Prüfung"
        right={
          <>
            <SelectionPanel editor={editor} />
            <CheckPanel editor={editor} />
          </>
        }
      >
        <Stage editor={editor} />
      </Workbench>
      <DataStrip editor={editor} />
      {dialog === "import" && <ImportDialog editor={editor} onClose={close} />}
      {dialog === "webhooks" && <WebhooksDialog onClose={close} />}
      {dialog === "backups" && <BackupsDialog device={device} onClose={close} />}
      {dialog === "export" && (
        <ExportDialog name={layout.name} leds={editor.leds} checks={editor.checks} onClose={close} />
      )}
      {activating && <ActivateDialog editor={editor} layout={activating} onClose={close} onBackups={showBackups} />}
      {wled.open && <WledDialog wled={wled} />}
    </Shell>
  );
}
