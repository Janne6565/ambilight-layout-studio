/** German number without trailing zeros. */
export const formatNumber = (value: number, decimals = 1) =>
  String(Number(value.toFixed(decimals)) || 0).replace(".", ",");

/** Number in German or English notation, or null. */
export function parseNumber(text: string): number | null {
  const trimmed = text.trim().replace(",", ".");
  if (!trimmed) return null;
  const value = Number(trimmed);
  return Number.isFinite(value) ? value : null;
}

export const plural = (count: number, one: string, many: string) => `${count} ${count === 1 ? one : many}`;
export const leds = (count: number) => plural(count, "LED", "LEDs");

export const formatDate = (iso: string) =>
  new Date(iso).toLocaleString("de-DE", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });

export function uniqueName(name: string, taken: readonly string[]): string {
  if (!taken.includes(name)) return name;
  let suffix = 2;
  while (taken.includes(`${name} ${suffix}`)) suffix++;
  return `${name} ${suffix}`;
}

let counter = 0;
/** Unique id. crypto.randomUUID needs HTTPS, which the studio does not have in the home network. */
export function newId(prefix: string): string {
  counter = (counter + 1) % 1296;
  const random = Math.floor(Math.random() * 36 ** 5).toString(36);
  return `${prefix}${Date.now().toString(36)}${counter.toString(36)}${random}`;
}
