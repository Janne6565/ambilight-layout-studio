import { type ReactNode, useEffect, useRef, useState } from "react";
import { cn } from "@/lib/cn";

interface PopoverProps {
  readonly label: string;
  /** Accessible name of the button, if its content does not say enough. */
  readonly buttonLabel?: string;
  readonly button: ReactNode;
  readonly buttonClass: string;
  readonly className?: string;
  readonly children: (close: () => void) => ReactNode;
}

/** Button with a menu. The menu hangs below the nearest positioned ancestor, so that it stays on small screens. */
export function Popover({ label, buttonLabel, button, buttonClass, className, children }: PopoverProps) {
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const close = () => setOpen(false);

  useEffect(() => {
    if (!open) return;
    const press = (event: PointerEvent) => {
      if (event.target instanceof Node && !root.current?.contains(event.target)) setOpen(false);
    };
    const key = (event: KeyboardEvent) => {
      if (event.key !== "Escape" || event.defaultPrevented) return;
      setOpen(false);
      trigger.current?.focus();
    };
    document.addEventListener("pointerdown", press, true);
    document.addEventListener("keydown", key);
    return () => {
      document.removeEventListener("pointerdown", press, true);
      document.removeEventListener("keydown", key);
    };
  }, [open]);

  return (
    <div ref={root} className="min-w-0">
      <button
        ref={trigger}
        type="button"
        aria-expanded={open}
        aria-label={buttonLabel}
        title={buttonLabel}
        onClick={() => setOpen(!open)}
        className={buttonClass}
      >
        {button}
      </button>
      {open && (
        <section
          aria-label={label}
          className={cn(
            "scroll-thin absolute top-full left-0 z-10 mt-2 flex max-h-[calc(100dvh-90px)] w-[360px] max-w-[calc(100vw-24px)] flex-col gap-2 overflow-y-auto rounded-3xl bg-card p-3 shadow-pop",
            className,
          )}
        >
          {children(close)}
        </section>
      )}
    </div>
  );
}

export const menuItemClass =
  "flex min-h-11 items-center justify-start rounded-[14px] bg-transparent px-3.5 text-left font-medium hover:bg-raised";
