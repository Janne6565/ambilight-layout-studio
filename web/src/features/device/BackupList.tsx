import { type QueryKey, type UseMutationResult, useQuery } from "@tanstack/react-query";
import { useState } from "react";
import type { Backup } from "@/app/api";
import { useToast } from "@/app/Toast";
import { formatDate, leds } from "@/domain/format";
import { Button } from "@/ui/Button";
import { Notice } from "@/ui/Section";

interface BackupListProps {
  readonly queryKey: QueryKey;
  readonly load: () => Promise<Backup[]>;
  readonly restore: UseMutationResult<void, Error, string>;
  readonly disabled: boolean;
}

/** Backups of one device. Restoring one takes a second click. */
export function BackupList({ queryKey, load, restore, disabled }: BackupListProps) {
  const toast = useToast();
  const [asking, setAsking] = useState<string | null>(null);
  const backups = useQuery({ queryKey, queryFn: load, retry: false });
  const run = (backup: Backup) => {
    if (asking !== backup.id) return setAsking(backup.id);
    setAsking(null);
    restore.mutate(backup.id, { onSuccess: () => toast("Sicherung wiederhergestellt.") });
  };
  return (
    <>
      {backups.error && <Notice>{backups.error.message}</Notice>}
      {restore.error && <Notice>{restore.error.message}</Notice>}
      {backups.isPending && <p>Lade Sicherungen …</p>}
      {backups.data?.length === 0 && <p>Noch keine Sicherung vorhanden.</p>}
      <ul className="flex flex-col gap-1.5">
        {backups.data?.map((backup) => (
          <li
            key={backup.id}
            className="flex flex-wrap items-center gap-x-3.5 gap-y-1.5 rounded-[22px] bg-tile py-2 pr-2 pl-4.5"
          >
            <span className="wrap-anywhere min-w-0 flex-[1_1_180px]">
              <span className="block font-semibold">{backup.name}</span>
              <span className="block text-[13px] text-dim">
                {formatDate(backup.createdAt)}, {leds(backup.count)}
              </span>
            </span>
            <Button
              variant={asking === backup.id ? "primary" : "default"}
              className={asking === backup.id ? "font-semibold" : "bg-high"}
              disabled={disabled || restore.isPending}
              loading={restore.isPending && restore.variables === backup.id}
              onClick={() => run(backup)}
            >
              {asking === backup.id ? "Jetzt wiederherstellen?" : "Wiederherstellen"}
            </Button>
          </li>
        ))}
      </ul>
    </>
  );
}
