import { getBackups } from "@/app/api";
import { Dialog } from "@/ui/Dialog";
import { Hint, Notice } from "@/ui/Section";
import { BackupList } from "./BackupList";
import { LoginForm } from "./LoginForm";
import { BACKUPS_KEY, type Device } from "./useDevice";

interface BackupsDialogProps {
  readonly device: Device;
  readonly onClose: () => void;
}

export function BackupsDialog({ device, onClose }: BackupsDialogProps) {
  const { restore, loggedIn, running, status } = device;
  return (
    <Dialog title="Sicherungen von HyperHDR" onClose={() => !restore.isPending && onClose()}>
      <p className="text-pretty text-soft">
        Vor jeder Änderung sichert das Studio das laufende Layout, auch vor einer Wiederherstellung. Es behält die
        letzten 50 und immer die allererste.
      </p>
      {status.error && <Notice>{status.error.message}</Notice>}
      {running && !loggedIn && <LoginForm />}
      <BackupList queryKey={BACKUPS_KEY} load={getBackups} restore={restore} disabled={!loggedIn} />
      <Hint>Zurückgespielt wird nur das Layout, keine andere Einstellung.</Hint>
    </Dialog>
  );
}
