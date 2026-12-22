import type { LayoutState } from "./useDevice";

const CHANGED =
  "Zuletzt übertragen. HyperHDR läuft inzwischen mit anderen Werten, oder du hast das Layout seitdem geändert.";

/** Says whether a layout runs on HyperHDR. */
export function StateBadge({ state }: { readonly state: LayoutState }) {
  if (state === null) return null;
  const active = state === "active";
  return (
    <span
      title={active ? "Läuft gerade auf HyperHDR" : CHANGED}
      className={`whitespace-nowrap rounded-[10px] px-[9px] py-0.5 font-semibold text-[12px] ${
        active ? "bg-[#3a2e27] text-accent-soft" : "bg-warn-wash text-warn"
      }`}
    >
      {active ? "Aktiv" : "Aktiv, weicht ab"}
    </span>
  );
}
