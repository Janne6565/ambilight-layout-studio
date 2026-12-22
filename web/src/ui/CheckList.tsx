import type { ReactNode } from "react";
import type { CheckLevel } from "@/domain/types";
import { cn } from "@/lib/cn";

const LEVELS: Readonly<Record<CheckLevel, { text: string; className: string }>> = {
  ok: { text: "OK", className: "border-edge text-muted" },
  info: { text: "Info", className: "border-edge-strong text-ink" },
  warning: { text: "Warnung", className: "border-ink text-white" },
  error: { text: "Fehler", className: "border-ink bg-ink text-ground" },
};

export interface CheckItem {
  readonly level: CheckLevel;
  readonly text: string;
  readonly action?: ReactNode;
}

export function CheckList({ items }: { readonly items: readonly CheckItem[] }) {
  return (
    <ul className="flex flex-col gap-2.5">
      {items.map((item) => (
        <li key={item.text} className="flex items-start gap-2">
          <span
            className={cn(
              "num w-[58px] shrink-0 rounded-[2px] border text-center font-semibold text-[11px]/[18px]",
              LEVELS[item.level].className,
            )}
          >
            {LEVELS[item.level].text}
          </span>
          <div className="flex min-w-0 flex-1 flex-col items-start gap-1.5">
            {item.text}
            {item.action}
          </div>
        </li>
      ))}
    </ul>
  );
}
