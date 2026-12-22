import { formatNumber } from "@/domain/format";
import { checkItems } from "@/features/device/checkItems";
import { CheckList } from "@/ui/CheckList";
import { NumberField } from "@/ui/Field";
import { Figure, Panel } from "@/ui/Section";
import type { Editor } from "./useEditorLogic";

/** The number WLED reports. Without a connection it can be typed in. */
function WledCount({ editor }: { readonly editor: Editor }) {
  const { wled, workspace, setWledCount, leds } = editor;
  if (wled.current) {
    return <Figure value={wled.current.total} text="in WLED" bad={wled.current.total !== leds.length} />;
  }
  return (
    <NumberField
      label="Soll laut WLED"
      value={workspace.wledCount}
      placeholder="Anzahl"
      min={1}
      max={5000}
      onChange={setWledCount}
      onClear={() => setWledCount(null)}
    />
  );
}

export function CheckPanel({ editor }: { readonly editor: Editor }) {
  const { leds, checks, wled, select, covered } = editor;
  return (
    <Panel title="Prüfung">
      <div className="grid grid-cols-2 gap-2">
        <Figure value={leds.length} text="LEDs gesamt" />
        <WledCount editor={editor} />
      </div>
      <CheckList items={checkItems(checks, wled, select)} />
      <div className="flex justify-between border-line border-t pt-3">
        <span className="text-dim">Abgedeckte Bildfläche</span>
        <span className="font-semibold">{formatNumber(covered * 100)} %</span>
      </div>
    </Panel>
  );
}
