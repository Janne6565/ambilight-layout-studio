import { Ellipsis } from "lucide-react";
import { logout } from "@/app/api";
import { useToast } from "@/app/Toast";
import { menuItemClass, Popover } from "@/ui/Popover";

interface MoreMenuProps {
  readonly onImport: () => void;
  readonly onExport: () => void;
  readonly onBackups: () => void;
  readonly onWebhooks: () => void;
}

export function MoreMenu({ onImport, onExport, onBackups, onWebhooks }: MoreMenuProps) {
  const toast = useToast();
  const leave = async () => {
    try {
      await logout();
      globalThis.location.assign("/");
    } catch (error) {
      toast(error instanceof Error ? error.message : "Abmelden fehlgeschlagen.");
    }
  };
  const items = [
    { text: "Layout importieren", run: onImport },
    { text: "Layout exportieren", run: onExport },
    { text: "Sicherungen von HyperHDR", run: onBackups },
    { text: "Webhooks", run: onWebhooks },
    { text: "Abmelden", run: () => void leave() },
  ];
  return (
    <Popover
      label="Mehr"
      buttonLabel="Mehr"
      button={<Ellipsis aria-hidden size={20} />}
      buttonClass="grid size-11 place-items-center rounded-full bg-panel"
      className="right-0 left-auto w-[230px] gap-0.5 p-2"
    >
      {(close) =>
        items.map(({ text, run }) => (
          <button
            key={text}
            type="button"
            className={menuItemClass}
            onClick={() => {
              close();
              run();
            }}
          >
            {text}
          </button>
        ))
      }
    </Popover>
  );
}
