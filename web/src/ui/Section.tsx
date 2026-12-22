import type { ReactNode } from "react";
import { cn } from "@/lib/cn";

interface BoxProps {
  readonly children: ReactNode;
  readonly className?: string;
}

/** Rounded surface that the side columns and the strip are made of. */
export function Panel({ title, children, className }: BoxProps & { readonly title?: string }) {
  return (
    <section className={cn("flex flex-col gap-3.5 rounded-[28px] bg-panel/92 p-5", className)}>
      {title && <Title>{title}</Title>}
      {children}
    </section>
  );
}

export const Title = ({ children, className }: BoxProps) => (
  <h2 className={cn("font-bold text-[18px] leading-tight", className)}>{children}</h2>
);

export const Hint = ({ children, className }: BoxProps) => (
  <p className={cn("text-pretty text-[13px] text-muted", className)}>{children}</p>
);

export const Notice = ({ children }: BoxProps) => (
  <p className="text-pretty rounded-[18px] bg-warn-wash px-4 py-3.5 text-warn-soft">{children}</p>
);

/** One figure with its caption. */
export function Figure({ value, text, bad }: { value: ReactNode; text: string; bad?: boolean }) {
  return (
    <div className="rounded-2xl bg-well px-3.5 py-2.5">
      <div className={cn("font-bold text-[24px] leading-[1.15]", bad && "text-bad")}>{value}</div>
      <div className="text-[13px] text-muted">{text}</div>
    </div>
  );
}

const DOTS = { ok: "bg-[#8fd3a0]", warning: "bg-warn", error: "bg-bad", unknown: "bg-[#7e7a77]" } as const;
export type DotState = keyof typeof DOTS;

export const StatusDot = ({ state }: { readonly state: DotState }) => (
  <span aria-hidden className={cn("size-[9px] shrink-0 rounded-full", DOTS[state])} />
);
