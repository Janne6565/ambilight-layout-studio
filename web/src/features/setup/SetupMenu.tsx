import { ChevronDown } from "lucide-react";
import { useState } from "react";
import { leds, plural } from "@/domain/format";
import { type TemplateKind, totalLeds } from "@/domain/setup";
import type { Setup } from "@/domain/types";
import { cn } from "@/lib/cn";
import { Button } from "@/ui/Button";
import { Label, TextField } from "@/ui/Field";
import { Popover } from "@/ui/Popover";
import { Notice } from "@/ui/Section";
import type { SetupEditor } from "./useSetupLogic";
import { useSetupMenuLogic } from "./useSetupMenuLogic";

const TEMPLATES: readonly { kind: TemplateKind; name: string; path: string }[] = [
  { kind: "u", name: "U-Form", path: "M5 5v26h44V5" },
  { kind: "frame", name: "Rahmen", path: "M5 5h44v26H5z" },
  { kind: "sides", name: "Nur Seiten", path: "M5 5v26M49 5v26" },
  { kind: "bottom", name: "Nur unten", path: "M9 31h36" },
  { kind: "empty", name: "Leer", path: "" },
];

interface SetupRowProps {
  readonly editor: SetupEditor;
  readonly setup: Setup;
  readonly onUse: () => void;
  readonly onRemove: () => void;
}

function SetupRow({ editor, setup, onUse, onRemove }: SetupRowProps) {
  const [confirming, setConfirming] = useState(false);
  const isCurrent = setup.id === editor.setup.id;
  const layouts = editor.workspace.layouts.filter((layout) => layout.setupId === setup.id).length;
  return (
    <div className={cn("flex items-center gap-1 rounded-[18px] pr-2", isCurrent && "bg-raised")}>
      <button
        type="button"
        aria-current={isCurrent}
        disabled={isCurrent || editor.saving}
        onClick={onUse}
        className="min-w-0 flex-1 rounded-[18px] px-3 py-2.5 text-left disabled:opacity-100"
      >
        <span className="wrap-anywhere block font-semibold">{setup.name}</span>
        <span className="block text-[13px] text-muted">
          {leds(totalLeds(setup))}, {plural(layouts, "Layout", "Layouts")}
        </span>
      </button>
      {!isCurrent && (
        <Button
          size="small"
          variant={confirming ? "danger" : "ghost"}
          className="min-h-9 text-bad-soft"
          disabled={editor.saving}
          onClick={confirming ? onRemove : () => setConfirming(true)}
        >
          {confirming ? "Samt Layouts löschen" : "Löschen"}
        </Button>
      )}
    </div>
  );
}

function Templates({ disabled, onPick }: { disabled: boolean; onPick: (kind: TemplateKind, name: string) => void }) {
  return (
    <div className="flex flex-col gap-2">
      <span className="text-[13px] text-muted">Neu beginnen mit</span>
      <div className="grid grid-cols-3 gap-1.5">
        {TEMPLATES.map(({ kind, name, path }) => (
          <button
            key={kind}
            type="button"
            disabled={disabled}
            onClick={() => onPick(kind, name)}
            className="flex flex-col items-center gap-2 rounded-[18px] bg-raised px-1 pt-3 pb-2.5 font-semibold text-[13px]"
          >
            <svg width={54} height={36} viewBox="0 0 54 36" aria-hidden>
              <rect x={12} y={9} width={30} height={17} rx={3} fill="#56545b" />
              <path
                d={path}
                fill="none"
                stroke="#ffbd8a"
                strokeWidth={3}
                strokeLinecap="round"
                strokeDasharray="0.1 5"
              />
            </svg>
            {name}
          </button>
        ))}
      </div>
    </div>
  );
}

function SetupList({ editor, close }: { readonly editor: SetupEditor; readonly close: () => void }) {
  const { workspace, draft, setupDraft, setupDirty, layoutDirty, saving } = editor;
  const { copy, use, create, remove } = useSetupMenuLogic(editor, close);
  return (
    <>
      <Label text="Name dieses Aufbaus">
        <TextField value={draft.name} onChange={(name) => setupDraft.commit({ ...draft, name }, "name")} />
      </Label>
      {(setupDirty || layoutDirty) && (
        <Notice>
          Du hast ungespeicherte Änderungen{setupDirty ? " am Aufbau" : " am Layout"}. Wenn du den Aufbau wechselst,
          kopierst oder neu anlegst, gehen sie verloren.
        </Notice>
      )}
      <div className="flex flex-col gap-1">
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
      <Button variant="raised" disabled={saving} onClick={() => void copy()}>
        Aufbau kopieren
      </Button>
      <Templates disabled={saving} onPick={(kind, name) => void create(kind, name)} />
    </>
  );
}

/** Shows the open setup. The menu renames, switches, copies, creates and deletes. */
export function SetupMenu({ editor }: { readonly editor: SetupEditor }) {
  const button = (
    <>
      <span className="max-w-[200px] truncate">{editor.draft.name || "Ohne Namen"}</span>
      <ChevronDown aria-hidden size={16} className="shrink-0" />
    </>
  );
  return (
    <Popover
      label="Aufbau wechseln"
      button={button}
      buttonClass="flex min-h-11 max-w-full items-center gap-2.5 rounded-full bg-panel px-3.5 font-semibold text-[15px]"
      className="gap-3.5 p-4"
    >
      {(close) => <SetupList editor={editor} close={close} />}
    </Popover>
  );
}
