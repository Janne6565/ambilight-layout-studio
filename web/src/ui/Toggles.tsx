import { cn } from "@/lib/cn";

export interface Toggle {
  readonly text: string;
  readonly on: boolean;
  readonly flip: () => void;
  readonly title?: string;
  readonly className?: string;
}

/** What the canvas shows. A dot says whether it is on. */
export function Toggles({ items }: { readonly items: readonly Toggle[] }) {
  return (
    // biome-ignore lint/a11y/useSemanticElements: a fieldset would need a visible legend
    <div
      role="group"
      aria-label="Anzeigen"
      className="flex flex-wrap justify-center gap-0.5 rounded-[22px] bg-panel p-1"
    >
      {items.map(({ text, on, flip, title, className }) => (
        <button
          key={text}
          type="button"
          title={title}
          aria-pressed={on}
          onClick={flip}
          className={cn(
            "flex min-h-9 items-center gap-[7px] rounded-[18px] px-[11px] font-medium text-[13px] text-faint aria-pressed:text-ink",
            className,
          )}
        >
          <span
            aria-hidden
            className={cn("size-2 rounded-full border-[1.5px]", on ? "border-accent bg-accent" : "border-[#7e7a77]")}
          />
          {text}
        </button>
      ))}
    </div>
  );
}
