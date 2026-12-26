/** pixels.ts — the few ways anything on the street gets drawn. */

export type Ctx = CanvasRenderingContext2D;

export function makeCanvas(w: number, h: number): { canvas: HTMLCanvasElement; ctx: Ctx } {
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(w));
  canvas.height = Math.max(1, Math.round(h));
  // plain memory, not the GPU: hundreds of tiny rects a frame (see oikos screen.ts)
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) throw new Error('neighbors: no 2d context');
  ctx.imageSmoothingEnabled = false;
  return { canvas, ctx };
}

export function px(ctx: Ctx, x: number, y: number, w: number, h: number, color: string): void {
  ctx.fillStyle = color;
  ctx.fillRect(Math.round(x), Math.round(y), w, h);
}

/** Rows of characters, each a colour in `ink`; anything not in it is clear. */
export function sprite(ctx: Ctx, rows: readonly string[], x: number, y: number, ink: Record<string, string>, k = 1): void {
  rows.forEach((row, ry) => {
    for (let rx = 0; rx < row.length; rx++) {
      const c = ink[row.charAt(rx)];
      if (c) px(ctx, x + rx * k, y + ry * k, k, k, c);
    }
  });
}

export function mix(a: string, b: string, k: number): string {
  const p = parseInt(a.slice(1), 16);
  const q = parseInt(b.slice(1), 16);
  const c = (s: number) => Math.round(((p >> s) & 255) * (1 - k) + ((q >> s) & 255) * k);
  return `#${((1 << 24) | (c(16) << 16) | (c(8) << 8) | c(0)).toString(16).slice(1)}`;
}

/** A soft pool of light. Additive, so it never darkens what it falls on. */
export function glow(ctx: Ctx, x: number, y: number, r: number, color: string, a: number): void {
  if (a <= 0.003) return;
  const g = ctx.createRadialGradient(x, y, 0, x, y, r);
  const hex = (v: number) => Math.round(Math.min(1, v) * 255).toString(16).padStart(2, '0');
  g.addColorStop(0, color + hex(a));
  g.addColorStop(0.5, color + hex(a * 0.3));
  g.addColorStop(1, `${color}00`);
  ctx.globalCompositeOperation = 'lighter';
  ctx.fillStyle = g;
  ctx.fillRect(Math.floor(x - r), Math.floor(y - r), Math.ceil(r * 2), Math.ceil(r * 2));
  ctx.globalCompositeOperation = 'source-over';
}

/** 3×5 capitals: only the ones the street spells with. */
const GLYPHS: Record<string, string> = {
  A: '010101111101101', C: '011100100100011', E: '111100110100111', H: '101101111101101',
  I: '111010010010111', N: '110101101101101', R: '110101110101101', S: '011100010001110',
  T: '111010010010010', U: '101101101101111', V: '101101101101010', Y: '101101010010010', Z: '111001010100111', '?': '111001010000010',
};

export function letters(ctx: Ctx, text: string, x: number, y: number, color: string): void {
  [...text].forEach((ch, i) => {
    const g = GLYPHS[ch];
    if (!g) return;
    for (let k = 0; k < 15; k++) if (g[k] === '1') px(ctx, x + i * 4 + (k % 3), y + Math.floor(k / 3), 1, 1, color);
  });
}

export function rng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function seedOf(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return h >>> 0;
}
