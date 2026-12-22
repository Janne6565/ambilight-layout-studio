import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useMemo } from "react";
import { activateLayout, getHyperHdrStatus, restoreBackup } from "@/app/api";
import { useStudio } from "@/app/StudioProvider";
import { parseLayout, sameZones } from "@/domain/exchange";
import { compileLayout } from "@/domain/layout";
import type { Layout, Zone } from "@/domain/types";

export const STATUS_KEY = ["hyperhdr", "status"] as const;
export const BACKUPS_KEY = ["hyperhdr", "backups"] as const;

const statusQuery = { queryKey: STATUS_KEY, queryFn: getHyperHdrStatus };

/** "changed": this layout was the last one sent, but HyperHDR runs something else by now. */
export type LayoutState = "active" | "changed" | null;

function readZones(leds: unknown): readonly Zone[] | null {
  const parsed = parseLayout(JSON.stringify(leds ?? null));
  return parsed.ok ? parsed.zones : null;
}

/** What runs on HyperHDR, and the two ways to change it. */
export function useDevice() {
  const client = useQueryClient();
  const { workspace, setup, layouts, save } = useStudio();
  const status = useQuery({ ...statusQuery, retry: false });
  // Without an answer nothing is known, not even what ran a minute ago.
  const current = status.isError ? undefined : status.data;
  const running = useMemo(() => readZones(current?.leds), [current]);

  const findLayout = (zones: readonly Zone[] | null) => {
    const matches = zones ? layouts.filter((layout) => sameZones(compileLayout(setup, layout), zones)) : [];
    return matches.find((layout) => layout.id === workspace.activeLayoutId) ?? matches[0];
  };
  const runningLayout = findLayout(running);
  const previous = runningLayout?.name ?? "Unbekanntes Layout";

  const stateOf = (id: string, zones: readonly Zone[]): LayoutState => {
    if (!running) return null;
    if (sameZones(zones, running)) return "active";
    // A webhook switches layouts without telling the studio. Then another one runs, and nothing has changed.
    return workspace.activeLayoutId === id && !runningLayout ? "changed" : null;
  };
  const refresh = () => client.invalidateQueries({ queryKey: ["hyperhdr"] });

  const activate = useMutation({
    mutationFn: (layout: Layout) => activateLayout(compileLayout(setup, layout), previous),
    retry: false,
    onSuccess: async (_, layout) => {
      // An open layout may have unsaved changes. What runs should also be stored.
      const known = workspace.layouts.some((item) => item.id === layout.id);
      const stored = { ...layout, updatedAt: new Date().toISOString() };
      const changed = !workspace.layouts.includes(layout);
      const next = known
        ? workspace.layouts.map((item) => (item.id === layout.id ? stored : item))
        : [...workspace.layouts, stored];
      await save({ ...workspace, layouts: changed ? next : workspace.layouts, activeLayoutId: layout.id });
    },
    onSettled: refresh,
  });
  const restore = useMutation({
    mutationFn: (id: string) => restoreBackup(id, previous),
    retry: false,
    onSuccess: async () => {
      const after = await client.fetchQuery({ ...statusQuery, staleTime: 0 });
      const activeLayoutId = findLayout(readZones(after.leds))?.id ?? null;
      if (activeLayoutId !== workspace.activeLayoutId) await save({ ...workspace, activeLayoutId });
    },
    onSettled: refresh,
  });
  return { status, loggedIn: current?.loggedIn ?? false, running, runningLayout, stateOf, activate, restore };
}

export type Device = ReturnType<typeof useDevice>;
