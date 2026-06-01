/* =========================================================================
   plot.ts — shared canvas drawing helpers for the "oscilloscope" look.
   All helpers take a 2D context already DPR-scaled (1 unit = 1 CSS px).
   ========================================================================= */

export const COLORS = {
  amber: "#f0a830",
  amberSoft: "#f7c469",
  teal: "#46c6c0",
  tealSoft: "#7adcd6",
  coral: "#e8637c",
  violet: "#8aa0ff",
  lime: "#b6d94c",
  ink: "#ecebe4",
  muted: "#79839a",
  grid: "rgba(120,140,180,0.10)",
  gridStrong: "rgba(120,140,180,0.20)",
  axis: "rgba(150,170,210,0.45)",
  panel: "#0c111c",
};

export type Rect = { x: number; y: number; w: number; h: number };

/** Inset a rect by a uniform padding (or per-side). */
export function pad(
  r: Rect,
  p: number | { t?: number; r?: number; b?: number; l?: number }
): Rect {
  const t = typeof p === "number" ? p : p.t ?? 0;
  const rr = typeof p === "number" ? p : p.r ?? 0;
  const b = typeof p === "number" ? p : p.b ?? 0;
  const l = typeof p === "number" ? p : p.l ?? 0;
  return { x: r.x + l, y: r.y + t, w: r.w - l - rr, h: r.h - t - b };
}

/** Fill the plot background with a faint instrument-panel tint. */
export function plotBackground(
  ctx: CanvasRenderingContext2D,
  r: Rect,
  radius = 10
) {
  ctx.save();
  roundRectPath(ctx, r.x, r.y, r.w, r.h, radius);
  ctx.fillStyle = COLORS.panel;
  ctx.fill();
  ctx.restore();
}

export function roundRectPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  // Guard against degenerate sizes (a screen mid-reveal can momentarily be
  // 0 or negative); arcTo throws on a negative radius.
  if (w <= 0 || h <= 0) {
    ctx.beginPath();
    ctx.rect(x, y, Math.max(0, w), Math.max(0, h));
    return;
  }
  const rr = Math.max(0, Math.min(r, w / 2, h / 2));
  ctx.beginPath();
  ctx.moveTo(x + rr, y);
  ctx.arcTo(x + w, y, x + w, y + h, rr);
  ctx.arcTo(x + w, y + h, x, y + h, rr);
  ctx.arcTo(x, y + h, x, y, rr);
  ctx.arcTo(x, y, x + w, y, rr);
  ctx.closePath();
}

/** Draw an evenly-spaced grid with optional center zero-line emphasis. */
export function drawGrid(
  ctx: CanvasRenderingContext2D,
  r: Rect,
  cols: number,
  rows: number,
  centerLine = true
) {
  ctx.save();
  roundRectPath(ctx, r.x, r.y, r.w, r.h, 10);
  ctx.clip();

  ctx.lineWidth = 1;
  ctx.strokeStyle = COLORS.grid;
  ctx.beginPath();
  for (let i = 1; i < cols; i++) {
    const x = r.x + (r.w * i) / cols;
    ctx.moveTo(x, r.y);
    ctx.lineTo(x, r.y + r.h);
  }
  for (let j = 1; j < rows; j++) {
    const y = r.y + (r.h * j) / rows;
    ctx.moveTo(r.x, y);
    ctx.lineTo(r.x + r.w, y);
  }
  ctx.stroke();

  if (centerLine) {
    ctx.strokeStyle = COLORS.gridStrong;
    ctx.lineWidth = 1;
    const yc = r.y + r.h / 2;
    ctx.beginPath();
    ctx.moveTo(r.x, yc);
    ctx.lineTo(r.x + r.w, yc);
    ctx.stroke();
  }
  ctx.restore();
}

/**
 * Plot a function y=f(x) sampled across the rect width.
 * `f` receives a normalised x in [0,1] and returns y in [-1,1] (clamped).
 */
