import { clamp } from "@/domain/geometry";
import type { Zone } from "@/domain/types";

/** Size of the copy that colours are computed from. */
const WIDTH = 320;
const HEIGHT = 180;
const SHOWN = { width: 960, height: 540 } as const;

export type Color = readonly [number, number, number];

export interface Picture {
  readonly url: string;
  /** One summed-area table per colour channel. */
  readonly sums: readonly Float64Array[];
}

type Context = CanvasRenderingContext2D;

const STRIDE = WIDTH + 1;

function summedAreas(data: Uint8ClampedArray): Float64Array[] {
  return [0, 1, 2].map((channel) => {
    const table = new Float64Array(STRIDE * (HEIGHT + 1));
    for (let y = 0; y < HEIGHT; y++) {
      let row = 0;
      for (let x = 0; x < WIDTH; x++) {
        row += data[(y * WIDTH + x) * 4 + channel] ?? 0;
        table[(y + 1) * STRIDE + x + 1] = (table[y * STRIDE + x + 1] ?? 0) + row;
      }
    }
    return table;
  });
}

/** Mean colour of a zone, the way HyperHDR averages it. */
export function averageColor(picture: Picture, zone: Zone): Color {
  const x0 = clamp(Math.round(zone.hmin * WIDTH), 0, WIDTH - 1);
  const y0 = clamp(Math.round(zone.vmin * HEIGHT), 0, HEIGHT - 1);
  const x1 = clamp(Math.round(zone.hmax * WIDTH), x0 + 1, WIDTH);
  const y1 = clamp(Math.round(zone.vmax * HEIGHT), y0 + 1, HEIGHT);
  const pixels = (x1 - x0) * (y1 - y0);
  const [r = 0, g = 0, b = 0] = picture.sums.map((table) => {
    const at = (x: number, y: number) => table[y * STRIDE + x] ?? 0;
    return Math.round((at(x1, y1) - at(x1, y0) - at(x0, y1) + at(x0, y0)) / pixels);
  });
  return [r, g, b];
}

export const cssColor = (color: Color) => `rgb(${color.join(" ")})`;
export const hexColor = (color: Color) => `#${color.map((value) => value.toString(16).padStart(2, "0")).join("")}`;

function createContext(width: number, height: number): Context {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext("2d", { willReadFrequently: true });
  if (!context) throw new Error("canvas is not available");
  return context;
}

function toPicture(context: Context, url: string): Picture {
  return { url, sums: summedAreas(context.getImageData(0, 0, WIDTH, HEIGHT).data) };
}

function fillVertical(c: Context, stops: readonly (readonly [number, string])[]) {
  const gradient = c.createLinearGradient(0, 0, 0, HEIGHT);
  for (const [offset, color] of stops) gradient.addColorStop(offset, color);
  c.fillStyle = gradient;
  c.fillRect(0, 0, WIDTH, HEIGHT);
}

function glow(c: Context, x: number, y: number, radius: number, color: string) {
  const gradient = c.createRadialGradient(x, y, 0, x, y, radius);
  gradient.addColorStop(0, color);
  gradient.addColorStop(1, "transparent");
  c.fillStyle = gradient;
  c.fillRect(0, 0, WIDTH, HEIGHT);
}

function drawRainbow(c: Context) {
  for (let x = 0; x < WIDTH; x++) {
    c.fillStyle = `hsl(${(x / WIDTH) * 330} 95% 52%)`;
    c.fillRect(x, 0, 1, HEIGHT);
  }
  fillVertical(c, [
    [0, "rgb(255 255 255 / 35%)"],
    [0.4, "rgb(255 255 255 / 0%)"],
    [1, "rgb(0 0 0 / 45%)"],
  ]);
}

function drawBars(c: Context) {
  ["#c8c8c8", "#c8c800", "#00c8c8", "#00c800", "#c800c8", "#c80000", "#0000c8"].forEach((color, i) => {
    c.fillStyle = color;
    c.fillRect(Math.floor((i * WIDTH) / 7), 0, Math.ceil(WIDTH / 7), HEIGHT * 0.8);
  });
  ["#0a2a66", "#f2f2f2", "#3d0a73", "#0c0c0c"].forEach((color, i) => {
    c.fillStyle = color;
    c.fillRect((i * WIDTH) / 4, HEIGHT * 0.8, WIDTH / 4, HEIGHT * 0.2);
  });
}

function drawNight(c: Context) {
  fillVertical(c, [
    [0, "#02040c"],
    [1, "#0a1830"],
  ]);
  glow(c, 232, 38, 70, "rgb(120 150 220 / 55%)");
  c.fillStyle = "#dfe6f5";
  c.beginPath();
  c.arc(232, 38, 11, 0, Math.PI * 2);
  c.fill();
  c.fillStyle = "#03050a";
  for (const [x, y, width] of [
    [0, 92, 46],
    [44, 70, 34],
    [80, 104, 40],
    [122, 84, 28],
    [206, 96, 36],
    [278, 100, 42],
  ] as const) {
    c.fillRect(x, y, width, HEIGHT);
  }
  glow(c, 8, 128, 80, "rgb(255 30 140 / 75%)");
  glow(c, 306, 164, 84, "rgb(255 130 20 / 80%)");
  glow(c, 150, 184, 60, "rgb(0 170 190 / 50%)");
}

const SCENES = {
  night: { name: "Dunkle Szene", draw: drawNight },
  rainbow: { name: "Regenbogen", draw: drawRainbow },
  bars: { name: "Farbbalken", draw: drawBars },
} as const;

export type SceneId = keyof typeof SCENES;
export const SCENE_IDS = Object.keys(SCENES) as readonly SceneId[];
export const sceneName = (id: SceneId) => SCENES[id].name;

const cache = new Map<SceneId, Picture>();

export function scenePicture(id: SceneId): Picture {
  const cached = cache.get(id);
  if (cached) return cached;
  const context = createContext(WIDTH, HEIGHT);
  SCENES[id].draw(context);
  const picture = toPicture(context, context.canvas.toDataURL("image/png"));
  cache.set(id, picture);
  return picture;
}

/** Reads an image from a URL and stretches it to the picture size. */
export async function loadPicture(url: string): Promise<{ picture: Picture; ratio: number }> {
  const image = new Image();
  image.src = url;
  await image.decode();
  const shown = createContext(SHOWN.width, SHOWN.height);
  shown.drawImage(image, 0, 0, SHOWN.width, SHOWN.height);
  const small = createContext(WIDTH, HEIGHT);
  small.drawImage(image, 0, 0, WIDTH, HEIGHT);
  const picture = toPicture(small, shown.canvas.toDataURL("image/jpeg", 0.8));
  return { picture, ratio: image.naturalWidth / image.naturalHeight };
}

/** Turns a JPEG into a picture. Its URL has to be revoked when it is no longer shown. */
export async function decodeFrame(blob: Blob): Promise<Picture> {
  const url = URL.createObjectURL(blob);
  try {
    const image = new Image();
    image.src = url;
    // Decoded up front, so that swapping pictures does not flicker.
    await image.decode();
    const small = createContext(WIDTH, HEIGHT);
    small.drawImage(image, 0, 0, WIDTH, HEIGHT);
    return toPicture(small, url);
  } catch (error) {
    URL.revokeObjectURL(url);
    throw error;
  }
}
