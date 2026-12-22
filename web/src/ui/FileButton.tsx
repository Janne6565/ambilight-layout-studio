import type { ReactNode } from "react";
import { cn } from "@/lib/cn";

interface FileButtonProps {
  readonly accept: string;
  readonly onPick: (file: File) => void;
  readonly className?: string;
  readonly children: ReactNode;
}

export function FileButton({ accept, onPick, className, children }: FileButtonProps) {
  return (
    <label
      className={cn(
        "relative flex min-h-11 cursor-pointer items-center justify-center rounded-full bg-raised px-4.5 font-semibold outline-offset-2 has-focus-visible:outline-2 has-focus-visible:outline-accent hover:brightness-115",
        className,
      )}
    >
      {children}
      <input
        type="file"
        accept={accept}
        className="sr-only"
        onChange={(event) => {
          const file = event.target.files?.[0];
          // Reset, so that picking the same file again counts as a change.
          event.target.value = "";
          if (file) onPick(file);
        }}
      />
    </label>
  );
}
