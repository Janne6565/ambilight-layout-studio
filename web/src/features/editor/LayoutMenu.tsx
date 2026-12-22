import { ChevronDown } from "lucide-react";
import { useMemo, useState } from "react";
import { compileLayout, createLayout, modeText } from "@/domain/layout";
import type { Layout } from "@/domain/types";
import { StateBadge } from "@/features/device/StateBadge";
import { cn } from "@/lib/cn";
import { Button } from "@/ui/Button";
import { Label, TextField } from "@/ui/Field";
import { Popover } from "@/ui/Popover";
import { Hint } from "@/ui/Section";
import type { Editor } from "./useEditorLogic";

interface LayoutMenuProps {
  readonly editor: Editor;
  readonly onActivate: (layout: Layout) => void;
}

interface RowProps {
  readonly editor: Editor;
  readonly layout: Layout;
  readonly onOpen: () => void;
  readonly onActivate: () => void;
}

function LayoutRow({ editor, layout, onOpen, onActivate }: RowProps) {
  const { setup, device, saving } = editor;
  const zones = useMemo(() => compileLayout(setup, layout), [setup, layout]);
  const state = device.stateOf(layout.id, zones);
  const isOpen = editor.layout.id === layout.id;
  return (
    <div className={cn("flex items-center gap-1.5 rounded-[18px] pr-2", isOpen && "bg-raised")}>
      <button
        type="button"
        aria-current={isOpen}
        onClick={onOpen}
        className="min-w-0 flex-1 rounded-[18px] px-3 py-2.5 text-left"
      >
        <span className="wrap-anywhere block font-semibold">{layout.name || "Ohne Namen"}</span>
        <span className="block text-[13px] text-muted">{modeText(setup, layout)}</span>
      </button>
      <StateBadge state={state} />
      {state !== "active" && (
        <Button
          size="small"
          className="min-h-9 whitespace-nowrap bg-[#4a4038] text-accent-soft"
          disabled={saving || !layout.name.trim()}
          onClick={onActivate}
        >
          Aktiv setzen
        </Button>
      )}
    </div>
  );
}

function LayoutList({ editor, onActivate, close }: LayoutMenuProps & { readonly close: () => void }) {
  const { layout, layoutDraft, layouts, setup, saving } = editor;
  const [removing, setRemoving] = useState(false);
  const run = (action: () => unknown) => () => {
    void action();
    close();
  };
  return (
    <>
      <Label text="Name dieses Layouts" className="px-1 pt-1 pb-1.5">
        <TextField value={layout.name} onChange={(name) => layoutDraft.commit({ ...layout, name }, "name")} />
      </Label>
      <div className="flex flex-col gap-1">
        {layouts
          // For the open layout, what is on screen counts and not the last saved state.
          .map((item) => (item.id === layout.id ? layout : item))
          .map((item) => (
            <LayoutRow
              key={item.id}
              editor={editor}
              layout={item}
              onOpen={run(() => item.id !== layout.id && editor.open(item))}
              onActivate={run(() => onActivate(item))}
            />
          ))}
      </div>
      <div className="flex gap-1.5">
        <Button variant="raised" className="flex-1 px-2" disabled={saving} onClick={run(editor.saveCopy)}>
          Kopieren
        </Button>
        <Button
          variant="raised"
          className="flex-1 px-2"
          disabled={saving}
          onClick={run(() => editor.add(createLayout(setup, "Neues Layout"), "Neues Layout angelegt."))}
        >
          Neues Layout
        </Button>
      </div>
      <Button
        variant={removing ? "danger" : "ghost"}
        className="min-h-10 text-bad-soft"
        disabled={saving || layouts.length < 2}
        onClick={removing ? run(() => editor.remove(layout.id)) : () => setRemoving(true)}
      >
        {removing ? "Wirklich löschen?" : "Layout löschen"}
      </Button>
      <Hint className="px-1.5 pb-0.5">
        „Speichern“ ändert nur das Studio. Erst „Aktiv setzen“ überträgt ein Layout nach HyperHDR.
      </Hint>
    </>
  );
}

/** Shows the open layout. The menu renames, switches, copies and deletes. */
export function LayoutMenu(props: LayoutMenuProps) {
  const { layout, device, leds } = props.editor;
  const button = (
    <>
      <span className="max-w-[200px] truncate">{layout.name || "Ohne Namen"}</span>
      <StateBadge state={device.stateOf(layout.id, leds)} />
      <ChevronDown aria-hidden size={16} className="shrink-0" />
    </>
  );
  return (
    <Popover
      label="Layouts"
      button={button}
      buttonClass="flex min-h-11 max-w-full items-center gap-2.5 rounded-full bg-panel px-3.5 font-semibold text-[15px]"
    >
      {(close) => <LayoutList {...props} close={close} />}
    </Popover>
  );
}
