import { outputRows, presentCount } from "@/domain/setup";
import { outputTint } from "@/features/shared/StripParts";
import { cn } from "@/lib/cn";
import type { SetupEditor } from "./useSetupLogic";

/** Which segments hang on which pin, in the order of the data signal. */
export function SignalPath({ editor }: { readonly editor: SetupEditor }) {
  const { draft, runs, segment: selected, pick } = editor;
  const rows = outputRows(draft).filter((row) => row.count > 0);
  if (rows.length === 0) return null;
  return (
    <section
      aria-label="Signalweg"
      className="relative z-2 flex flex-wrap gap-x-7 gap-y-2.5 rounded-[28px] bg-panel/92 px-4 py-3"
    >
      {rows.map(({ output, number, segments, count }) => (
        <div
          key={output.id}
          className="flex min-w-0 items-center gap-2 phone:flex-wrap"
          style={{ flex: `${count} 1 220px` }}
        >
          <span
            className="whitespace-nowrap rounded-full px-4 font-bold text-ground leading-[44px]"
            style={{ background: outputTint(number - 1) }}
          >
            GPIO {output.gpio}
          </span>
          {segments.map((segment) => {
            const run = runs.find((item) => item.key === segment.id);
            return (
              <button
                key={segment.id}
                type="button"
                aria-pressed={segment.id === selected?.id}
                onClick={() => pick(segment.id)}
                className={cn(
                  "flex min-h-11 min-w-0 items-center justify-between gap-2 whitespace-nowrap rounded-full bg-card px-4 font-semibold",
                  segment.id === selected?.id && "bg-accent-wash inset-ring-2 inset-ring-accent",
                )}
                style={{ flex: `${presentCount(segment)} 1 0` }}
              >
                <span className="truncate">{segment.name}</span>
                {run && (
                  <span className="font-medium text-muted">
                    {run.from}–{run.to}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      ))}
    </section>
  );
}
