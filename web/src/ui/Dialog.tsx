import { X } from "lucide-react";
import { type ReactNode, useEffect, useRef } from "react";
import { cn } from "@/lib/cn";
import { Button } from "./Button";

interface DialogProps {
  readonly title: string;
  readonly onClose: () => void;
  /** Sets the width with a max-w class. */
  readonly className?: string;
  readonly children: ReactNode;
}

/** Modal built on the native element, which brings focus handling and Escape along. */
export function Dialog({ title, onClose, className, children }: DialogProps) {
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
        "scroll-thin m-auto max-h-[calc(100dvh-32px)] w-[calc(100vw-32px)] max-w-[600px] overflow-y-auto rounded-[32px] bg-sheet p-6 text-ink backdrop:bg-[rgb(10_9_11/72%)] phone:p-4",
        className,
      )}
    >
      <div className="flex flex-col gap-4">
        <div className="flex items-center gap-3">
          <h2 className="wrap-anywhere min-w-0 flex-1 font-bold text-[22px] leading-tight">{title}</h2>
          <Button icon variant="raised" aria-label="Schließen" onClick={onClose}>
            <X aria-hidden size={18} />
          </Button>
        </div>
        {children}
      </div>
    </dialog>
  );
}
