import { CircleAlert } from "lucide-react";
import { type ChangeEvent, type InputHTMLAttributes, type KeyboardEvent, type ReactNode, useState } from "react";
import { formatNumber, parseNumber } from "@/domain/format";
import { clamp } from "@/domain/geometry";
import { cn } from "@/lib/cn";

export const inputClass =
  "h-11 w-full min-w-0 rounded-[14px] bg-well px-3.5 font-semibold text-ink placeholder:font-normal placeholder:text-faint";

export const textAreaClass =
  "scroll-thin w-full resize-y whitespace-pre rounded-[20px] bg-well p-4 font-mono text-[12.5px]/[1.5] text-[#e4e0dc] placeholder:text-faint";

const boxClass =
  "outline-offset-2 has-[input:focus-visible]:outline-2 has-[input:focus-visible]:outline-accent aria-invalid:outline-2 aria-invalid:outline-bad";

interface LabelProps {
  readonly text: ReactNode;
  readonly children: ReactNode;
  readonly className?: string;
}

export function Label({ text, children, className }: LabelProps) {
  return (
    // biome-ignore lint/a11y/noLabelWithoutControl: the control is passed as children
    <label className={cn("flex min-w-0 flex-col gap-1.5 text-[13px] text-muted", className)}>
      <span>{text}</span>
      {children}
    </label>
  );
}

interface TextFieldProps extends Omit<InputHTMLAttributes<HTMLInputElement>, "value" | "onChange"> {
  readonly value: string;
  readonly onChange: (value: string) => void;
}

export function TextField({ value, onChange, className, ...props }: TextFieldProps) {
  return (
    <input
      value={value}
      maxLength={120}
      onChange={(event) => onChange(event.target.value)}
      className={cn(inputClass, className)}
      {...props}
    />
  );
}

export interface NumberFieldProps {
  readonly label: string;
  /** null shows an empty field. */
  readonly value: number | null;
  readonly onChange: (value: number) => void;
  /** Called when the field is emptied. Without it, an empty field is an error. */
  readonly onClear?: () => void;
  readonly decimals?: number;
  readonly min?: number;
  readonly max?: number;
  readonly step?: number;
  readonly computed?: boolean;
  readonly placeholder?: string;
  /** Second name, shown at the right edge of the label. */
  readonly code?: string;
  readonly title?: string;
  readonly className?: string;
}

/**
 * Takes a value over on Enter or when leaving the field, not on every keystroke: typing 48 must not
 * shorten a strip to 4 LEDs in between.
 */
function useNumberInput(props: NumberFieldProps) {
  const { value, onChange, onClear, decimals = 0, min = -9999, max = 9999, step = 1 } = props;
  const [draft, setDraft] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const shown = value === null ? "" : formatNumber(value, decimals);

  const reset = () => {
    setDraft(null);
    setError(null);
  };
  const commit = () => {
    if (draft === null) return;
    if (draft === shown) return reset();
    if (!draft.trim() && onClear) {
      onClear();
      return reset();
    }
    const parsed = parseNumber(draft);
    if (parsed === null) return setError("Zahl eingeben");
    if (decimals === 0 && !Number.isInteger(parsed)) return setError("Ganze Zahl eingeben");
    if (parsed < min || parsed > max) return setError(`${formatNumber(min)} bis ${formatNumber(max)}`);
    onChange(parsed);
    reset();
  };
  const handleKey = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key === "Enter") commit();
    if (event.key === "Escape" && draft !== null) {
      event.stopPropagation();
      reset();
    }
    const direction = event.key === "ArrowUp" ? 1 : event.key === "ArrowDown" ? -1 : 0;
    if (direction === 0 || props.computed) return;
    event.preventDefault();
    const from = (draft === null ? null : parseNumber(draft)) ?? value;
    if (from === null) return;
    const next = from + direction * step * (event.shiftKey ? 10 : 1);
    onChange(clamp(Number(next.toFixed(decimals)), min, max));
    reset();
  };

  const input = {
    inputMode: "decimal",
    value: draft ?? shown,
    placeholder: props.placeholder,
    readOnly: props.computed,
    "aria-invalid": error !== null,
    onChange: (event: ChangeEvent<HTMLInputElement>) => {
      setDraft(event.target.value);
      setError(null);
    },
    onBlur: commit,
    onKeyDown: handleKey,
  } as const;
  return { input, error };
}

