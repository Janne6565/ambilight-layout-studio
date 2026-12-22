import { LoaderCircle } from "lucide-react";
import type { ButtonHTMLAttributes } from "react";
import { cn } from "@/lib/cn";

const VARIANTS = {
  /** On a panel. */
  default: "bg-control text-ink",
  /** On a dialog or menu, which are lighter than a panel. */
  raised: "bg-raised text-ink",
  primary: "bg-accent font-bold text-accent-ink",
  light: "bg-ink text-ground",
  ghost: "bg-transparent text-ink",
  danger: "bg-bad-wash text-bad-soft",
} as const;

const SIZES = {
  small: "min-h-8 px-3 text-[13px] pointer-coarse:min-h-10",
  medium: "min-h-11 px-4.5",
  large: "min-h-12 px-5.5",
} as const;

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  readonly variant?: keyof typeof VARIANTS;
  readonly size?: keyof typeof SIZES;
  /** Round button that only holds an icon. Needs an aria-label. */
  readonly icon?: boolean;
  /** Set for toggles. */
  readonly pressed?: boolean;
  readonly loading?: boolean;
}

export function Button(props: ButtonProps) {
  const { variant = "default", size = "medium", icon, pressed, loading, disabled, className, ...rest } = props;
  return (
    <button
      type="button"
      aria-pressed={pressed}
      disabled={disabled || loading}
      className={cn(
        "inline-flex items-center justify-center gap-2 rounded-full font-semibold leading-tight",
        SIZES[size],
        icon && "size-11 min-h-0 shrink-0 px-0 pointer-coarse:min-h-0",
        VARIANTS[pressed ? "light" : variant],
        className,
      )}
      {...rest}
    >
      {loading && <LoaderCircle aria-hidden size={16} className="animate-spin" />}
      {rest.children}
    </button>
  );
}
