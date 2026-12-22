import { useState } from "react";
import { leds, uniqueName } from "@/domain/format";
import { createLayout } from "@/domain/layout";
import { copySetup } from "@/domain/rebuild";
import { createFromTemplate, type TemplateKind, totalLeds } from "@/domain/setup";
import type { Setup } from "@/domain/types";
import { Button } from "@/ui/Button";
import { Dialog } from "@/ui/Dialog";
import { Badge, Notice } from "@/ui/Section";
import type { SetupEditor } from "./useSetupLogic";

const TEMPLATES: readonly { kind: TemplateKind; name: string; hint: string; path: string }[] = [
  { kind: "u", name: "U-Form", hint: "unten, links, rechts", path: "M5 3v30h44V3" },
  { kind: "frame", name: "Rahmen", hint: "alle vier Seiten", path: "M5 3h44v30H5z" },
  { kind: "sides", name: "Nur Seiten", hint: "links und rechts", path: "M5 3v30M49 3v30" },
  { kind: "bottom", name: "Nur unten", hint: "ein Strip", path: "M9 33h36" },
  { kind: "empty", name: "Leer", hint: "ohne Segmente", path: "" },
];

interface StartDialogProps {
  readonly editor: SetupEditor;
  readonly onClose: () => void;
}

function useStartLogic({ editor, onClose }: StartDialogProps) {
  const { workspace, setup, draft, replace, toast } = editor;
  const names = workspace.setups.map((item) => item.name);
  const finish = async (saved: Promise<boolean>) => {
    if (!(await saved)) return;
    editor.pick(null);
    onClose();
  };
  const copy = () => finish(replace(copySetup(workspace, setup).workspace, "Kopie angelegt und geöffnet."));
  const use = (id: string) => finish(replace({ ...workspace, currentSetupId: id }, "Aufbau gewechselt."));
  const create = (kind: TemplateKind, name: string) => {
    const created = createFromTemplate(kind, uniqueName(name, names), draft.screen);
    const next = {
      ...workspace,
      currentSetupId: created.id,
      setups: [...workspace.setups, created],
      layouts: [...workspace.layouts, createLayout(created, "Präzise"), createLayout(created, "Vibe weich", "vibe")],
    };
    return finish(replace(next, "Neuer Aufbau angelegt."));
  };
  const remove = async (target: Setup) => {
    const layouts = workspace.layouts.filter((layout) => layout.setupId !== target.id);
    const active = layouts.some((layout) => layout.id === workspace.activeLayoutId) ? workspace.activeLayoutId : null;
    const setups = workspace.setups.filter((item) => item.id !== target.id);
    const saved = await editor.save({ ...workspace, setups, layouts, activeLayoutId: active });
    if (saved) toast(`„${target.name}“ und seine Layouts sind gelöscht.`);
  };
  return { copy, use, create, remove };
}

interface SetupRowProps {
  readonly editor: SetupEditor;
  readonly setup: Setup;
  readonly onUse: () => void;
  readonly onRemove: () => void;
}

function SetupRow({ editor, setup, onUse, onRemove }: SetupRowProps) {
  const [confirming, setConfirming] = useState(false);
  const layouts = editor.workspace.layouts.filter((layout) => layout.setupId === setup.id).length;
  return (
    <div className="flex flex-wrap items-center gap-2 border-line border-t pt-2">
      <span className="wrap-anywhere min-w-0 flex-1">
        {setup.name}
        <span className="block text-[12px] text-muted">
          {leds(totalLeds(setup))}, {layouts} {layouts === 1 ? "Layout" : "Layouts"}
        </span>
      </span>
      {setup.id === editor.setup.id ? (
        <Badge solid>Aktuell</Badge>
      ) : (
        <>
          <Button disabled={editor.saving} onClick={onUse}>
            Verwenden
          </Button>
          <Button
            variant={confirming ? "primary" : "ghost"}
            disabled={editor.saving}
            onClick={confirming ? onRemove : () => setConfirming(true)}
          >
            {confirming ? "Samt Layouts löschen" : "Löschen"}
          </Button>
        </>
      )}
    </div>
  );
}

export function StartDialog(props: StartDialogProps) {
  const { editor, onClose } = props;
  const { workspace, setupDirty, layoutDirty, saving } = editor;
  const { copy, use, create, remove } = useStartLogic(props);
  return (
    <Dialog title="Umbau beginnen" wide onClose={onClose}>
      {(setupDirty || layoutDirty) && (
        <Notice>
          Du hast ungespeicherte Änderungen{setupDirty ? " am Aufbau" : " am Layout"}. Wenn du den Aufbau wechselst,
          kopierst oder neu anlegst, gehen sie verloren.
        </Notice>
      )}
      <div className="grid grid-cols-2 gap-5 max-[640px]:grid-cols-1">
        <div className="flex flex-col gap-2">
          <h2 className="font-semibold text-white">Vorhandenen Aufbau nutzen</h2>
          <Button className="justify-start py-2" onClick={onClose}>
            Aktuellen Aufbau ändern
          </Button>
          <Button className="justify-start py-2" disabled={saving} onClick={() => void copy()}>
            Als neuen Aufbau kopieren
          </Button>
          <h2 className="mt-2 font-semibold text-white">Alle Aufbauten</h2>
          {workspace.setups.map((setup) => (
            <SetupRow
              key={setup.id}
              editor={editor}
              setup={setup}
              onUse={() => void use(setup.id)}
              onRemove={() => void remove(setup)}
            />
          ))}
        </div>
        <div className="flex flex-col gap-2">
          <h2 className="font-semibold text-white">Neu aus Vorlage</h2>
          {TEMPLATES.map(({ kind, name, hint, path }) => (
            <Button
              key={kind}
              disabled={saving}
              onClick={() => void create(kind, name)}
              className="justify-start gap-3.5 py-2 text-left"
            >
              <svg width={54} height={36} viewBox="0 0 54 36" aria-hidden>
                <rect x={9} y={7} width={36} height={21} fill="none" stroke="#7c8389" />
                <path d={path} stroke="#fff" strokeWidth={3} strokeDasharray="2 1.4" fill="none" />
              </svg>
              <span>
                {name}
                <span className="block font-normal text-[12px] text-muted">{hint}</span>
              </span>
            </Button>
          ))}
        </div>
      </div>
    </Dialog>
  );
}
