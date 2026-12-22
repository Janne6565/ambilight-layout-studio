import { Check, CircleAlert, Info, type LucideIcon, TriangleAlert } from "lucide-react";
import type { ReactNode } from "react";
import type { CheckLevel } from "@/domain/types";

const LEVELS: Readonly<Record<CheckLevel, { text: string; icon: LucideIcon; className: string }>> = {
  ok: { text: "OK", icon: Check, className: "text-ok" },
  info: { text: "Info", icon: Info, className: "text-dim" },
  warning: { text: "Warnung", icon: TriangleAlert, className: "text-warn" },
  error: { text: "Fehler", icon: CircleAlert, className: "text-bad" },
};

export interface CheckItem {
  readonly level: CheckLevel;
  readonly text: string;
  readonly action?: ReactNode;
}

export function CheckList({ items }: { readonly items: readonly CheckItem[] }) {
  return (
    <ul className="flex flex-col gap-3">
      {items.map((item) => {
        const { text, icon: Icon, className } = LEVELS[item.level];
        return (
          <li key={item.text} className="flex items-start gap-2.5">
            <Icon role="img" aria-label={text} size={20} strokeWidth={1.9} className={`shrink-0 ${className}`} />
            <div className="flex min-w-0 flex-1 flex-col items-start gap-1.5 text-pretty">
              {item.text}
              {item.action}
            </div>
          </li>
        );
      })}
    </ul>
  );
}