function FieldError({ text }: { readonly text: string }) {
  return (
    <span role="alert" className="flex gap-1 font-medium text-[12.5px] text-bad">
      <CircleAlert aria-hidden size={14} className="mt-px shrink-0" />
      {text}
    </span>
  );
}

const bareInputClass = "w-full min-w-0 bg-transparent font-semibold text-[16px] text-ink outline-none";

/** Number in a box, with its name above it. */
export function NumberField(props: NumberFieldProps) {
  const { input, error } = useNumberInput(props);
  return (
    <label
      title={props.title}
      className={cn("flex min-w-0 flex-col rounded-2xl bg-well px-3.5 pt-[9px] pb-[7px]", boxClass, props.className)}
    >
      <span className="flex justify-between text-[12.5px] text-muted">
        {props.label}
        {props.code && <span>{props.code}</span>}
      </span>
      <input {...input} className={cn(bareInputClass, "py-0.5 placeholder:font-normal placeholder:text-faint")} />
      {error && <FieldError text={error} />}
    </label>
  );
}

/** Number in one line with its name. */
export function NumberRow({ className, children, ...props }: NumberFieldProps & { readonly children?: ReactNode }) {
  const { input, error } = useNumberInput(props);
  return (
    <div className={cn("flex min-h-12 flex-col justify-center rounded-2xl bg-well pr-1.5 pl-4", boxClass, className)}>
      <div className="flex items-center gap-2">
        <label title={props.title} className="flex min-w-0 flex-1 items-center gap-2">
          <span className="flex-1 text-dim">{props.label}</span>
          <input
            {...input}
            className={cn(bareInputClass, "h-10 w-16 text-right", props.computed && "text-accent-soft")}
          />
        </label>
        {children}
      </div>
      {error && <FieldError text={error} />}
    </div>
  );
}

interface SliderProps {
  readonly label: string;
  readonly value: number;
  /** The segments differ. The slider then stands at the first one's value. */
  readonly mixed?: boolean;
  readonly unit?: string;
  readonly min: number;
  readonly max: number;
  readonly onChange: (value: number) => void;
}

export function Slider({ label, value, mixed, unit = "", min, max, onChange }: SliderProps) {
  return (
    <label className="flex flex-col gap-1.5">
      <span className="flex justify-between">
        <span className="text-dim">{label}</span>
        <span className="font-semibold">{mixed ? "gemischt" : `${formatNumber(value)}${unit}`}</span>
      </span>
      <input
        type="range"
        min={min}
        max={max}
        value={value}
        onChange={(event) => onChange(event.target.valueAsNumber)}
        className="h-6 w-full pointer-coarse:h-10"
      />
    </label>
  );
}

interface SwitchProps {
  readonly label: string;
  readonly hint?: string;
  readonly checked: boolean;
  readonly disabled?: boolean;
  readonly onChange: (checked: boolean) => void;
}

export function Switch({ label, hint, checked, disabled, onChange }: SwitchProps) {
  return (
    <label className={cn("flex min-h-11 items-center gap-3", disabled ? "text-faint" : "cursor-pointer")}>
      <span className="min-w-0 flex-1">
        <span className="block font-medium">{label}</span>
        {hint && <span className="block text-[13px] text-muted">{hint}</span>}
      </span>
      <input
        type="checkbox"
        role="switch"
        aria-checked={checked}
        checked={checked}
        disabled={disabled}
        onChange={(event) => onChange(event.target.checked)}
        className="relative h-7 w-[46px] shrink-0 cursor-[inherit] appearance-none rounded-full bg-high transition-colors after:absolute after:top-1 after:left-1 after:size-5 after:rounded-full after:bg-ink after:transition-transform checked:bg-accent checked:after:translate-x-[18px] checked:after:bg-accent-ink disabled:opacity-40 motion-reduce:transition-none motion-reduce:after:transition-none"
      />
    </label>
  );
}
