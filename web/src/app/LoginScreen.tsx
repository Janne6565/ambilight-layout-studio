import { Logo } from "@/ui/Logo";
import { Notice } from "@/ui/Section";

const ERRORS: Readonly<Record<string, string>> = {
  noAccess: "Dein Konto hat keinen Zugriff auf das Layout Studio.",
  unavailable: "Authentik ist nicht erreichbar. Auf dem Pi erzeugt „ambilight-studio login-link“ einen Einmal-Link.",
  link: "Der Login-Link ist abgelaufen oder wurde schon benutzt.",
  failed: "Die Anmeldung hat nicht geklappt. Versuche es noch einmal.",
};

type Rgb = readonly [number, number, number];
const SIDE = 17;
const BOTTOM = 25;
/** Colours along the strip: down the left side, along the bottom, up the right side. */
const STOPS: readonly { at: number; color: Rgb }[] = [
  { at: 0, color: [255, 30, 140] },
  { at: SIDE, color: [94, 40, 111] },
  { at: SIDE + 12, color: [0, 150, 170] },
  { at: SIDE + BOTTOM - 1, color: [123, 62, 30] },
  { at: 2 * SIDE + BOTTOM - 1, color: [255, 130, 20] },
];

function colorAt(index: number): string {
  const next = Math.max(
    1,
    STOPS.findIndex((stop) => stop.at >= index),
  );
  const [from, to] = [STOPS[next - 1], STOPS[next]];
  if (!from || !to) return "#000";
  const t = (index - from.at) / (to.at - from.at);
  return `rgb(${from.color.map((value, i) => Math.round(value + ((to.color[i] ?? 0) - value) * t)).join(" ")})`;
}

const LIGHTS = Array.from({ length: 2 * SIDE + BOTTOM }, (_, index) => {
  const color = colorAt(index);
  if (index < SIDE) return { x: 260, y: 150 + index * 34, color };
  if (index < SIDE + BOTTOM) return { x: 294 + (index - SIDE) * 35.5, y: 762, color };
  return { x: 1180, y: 694 - (index - SIDE - BOTTOM) * 34, color };
});

function Lights() {
  return (
    <svg viewBox="0 0 1440 900" preserveAspectRatio="xMidYMid slice" aria-hidden className="absolute inset-0 size-full">
      <defs>
        <filter id="lights" x="-30%" y="-30%" width="160%" height="160%">
          <feGaussianBlur stdDeviation={52} />
        </filter>
      </defs>
      <g filter="url(#lights)" opacity={0.6}>
        {LIGHTS.filter((_, index) => index % 2 === 0).map(({ x, y, color }) => (
          <circle key={`${x} ${y}`} cx={x} cy={y} r={70} fill={color} />
        ))}
      </g>
      {LIGHTS.map(({ x, y, color }) => (
        <circle key={`${x} ${y}`} cx={x} cy={y} r={7} fill={color} />
      ))}
    </svg>
  );
}

export function LoginScreen() {
  const reason = new URLSearchParams(globalThis.location.search).get("loginError");
  return (
    <div className="relative grid min-h-dvh grid-cols-1 place-items-center overflow-hidden p-6">
      <Lights />
      <main className="relative flex w-[380px] max-w-full flex-col items-center gap-7 rounded-[36px] bg-panel px-8 pt-10 pb-8 text-center">
        <Logo size={72} />
        <h1 className="text-balance font-bold text-[28px] leading-[1.15]">Ambilight Layout Studio</h1>
        {reason && <Notice>{ERRORS[reason] ?? ERRORS.failed}</Notice>}
        <a
          href="/auth/login"
          className="flex min-h-13 items-center justify-center self-stretch rounded-full bg-accent font-bold text-[16px] text-accent-ink"
        >
          Mit Authentik anmelden
        </a>
      </main>
    </div>
  );
}
