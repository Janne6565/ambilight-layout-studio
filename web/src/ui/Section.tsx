import type { ReactNode } from "react";
import { cn } from "@/lib/cn";

interface SectionProps {
  readonly title?: string;
  readonly children: ReactNode;
  readonly className?: string;
}

export function Section({ title, children, className }: SectionProps) {
  return (
    <section className={cn("flex flex-col gap-2.5 border-line border-b px-4 py-3.5", className)}>
      {title && <h2 className="font-semibold text-white">{title}</h2>}
      {children}
    </section>
  );
}

export function Hint({ children }: { readonly children: ReactNode }) {
  return <p className="text-[12px] text-muted">{children}</p>;
}

export function Notice({ children }: { readonly children: ReactNode }) {
  return <p className="rounded-[3px] border border-ink px-3 py-2.5">{children}</p>;
}

export function Badge({ children, solid }: { readonly children: ReactNode; readonly solid?: boolean }) {
  return (
    <span
      className={cn(
        "whitespace-nowrap rounded-[2px] border px-1.5 py-px font-semibold text-[11px]",
        solid ? "border-ink bg-ink text-ground" : "border-faint text-ink",
      )}
    >
      {children}
    </span>
  );
}
