import type { ReactNode } from "react";

interface FileButtonProps {
  readonly accept: string;
  readonly onPick: (file: File) => void;
  readonly children: ReactNode;
}

export function FileButton({ accept, onPick, children }: FileButtonProps) {
  return (
    <label className="inline-flex min-h-[30px] cursor-pointer items-center rounded-[3px] border border-edge bg-raised px-2.5 font-medium text-[12.5px] focus-within:outline-2 focus-within:outline-white hover:border-edge-strong hover:bg-hover pointer-coarse:min-h-11">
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
