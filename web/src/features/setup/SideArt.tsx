import type { Side } from "@/domain/types";

const ART: Readonly<Record<Side, string>> = {
  bottom: "M11 32.5h30",
  left: "M9 7.5v25",
  top: "M11 6.5h30",
  right: "M43 7.5v25",
};

/** Small screen with lights on one side. */
export const SideArt = ({ side }: { readonly side: Side }) => (
  <svg width={52} height={40} viewBox="0 0 52 40" aria-hidden className="shrink-0">
    <rect width={52} height={40} rx={11} fill="#131214" />
    <rect x={15} y={12} width={22} height={14} rx={3} fill="#39383d" />
    <path d={ART[side]} stroke="currentColor" strokeWidth={3} strokeLinecap="round" strokeDasharray="0.1 4.9" />
  </svg>
);
