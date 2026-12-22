import { formatNumber } from "@/domain/format";
import { presentCount, wiredSegments } from "@/domain/setup";
import { checkItems } from "@/features/device/checkItems";
import { CheckList } from "@/ui/CheckList";
import { NumberField } from "@/ui/Field";
import { Section } from "@/ui/Section";
import { Table } from "@/ui/Table";
import type { Editor } from "./useEditorLogic";

/** The number WLED reports. Without a connection it can be typed in. */
function WledCount({ editor }: { readonly editor: Editor }) {
  const { wled, workspace, setWledCount } = editor;
  if (wled.current) {
    return (
      <div className="flex-1">
        <div className="num font-medium text-[30px]/none text-white">{wled.current.total}</div>
        <div className="mt-1 text-[12px] text-muted">in WLED</div>
      </div>
    );
  }
  return (
    <NumberField
      label="Soll laut WLED"
      className="w-[112px]"
      value={workspace.wledCount}
      min={1}
      max={5000}
      onChange={setWledCount}
      onClear={() => setWledCount(null)}
    />
  );
}

export function CheckPanel({ editor }: { readonly editor: Editor }) {
  const { leds, checks, wled, select } = editor;
  return (
    <Section title="Prüfung">
      <div className="flex items-start gap-3">
        <div className="flex-1">
          <div className="num font-medium text-[30px]/none text-white">{leds.length}</div>
          <div className="mt-1 text-[12px] text-muted">LEDs gesamt</div>
        </div>
        <WledCount editor={editor} />
      </div>
      <CheckList items={checkItems(checks, wled, select)} />
    </Section>
  );
}

export function StatsPanel({ editor }: { readonly editor: Editor }) {
  const { setup, covered } = editor;
  const percent = `${formatNumber(covered * 100)} %`;
  return (
    <Section title="Statistik">
      <Table
        head={["Segment", "LEDs", "Länge", "LEDs/m"]}
        rows={wiredSegments(setup).map((segment) => ({
          key: segment.id,
          cells: [
            segment.name,
            presentCount(segment),
            `${formatNumber(segment.length / 100, 2)} m`,
            formatNumber(segment.density),
          ],
        }))}
      />
      <div className="flex justify-between">
        <span className="text-muted">Abgedeckte Bildfläche</span>
        <span className="num">{percent}</span>
      </div>
      <div className="h-1 bg-line">
        <div className="h-1 bg-ink" style={{ width: `${covered * 100}%` }} />
      </div>
    </Section>
  );
}
