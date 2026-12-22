import type { LayoutCheck } from "@/domain/types";
import { Button } from "@/ui/Button";
import type { CheckItem } from "@/ui/CheckList";
import type { Wled } from "./useWled";

/** Checks for display. Problems with the outputs lead to the comparison. */
export const checkItems = (
  checks: readonly LayoutCheck[],
  wled: Wled,
  onSelect?: (leds: readonly number[]) => void,
): CheckItem[] =>
  checks.map(({ level, text, leds, wled: concernsWled }) => ({
    level,
    text,
    action: concernsWled ? (
      <Button onClick={wled.show}>WLED-Abgleich öffnen</Button>
    ) : (
      leds && onSelect && <Button onClick={() => onSelect(leds)}>LEDs auswählen</Button>
    ),
  }));
