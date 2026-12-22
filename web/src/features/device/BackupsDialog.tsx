import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { type Backup, getBackups } from "@/app/api";
import { useToast } from "@/app/Toast";
import { formatDate, leds } from "@/domain/format";
import { Button } from "@/ui/Button";
import { Dialog } from "@/ui/Dialog";
import { Hint, Notice } from "@/ui/Section";
import { LoginForm } from "./LoginForm";
import { BACKUPS_KEY, type Device } from "./useDevice";

interface BackupsDialogProps {
  readonly device: Device;
  readonly onClose: () => void;
}

export function BackupsDialog({ device, onClose }: BackupsDialogProps) {
  const toast = useToast();
  const [asking, setAsking] = useState<string | null>(null);
  const backups = useQuery({ queryKey: BACKUPS_KEY, queryFn: getBackups, retry: false });
  const { restore, loggedIn, running, status } = device;
  const run = (backup: Backup) => {
    if (asking !== backup.id) return setAsking(backup.id);
    setAsking(null);
    restore.mutate(backup.id, { onSuccess: () => toast("Sicherung wiederhergestellt.") });
  };
  return (
    <Dialog title="Sicherungen" onClose={() => !restore.isPending && onClose()}>
      <Hint>
        Vor jeder Änderung an HyperHDR sichert das Studio das laufende Layout, auch vor einer Wiederherstellung. Es
        behält die letzten 50 und immer die allererste. Zurückgespielt wird nur das Layout, keine andere Einstellung.
      </Hint>
      {status.error && <Notice>{status.error.message}</Notice>}
      {backups.error && <Notice>{backups.error.message}</Notice>}
      {restore.error && <Notice>{restore.error.message}</Notice>}
      {running && !loggedIn && <LoginForm />}
      {backups.isPending && <p>Lade Sicherungen …</p>}
      {backups.data?.length === 0 && <p>Noch keine Sicherung vorhanden.</p>}
      <ul className="flex flex-col">
        {backups.data?.map((backup) => (
          <li key={backup.id} className="flex flex-wrap items-center gap-x-3 gap-y-1 border-line border-t py-2">
            <span className="num w-[140px]">{formatDate(backup.createdAt)}</span>
            <span className="wrap-anywhere min-w-0 flex-[1_1_180px]">
              {backup.name}
              <span className="block text-[12px] text-muted">{leds(backup.count)}</span>
            </span>
            <Button
              variant={asking === backup.id ? "primary" : "default"}
              disabled={!loggedIn || restore.isPending}
              loading={restore.isPending && restore.variables === backup.id}
              onClick={() => run(backup)}
            >
              {asking === backup.id ? "Jetzt wiederherstellen?" : "Wiederherstellen"}
            </Button>
          </li>
        ))}
      </ul>
    </Dialog>
  );
}
