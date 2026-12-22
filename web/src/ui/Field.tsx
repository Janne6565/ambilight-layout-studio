import { CircleAlert } from "lucide-react";
import { type InputHTMLAttributes, type KeyboardEvent, type ReactNode, useState } from "react";
import { formatNumber, parseNumber } from "@/domain/format";
import { clamp } from "@/domain/geometry";
import { cn } from "@/lib/cn";

export const inputClass =
  "h-[30px] w-full min-w-0 rounded-[3px] border border-edge bg-ground px-2 font-medium text-[13px] text-white placeholder:text-faint hover:border-edge-strong pointer-coarse:h-11";

interface LabelProps {
  readonly text: ReactNode;
  readonly children: ReactNode;
  readonly className?: string;
}

export function Label({ text, children, className }: LabelProps) {
  return (
    // biome-ignore lint/a11y/noLabelWithoutControl: the control is passed as children
    <label className={cn("flex min-w-0 flex-col gap-1 text-[12px] text-muted", className)}>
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
  readonly className?: string;
}

/**
 * Takes a value over on Enter or when leaving the field, not on every keystroke: typing 48 must not
 * shorten a strip to 4 LEDs in between.
 */
export function NumberField(props: NumberFieldProps) {
  const { label, value, onChange, onClear, decimals = 0, min = -9999, max = 9999, step = 1 } = props;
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

  return (
    <Label text={label} className={props.className}>
      <input
        inputMode="decimal"
        value={draft ?? shown}
        placeholder={props.placeholder}
        readOnly={props.computed}
        aria-invalid={error !== null}
        onChange={(event) => {
          setDraft(event.target.value);
          setError(null);
        }}
        onBlur={commit}
        onKeyDown={handleKey}
        className={cn(
          inputClass,
          "num",
          props.computed && "border-dashed bg-sheet text-ink",
          error && "border-2 border-white px-[7px]",
        )}
      />
      {props.computed && <span>berechnet</span>}
      {error && (
        <span role="alert" className="flex gap-1 font-medium text-white">
          <CircleAlert aria-hidden size={14} className="mt-px shrink-0" />
          {error}
        </span>
      )}
    </Label>
  );
}

interface SliderProps {
  readonly label: string;
  readonly value: number;
  readonly unit?: string;
  readonly min: number;
  readonly max: number;
  readonly onChange: (value: number) => void;
}

export function Slider({ label, value, unit = "", min, max, onChange }: SliderProps) {
  const text = (
    <span className="flex justify-between">
      {label}
      <span className="num text-white">
        {formatNumber(value)}
        {unit}
      </span>
    </span>
  );
  return (
    <Label text={text}>
      <input
        type="range"
        min={min}
        max={max}
        value={value}
        onChange={(event) => onChange(event.target.valueAsNumber)}
        className="h-[22px] w-full accent-ink pointer-coarse:h-10"
      />
    </Label>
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
    <label className={cn("flex min-h-[30px] items-center gap-2.5", disabled ? "text-faint" : "cursor-pointer")}>
      <span className="min-w-0 flex-1">
        {label}
        {hint && <span className="block text-[12px] text-muted">{hint}</span>}
      </span>
      <input
        type="checkbox"
        role="switch"
        aria-checked={checked}
        checked={checked}
        disabled={disabled}
        onChange={(event) => onChange(event.target.checked)}
        className="relative h-5 w-9 shrink-0 appearance-none rounded-full border border-edge-strong bg-ground transition-colors after:absolute after:top-[3px] after:left-[3px] after:size-3 after:rounded-full after:bg-soft after:transition-transform checked:border-ink checked:bg-ink checked:after:translate-x-4 checked:after:bg-ground disabled:opacity-40"
      />
    </label>
  );
}
