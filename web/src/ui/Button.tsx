import { LoaderCircle } from "lucide-react";
import type { ButtonHTMLAttributes } from "react";
import { cn } from "@/lib/cn";

const VARIANTS = {
  default: "border-edge bg-raised text-ink hover:not-disabled:border-edge-strong hover:not-disabled:bg-hover",
  primary: "border-ink bg-ink text-ground hover:not-disabled:bg-white",
  ghost: "border-transparent bg-transparent text-soft hover:not-disabled:bg-raised hover:not-disabled:text-white",
} as const;

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  readonly variant?: keyof typeof VARIANTS;
  /** Square button that only holds an icon. Needs an aria-label. */
  readonly icon?: boolean;
  /** Set for toggles. */
  readonly pressed?: boolean;
  readonly loading?: boolean;
}

export function Button({ variant = "default", icon, pressed, loading, disabled, className, ...props }: ButtonProps) {
  return (
    <button
      type="button"
      aria-pressed={pressed}
      disabled={disabled || loading}
      className={cn(
        "inline-flex min-h-[30px] items-center justify-center gap-1.5 whitespace-nowrap rounded-[3px] border px-2.5 py-1 font-medium text-[12.5px]/[1.2] pointer-coarse:min-h-11",
        icon && "w-[30px] shrink-0 px-0 pointer-coarse:w-11",
        VARIANTS[pressed ? "primary" : variant],
        "disabled:border-line disabled:bg-sheet disabled:text-faint",
        className,
      )}
      {...props}
    >
      {loading && <LoaderCircle aria-hidden size={14} className="animate-spin" />}
      {props.children}
    </button>
  );
}
