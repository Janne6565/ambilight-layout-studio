import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useMemo, useState } from "react";
import { changeWledOutputs, getWledStatus, restoreWledBackup } from "@/app/api";
import { useStudio } from "@/app/StudioProvider";
import { compareOutputs, wantedOutputs } from "@/domain/wled";

const WLED_KEY = ["wled"] as const;
export const WLED_BACKUPS_KEY = [...WLED_KEY, "backups"] as const;

/** What WLED is set to, compared with the stored setup, and the two ways to change it. */
export function useWled() {
  const client = useQueryClient();
  const { setup, setupDirty, workspace } = useStudio();
  const [open, setOpen] = useState(false);
  const status = useQuery({ queryKey: [...WLED_KEY, "status"], queryFn: getWledStatus, retry: false });
  // Without an answer nothing is known, not even what was set a minute ago.
  const current = status.isError ? undefined : status.data;
  const want = useMemo(() => wantedOutputs(setup), [setup]);
  const rows = useMemo(() => compareOutputs(want, current?.outputs ?? []), [want, current]);
  const differing = current ? rows.filter((row) => row.differences.length > 0).length : 0;

  const refresh = () => client.invalidateQueries({ queryKey: WLED_KEY });
  const apply = useMutation({ mutationFn: () => changeWledOutputs(want), retry: false, onSettled: refresh });
  const restore = useMutation({ mutationFn: restoreWledBackup, retry: false, onSettled: refresh });
  const show = () => {
    apply.reset();
    restore.reset();
    setOpen(true);
  };
  return {
    status,
    current,
    want,
    rows,
    differing,
    /** What WLED reports, or else the number typed in by hand. */
    count: current?.total ?? workspace.wledCount,
    setupName: setup.name,
    setupDirty,
    apply,
    restore,
    open,
    show,
    close: () => setOpen(false),
  };
}

export type Wled = ReturnType<typeof useWled>;
