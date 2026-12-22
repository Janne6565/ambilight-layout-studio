/** Screen with a strip of lights around it. */
export function Logo({ size = 36 }: { readonly size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 36 36" aria-hidden className="shrink-0">
      <rect width="36" height="36" rx="12" fill="#ffbd8a" />
      <rect x="11" y="9" width="14" height="10" rx="2.5" fill="#131214" />
      <path
        d="M7.5 9v13a5 5 0 0 0 5 5h11a5 5 0 0 0 5-5V9"
        fill="none"
        stroke="#131214"
        strokeWidth="2.6"
        strokeLinecap="round"
        strokeDasharray="0.1 4.4"
      />
    </svg>
  );
}
