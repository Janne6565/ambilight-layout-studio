import { colorAt } from "@/features/shared/WallParts";
import { Panel, Title } from "@/ui/Section";
import { type SideName, TINTS } from "./ComparePane";
import type { Compare, CompareSide } from "./useCompareLogic";

interface ColorBarProps {
  readonly name: SideName;
  readonly side: CompareSide;
  readonly hovered: number | null;
}

const ColorBar = ({ name, side, hovered }: ColorBarProps) => (
  <div className="flex items-center gap-3">
    <span aria-hidden className="w-3.5 font-bold" style={{ color: TINTS[name] }}>
      {name}
    </span>
    <div className="flex h-[30px] min-w-0 flex-1 items-center gap-px rounded-full bg-ground px-[9px]">
      {side.leds.map((led) => (
        <span
          key={led.key}
          className={`min-w-0 flex-1 rounded-sm ${led.index === hovered ? "h-[26px]" : "h-4"}`}
          style={{ background: colorAt(led, side.colors) }}
        />
      ))}
    </div>
  </div>
);

function verdict({ layouts, different, a }: Compare): string {
  if (layouts.length < 2) return "Für einen Vergleich brauchst du ein zweites Layout.";
  if (different === 0) return "Beide Layouts lesen dieselben Bildbereiche.";
  return `${different} von ${a.leds.length} LEDs lesen einen anderen Bildbereich.`;
}

export function StripColors({ compare }: { readonly compare: Compare }) {
  const { a, b, hovered, runs } = compare;
  const led = hovered === null ? undefined : a.leds[hovered];
  return (
    <Panel className="min-w-0 flex-[999_1_560px] justify-center gap-3 phone:flex-[1_1_100%]">
      <div className="flex flex-wrap justify-between gap-x-4 gap-y-1">
        <Title>Farben am Strip</Title>
        <span className="text-dim">{led && `LED ${led.index}, ${led.segmentName}`}</span>
      </div>
      <ColorBar name="A" side={a} hovered={hovered} />
      <ColorBar name="B" side={b} hovered={hovered} />
      <div className="flex px-[9px] text-[13px] text-muted" style={{ marginLeft: 26 }}>
        {runs.map((run) => (
          <span
            key={`${run.key}${run.from}`}
            className="truncate pr-2"
            style={{ flex: `${run.to - run.from + 1} 1 0` }}
          >
            {run.name} {run.from}–{run.to}
          </span>
        ))}
      </div>
      <p className="font-semibold text-[16px]">{verdict(compare)}</p>
    </Panel>
  );
}

const ROWS = [
  { key: "mode", text: "Abtast-Modus" },
  { key: "covered", text: "Abgedeckte Bildfläche" },
  { key: "off", text: "Ausgeschaltete LEDs" },
] as const;

export function KeyFigures({ compare }: { readonly compare: Compare }) {
  const { a, b } = compare;
  return (
    <Panel className="min-w-0 flex-[1_1_380px] phone:flex-[1_1_100%]">
      <table className="w-full text-right">
        <thead className="text-muted">
          <tr className="*:pb-2.5 *:font-medium">
            <th scope="col" className="w-[48%] text-left">
              Kennwert
            </th>
            <th scope="col">A</th>
            <th scope="col">B</th>
          </tr>
        </thead>
        <tbody>
          {ROWS.map(({ key, text }) => (
            <tr key={key} className="border-line border-t *:py-[11px]">
              <th scope="row" className="text-left font-medium text-dim">
                {text}
              </th>
              <td className="font-semibold">{a.figures[key]}</td>
              <td className="font-semibold">{b.figures[key]}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </Panel>
  );
}
