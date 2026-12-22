import { Link } from "@tanstack/react-router";
import { Redo2, Undo2 } from "lucide-react";
import { type ReactNode, useEffect } from "react";
import { Button } from "@/ui/Button";
import { Logo } from "@/ui/Logo";
import type { History } from "./useHistory";

const VIEWS = [
  { to: "/aufbau", text: "Aufbau" },
  { to: "/", text: "Layout" },
  { to: "/vergleichen", text: "Vergleichen" },
] as const;

type Steps = Pick<History<unknown>, "undo" | "redo" | "canUndo" | "canRedo">;

function useUndoKeys({ undo, redo }: Steps) {
  useEffect(() => {
    const handle = (event: KeyboardEvent) => {
      if (!(event.ctrlKey || event.metaKey) || document.querySelector("dialog[open]")) return;
      const target = event.target;
      const typing = target instanceof HTMLInputElement && !["range", "checkbox"].includes(target.type);
      if (typing || target instanceof HTMLTextAreaElement) return;
      const key = event.key.toLowerCase();
      if (key !== "z" && key !== "y") return;
      event.preventDefault();
      if (key === "y" || event.shiftKey) redo();
      else undo();
    };
    globalThis.addEventListener("keydown", handle);
    return () => globalThis.removeEventListener("keydown", handle);
  }, [undo, redo]);
}

/** Undo and redo, also with the keyboard. */
export function HistoryButtons({ history }: { readonly history: Steps }) {
  useUndoKeys(history);
  const { undo, redo, canUndo, canRedo } = history;
  return (
    <>
      <Button
        icon
        variant="ghost"
        aria-label="Rückgängig"
        title="Rückgängig (Strg+Z)"
        disabled={!canUndo}
        onClick={undo}
      >
        <Undo2 aria-hidden size={20} strokeWidth={1.8} />
      </Button>
      <Button
        icon
        variant="ghost"
        aria-label="Wiederholen"
        title="Wiederholen (Strg+Umschalt+Z)"
        disabled={!canRedo}
        onClick={redo}
      >
        <Redo2 aria-hidden size={20} strokeWidth={1.8} />
      </Button>
    </>
  );
}

export const SavedText = () => <span className="px-2 text-[13px] text-faint">Gespeichert</span>;

interface ShellProps {
  /** Next to the logo. Menus in here open at its left edge. */
  readonly lead: ReactNode;
  readonly actions: ReactNode;
  readonly children: ReactNode;
}

/** Frame shared by all views: one line on top, the rest belongs to the view. */
export function Shell({ lead, actions, children }: ShellProps) {
  return (
    <div className="flex h-dvh min-h-[720px] flex-col gap-3 overflow-x-clip p-3 narrow:h-auto narrow:min-h-dvh">
      <header className="relative z-5 flex flex-wrap items-center gap-3">
        <div className="relative flex min-w-fit flex-[1_1_280px] items-center gap-2.5 phone:min-w-0 phone:flex-wrap">
          <Logo />
          {lead}
        </div>
        <nav aria-label="Ansichten" className="flex gap-1 rounded-[26px] bg-panel p-1">
          {VIEWS.map(({ to, text }) => (
            <Link
              key={to}
              to={to}
              className="flex min-h-10 items-center rounded-[20px] px-5 font-semibold text-dim aria-[current=page]:bg-ink aria-[current=page]:text-ground"
            >
              {text}
            </Link>
          ))}
        </nav>
        <div className="relative flex flex-[1_1_280px] flex-wrap items-center justify-end gap-1.5">{actions}</div>
      </header>
      {children}
    </div>
  );
}

interface WorkbenchProps {
  readonly left: ReactNode;
  readonly leftLabel: string;
  readonly right: ReactNode;
  readonly rightLabel: string;
  readonly children: ReactNode;
}

/** The canvas between two columns. On small screens it comes first and the columns follow below. */
export function Workbench({ left, leftLabel, right, rightLabel, children }: WorkbenchProps) {
  return (
    <div className="flex min-h-0 flex-1 gap-3 narrow:flex-none narrow:flex-col">
      <aside
        aria-label={leftLabel}
        className="scroll-thin relative z-2 flex w-[296px] shrink-0 flex-col gap-4.5 overflow-y-auto rounded-[28px] bg-panel/92 p-5 narrow:w-auto"
      >
        {left}
      </aside>
      <main className="flex min-w-0 flex-1 flex-col gap-1 narrow:-order-1 narrow:flex-none">{children}</main>
      <aside
        aria-label={rightLabel}
        className="scroll-thin relative z-2 flex w-[296px] shrink-0 flex-col gap-3 overflow-y-auto rounded-[28px] narrow:w-auto"
      >
        {right}
      </aside>
    </div>
  );
}

/** Wrapper that gives a canvas the free space, or a fixed share of the width on small screens. */
export const stageClass = "relative min-h-0 flex-1 narrow:h-[66vw] narrow:flex-none";
export const canvasClass =
  "absolute inset-0 size-full touch-none select-none overflow-visible rounded-[28px] -outline-offset-4";