export function drawTrace(
  ctx: CanvasRenderingContext2D,
  r: Rect,
  f: (xNorm: number) => number,
  color: string,
  opts: { lineWidth?: number; glow?: boolean; samples?: number; alpha?: number } = {}
) {
  const { lineWidth = 2.2, glow = true, samples = 600, alpha = 1 } = opts;
  ctx.save();
  roundRectPath(ctx, r.x, r.y, r.w, r.h, 10);
  ctx.clip();

  ctx.globalAlpha = alpha;
  ctx.lineJoin = "round";
  ctx.lineCap = "round";
  if (glow) {
    ctx.shadowColor = color;
    ctx.shadowBlur = 9;
  }
  ctx.strokeStyle = color;
  ctx.lineWidth = lineWidth;
  ctx.beginPath();
  for (let i = 0; i <= samples; i++) {
    const xn = i / samples;
    let y = f(xn);
    if (!Number.isFinite(y)) y = 0;
    const px = r.x + xn * r.w;
    const py = r.y + r.h / 2 - (Math.max(-1.15, Math.min(1.15, y)) * r.h) / 2;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.stroke();
  ctx.restore();
}

/** Draw filled vertical bars (spectrum) from an array of magnitudes in [0,1]. */
export function drawBars(
  ctx: CanvasRenderingContext2D,
  r: Rect,
  values: ArrayLike<number>,
  color: string,
  opts: { max?: number; glow?: boolean } = {}
) {
  const { max = values.length, glow = true } = opts;
  const n = Math.min(values.length, max);
  ctx.save();
  roundRectPath(ctx, r.x, r.y, r.w, r.h, 10);
  ctx.clip();
  const bw = r.w / n;
  if (glow) {
    ctx.shadowColor = color;
    ctx.shadowBlur = 8;
  }
  for (let i = 0; i < n; i++) {
    const v = Math.max(0, Math.min(1, values[i]));
    const h = v * (r.h - 4);
    const grad = ctx.createLinearGradient(0, r.y + r.h - h, 0, r.y + r.h);
    grad.addColorStop(0, color);
    grad.addColorStop(1, color + "33");
    ctx.fillStyle = grad;
    ctx.fillRect(r.x + i * bw + bw * 0.12, r.y + r.h - h, bw * 0.76, h);
  }
  ctx.restore();
}

export function dot(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  radius: number,
  color: string,
  glow = true
) {
  ctx.save();
  if (glow) {
    ctx.shadowColor = color;
    ctx.shadowBlur = 12;
  }
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.arc(x, y, radius, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

export function label(
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  color = COLORS.muted,
  font = "11px 'IBM Plex Mono', monospace",
  align: CanvasTextAlign = "left"
) {
  ctx.save();
  ctx.font = font;
  ctx.fillStyle = color;
  ctx.textAlign = align;
  ctx.textBaseline = "middle";
  ctx.fillText(text, x, y);
  ctx.restore();
}

/* =========================================================================
   Waterfall / spectrogram colormap. A perceptual "inferno-ish" ramp from
   near-black through magenta/orange to white. Input v in [0,1].
   ========================================================================= */
const HEAT_STOPS: [number, [number, number, number]][] = [
  [0.0, [6, 8, 18]],
  [0.18, [38, 14, 70]],
  [0.4, [126, 28, 110]],
  [0.62, [214, 64, 78]],
  [0.8, [240, 140, 42]],
  [0.92, [247, 205, 110]],
  [1.0, [255, 255, 240]],
];
export function heat(v: number): [number, number, number] {
  const t = Math.max(0, Math.min(1, v));
  for (let i = 1; i < HEAT_STOPS.length; i++) {
    if (t <= HEAT_STOPS[i][0]) {
      const [t0, c0] = HEAT_STOPS[i - 1];
      const [t1, c1] = HEAT_STOPS[i];
      const f = (t - t0) / (t1 - t0);
      return [
        Math.round(c0[0] + (c1[0] - c0[0]) * f),
        Math.round(c0[1] + (c1[1] - c0[1]) * f),
        Math.round(c0[2] + (c1[2] - c0[2]) * f),
      ];
    }
  }
  return HEAT_STOPS[HEAT_STOPS.length - 1][1];
}

/**
 * A scrolling spectrogram. Owns an offscreen canvas of fixed pixel size; push
 * one spectrum row per frame and it scrolls down. Blit it wherever you like.
 */
export class Waterfall {
  readonly canvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D;
  private w: number;
  private h: number;
  private row: ImageData;

  constructor(width = 512, height = 220) {
    this.w = width;
    this.h = height;
    this.canvas = document.createElement("canvas");
    this.canvas.width = width;
    this.canvas.height = height;
    this.ctx = this.canvas.getContext("2d")!;
    this.ctx.fillStyle = "#06080f";
    this.ctx.fillRect(0, 0, width, height);
    this.row = this.ctx.createImageData(width, 1);
  }

  /** Push a new spectrum (values already normalised to ~[0,1]). */
  push(mags: ArrayLike<number>) {
    // scroll existing image down by one pixel
    this.ctx.drawImage(this.canvas, 0, 0, this.w, this.h - 1, 0, 1, this.w, this.h - 1);
    const n = mags.length;
    const d = this.row.data;
    for (let x = 0; x < this.w; x++) {
      const idx = Math.min(n - 1, Math.floor((x / this.w) * n));
      const [r, g, b] = heat(mags[idx]);
      const o = x * 4;
      d[o] = r; d[o + 1] = g; d[o + 2] = b; d[o + 3] = 255;
    }
    this.ctx.putImageData(this.row, 0, 0);
  }

  clear() {
    this.ctx.fillStyle = "#06080f";
    this.ctx.fillRect(0, 0, this.w, this.h);
  }
}
