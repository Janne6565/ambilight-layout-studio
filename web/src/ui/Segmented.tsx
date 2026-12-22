import { cn } from "@/lib/cn";

interface SegmentedProps<T extends string> {
  readonly label: string;
  readonly options: readonly { readonly value: T; readonly text: string; readonly title?: string }[];
  /** null if no option applies, for example with mixed values. */
  readonly value: T | null;
  readonly onChange: (value: T) => void;
  readonly className?: string;
}

/** A pill-shaped track with buttons of which one is selected. */
export function Segmented<T extends string>({ label, options, value, onChange, className }: SegmentedProps<T>) {
  return (
    // biome-ignore lint/a11y/useSemanticElements: a fieldset would need a visible legend
    <div
      role="group"
      aria-label={label}
      className={cn("flex flex-wrap gap-0.5 rounded-[21px] bg-well p-[3px]", className)}
    >
      {options.map((option) => (
        <button
          key={option.value}
          type="button"
          title={option.title}
          aria-pressed={option.value === value}
          onClick={() => onChange(option.value)}
          className="wrap-anywhere min-h-9 min-w-0 flex-auto rounded-[18px] px-2 font-semibold text-[13px] text-dim leading-tight aria-pressed:bg-ink aria-pressed:text-ground pointer-coarse:min-h-10"
        >
          {option.text}
        </button>
      ))}
    </div>
  );
}
