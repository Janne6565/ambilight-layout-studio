import { type ReactNode, useEffect, useRef } from "react";
import { cn } from "@/lib/cn";
import { Button } from "./Button";

interface DialogProps {
  readonly title: string;
  readonly onClose: () => void;
  readonly wide?: boolean;
  readonly children: ReactNode;
}

/** Modal built on the native element, which brings focus handling and Escape along. */
export function Dialog({ title, onClose, wide, children }: DialogProps) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const dialog = ref.current;
    dialog?.showModal();
    return () => dialog?.close();
  }, []);
  return (
    <dialog
      ref={ref}
      aria-label={title}
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
      className={cn(
        "m-auto max-h-[calc(100dvh-32px)] w-[calc(100vw-32px)] overflow-y-auto rounded-[4px] border border-edge-strong bg-sheet p-5 text-ink backdrop:bg-black/70",
        wide ? "max-w-[920px]" : "max-w-[640px]",
      )}
    >
      <div className="flex flex-col gap-4">
        <div className="flex items-center gap-3">
          <h2 className="flex-1 font-semibold text-[16px] text-white">{title}</h2>
          <Button variant="ghost" onClick={onClose}>
            Schließen
          </Button>
        </div>
        {children}
      </div>
    </dialog>
  );
}
