import { Button } from "@/ui/Button";
import type { Run } from "./StripParts";

interface RunBarProps {
  readonly runs: readonly Run[];
  readonly onPick: (run: Run) => void;
}

/** Segment names below the strip, each as wide as its share of LEDs. */
export function RunBar({ runs, onPick }: RunBarProps) {
  return (
    <div className="flex min-h-6 gap-0.5">
      {runs.map((run) => (
        <Button
          key={run.key}
          variant="ghost"
          title={`${run.name} auswählen`}
          onClick={() => onPick(run)}
          style={{ flex: `${run.to - run.from + 1} 1 0` }}
          className="min-h-6 min-w-0 justify-start overflow-hidden rounded-none border-t-edge-strong px-1 py-0.5 text-[12px]"
        >
          {run.name}
          <span className="num font-normal text-muted">
            {run.from}–{run.to}
          </span>
        </Button>
      ))}
    </div>
  );
}
