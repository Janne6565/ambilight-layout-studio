import { useMutation, useQueryClient } from "@tanstack/react-query";
import { createContext, type ReactNode, useCallback, useContext, useEffect, useMemo } from "react";
import { setupChanged } from "@/domain/rebuild";
import type { Layout, Setup, Workspace } from "@/domain/types";
import { isEqual } from "@/lib/equal";
import { ApiError, putWorkspace } from "./api";
import { useToast } from "./Toast";
import { type History, useHistory } from "./useHistory";

interface Studio {
  /** What is stored on the Pi. */
  readonly workspace: Workspace;
  /** The stored current setup. Layouts are always computed from this one. */
  readonly setup: Setup;
  /** Stored layouts of the current setup. */
  readonly layouts: readonly Layout[];
  readonly layoutDraft: History<Layout>;
  readonly setupDraft: History<Setup>;
  readonly layoutDirty: boolean;
  readonly setupDirty: boolean;
  readonly saving: boolean;
  /** Stores a workspace. Resolves to false if that failed; the user has been told by then. */
  readonly save: (next: Workspace, message?: string) => Promise<boolean>;
  /** Stores a workspace and restarts both drafts from it. */
  readonly replace: (next: Workspace, message?: string, layoutId?: string) => Promise<boolean>;
}

const StudioContext = createContext<Studio | null>(null);

export function useStudio(): Studio {
  const studio = useContext(StudioContext);
  if (!studio) throw new Error("useStudio needs a StudioProvider");
  return studio;
}

const sameLayout = (a: Layout, b: Layout) => isEqual({ ...a, updatedAt: "" }, { ...b, updatedAt: "" });

export function currentSetup(workspace: Workspace): Setup {
  const setup = workspace.setups.find((s) => s.id === workspace.currentSetupId) ?? workspace.setups[0];
  if (!setup) throw new Error("the workspace has no setup");
  return setup;
}

function firstLayout(workspace: Workspace, preferred?: string): Layout {
  const own = workspace.layouts.filter((layout) => layout.setupId === workspace.currentSetupId);
  const layout = own.find((l) => l.id === preferred) ?? own.find((l) => l.id === workspace.activeLayoutId) ?? own[0];
  if (!layout) throw new Error("the current setup has no layout");
  return layout;
}

interface StudioProviderProps {
  readonly workspace: Workspace;
  readonly children: ReactNode;
}

export function StudioProvider({ workspace, children }: StudioProviderProps) {
  const client = useQueryClient();
  const toast = useToast();
  const layoutDraft = useHistory(() => firstLayout(workspace));
  const setupDraft = useHistory(() => currentSetup(workspace));
  const { mutateAsync, isPending } = useMutation({ mutationFn: putWorkspace });

  const save = useCallback(
    async (next: Workspace, message?: string) => {
      try {
        client.setQueryData(["workspace"], await mutateAsync(next));
        if (message) toast(message);
        return true;
      } catch (error) {
        if (error instanceof ApiError && error.status === 401) {
          // Keep the page: a login in another tab is enough, and the draft survives.
          toast("Deine Anmeldung ist abgelaufen. Melde dich in einem zweiten Tab an und speichere dann erneut.");
        } else if (error instanceof ApiError && error.status === 409) {
          toast("Die Daten wurden in einem anderen Fenster geändert. Exportiere dein Layout und lade die Seite neu.");
        } else {
          toast(error instanceof Error ? error.message : "Speichern fehlgeschlagen.");
        }
        return false;
      }
    },
    [client, mutateAsync, toast],
  );
  const resetLayout = layoutDraft.reset;
  const resetSetup = setupDraft.reset;
  const replace = useCallback(
    async (next: Workspace, message?: string, layoutId?: string) => {
      if (!(await save(next, message))) return false;
      resetLayout(firstLayout(next, layoutId));
      resetSetup(currentSetup(next));
      return true;
    },
    [save, resetLayout, resetSetup],
  );

  const setup = currentSetup(workspace);
  const saved = workspace.layouts.find((layout) => layout.id === layoutDraft.value.id);
  const layoutDirty = useMemo(() => !saved || !sameLayout(saved, layoutDraft.value), [saved, layoutDraft.value]);
  const setupDirty = useMemo(() => setupChanged(setup, setupDraft.value), [setup, setupDraft.value]);

  useEffect(() => {
    if (!layoutDirty && !setupDirty) return;
    const warn = (event: BeforeUnloadEvent) => event.preventDefault();
    globalThis.addEventListener("beforeunload", warn);
    return () => globalThis.removeEventListener("beforeunload", warn);
  }, [layoutDirty, setupDirty]);

  const layouts = useMemo(
    () => workspace.layouts.filter((layout) => layout.setupId === setup.id),
    [workspace.layouts, setup.id],
  );
  const studio: Studio = {
    workspace,
    setup,
    layouts,
    layoutDraft,
    setupDraft,
    layoutDirty,
    setupDirty,
    saving: isPending,
    save,
    replace,
  };
  return <StudioContext value={studio}>{children}</StudioContext>;
}
