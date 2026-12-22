import { Link } from "@tanstack/react-router";
import { LogOut, Redo2, Undo2 } from "lucide-react";
import { type ReactNode, useEffect } from "react";
import { cn } from "@/lib/cn";
import { Button } from "@/ui/Button";
import { inputClass } from "@/ui/Field";
import { logout } from "./api";
import { useToast } from "./Toast";
import type { History } from "./useHistory";

const linkClass =
  "flex min-h-[30px] items-center border border-edge bg-raised px-2.5 font-medium text-[12.5px] first:rounded-l-[3px] last:-ml-px last:rounded-r-[3px] hover:bg-hover pointer-coarse:min-h-11 aria-[current=page]:border-ink aria-[current=page]:bg-ink aria-[current=page]:text-ground";

interface ShellProps {
  readonly name: string;
  readonly nameLabel: string;
  readonly onRename: (name: string) => void;
  readonly status: ReactNode;
  readonly history: Pick<History<unknown>, "undo" | "redo" | "canUndo" | "canRedo">;
  readonly actions: ReactNode;
  readonly left: ReactNode;
  readonly right: ReactNode;
  readonly children: ReactNode;
}

function useUndoKeys({ undo, redo }: ShellProps["history"]) {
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

function LogoutButton() {
  const toast = useToast();
  const leave = async () => {
    try {
      await logout();
      globalThis.location.assign("/");
    } catch (error) {
      toast(error instanceof Error ? error.message : "Abmelden fehlgeschlagen.");
    }
  };
  return (
    <Button icon variant="ghost" aria-label="Abmelden" title="Abmelden" onClick={() => void leave()}>
      <LogOut aria-hidden size={15} />
    </Button>
  );
}

/** Frame shared by both views: header, two side panels and the canvas between them. */
export function Shell(props: ShellProps) {
  const { history } = props;
  useUndoKeys(history);
  return (
    <div className="grid h-dvh grid-rows-[auto_minmax(0,1fr)] max-[1080px]:h-auto max-[1080px]:min-h-dvh">
      <header className="flex flex-wrap items-center gap-x-4 gap-y-2 border-line border-b bg-panel px-4 py-2.5">
        <h1 className="whitespace-nowrap font-semibold text-[14px] text-white">Ambilight Layout Studio</h1>
        <nav aria-label="Ansichten" className="flex">
          <Link to="/" className={linkClass}>
            Editor
          </Link>
          <Link to="/aufbau" className={linkClass}>
            Aufbau
          </Link>
        </nav>
        <div className="flex min-w-0 flex-[1_1_260px] items-center gap-2 text-[12px] text-muted">
          <input
            aria-label={props.nameLabel}
            value={props.name}
            maxLength={120}
            onChange={(event) => props.onRename(event.target.value)}
            className={cn(inputClass, "max-w-[200px]")}
          />
          {props.status}
        </div>
        <div className="flex flex-wrap gap-1.5">
          <Button
            icon
            aria-label="Rückgängig"
            title="Rückgängig (Strg+Z)"
            disabled={!history.canUndo}
            onClick={history.undo}
          >
            <Undo2 aria-hidden size={15} />
          </Button>
          <Button
            icon
            aria-label="Wiederholen"
            title="Wiederholen (Strg+Umschalt+Z)"
            disabled={!history.canRedo}
            onClick={history.redo}
          >
            <Redo2 aria-hidden size={15} />
          </Button>
          {props.actions}
          <LogoutButton />
        </div>
      </header>
      <div className="grid min-h-0 grid-cols-[304px_minmax(0,1fr)_296px] max-[1080px]:grid-cols-2 max-[640px]:grid-cols-1">
        <aside className="overflow-y-auto border-line border-r bg-panel">{props.left}</aside>
        <main className="flex min-h-0 min-w-0 flex-col max-[1080px]:-order-1 max-[1080px]:col-span-full">
          {props.children}
        </main>
        <aside className="overflow-y-auto border-line border-l bg-panel">{props.right}</aside>
      </div>
    </div>
  );
}

/** Wrapper that gives a canvas the free space, or a fixed share of the width on small screens. */
export const stageClass = "relative min-h-0 flex-1 max-[1080px]:h-[58vw] max-[1080px]:min-h-80 max-[1080px]:flex-none";
