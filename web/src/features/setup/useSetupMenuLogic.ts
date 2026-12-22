import { uniqueName } from "@/domain/format";
import { createLayout } from "@/domain/layout";
import { copySetup } from "@/domain/rebuild";
import { createFromTemplate, type TemplateKind } from "@/domain/setup";
import type { Setup } from "@/domain/types";
import type { SetupEditor } from "./useSetupLogic";

/** Switching, copying, creating and deleting setups. All of these store right away. */
export function useSetupMenuLogic(editor: SetupEditor, close: () => void) {
  const { workspace, setup, draft, replace, toast } = editor;
  const finish = async (saved: Promise<boolean>) => {
    if (!(await saved)) return;
    editor.pick(null);
    close();
  };
  const copy = () => finish(replace(copySetup(workspace, setup).workspace, "Kopie angelegt und geöffnet."));
  const use = (id: string) => finish(replace({ ...workspace, currentSetupId: id }, "Aufbau gewechselt."));
  const create = (kind: TemplateKind, name: string) => {
    const names = workspace.setups.map((item) => item.name);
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
