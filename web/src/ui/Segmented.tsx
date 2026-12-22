import { cn } from "@/lib/cn";
import { Button } from "./Button";

interface SegmentedProps<T extends string> {
  readonly label: string;
  readonly options: readonly { readonly value: T; readonly text: string }[];
  /** null if no option applies, for example with mixed values. */
  readonly value: T | null;
  readonly onChange: (value: T) => void;
  readonly className?: string;
}

/** A row of joined buttons of which one is selected. */
export function Segmented<T extends string>({ label, options, value, onChange, className }: SegmentedProps<T>) {
  return (
    // biome-ignore lint/a11y/useSemanticElements: a fieldset would need a visible legend
    <div role="group" aria-label={label} className={cn("flex", className)}>
      {options.map((option) => (
        <Button
          key={option.value}
          pressed={option.value === value}
          onClick={() => onChange(option.value)}
          className="-ml-px flex-auto rounded-none first:ml-0 first:rounded-l-[3px] last:rounded-r-[3px]"
        >
          {option.text}
        </Button>
      ))}
    </div>
  );
}
