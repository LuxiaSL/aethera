/**
 * street.ts — the street itself: sky, skyline, wires, houses, wet road, and
 * the one walking down it.
 *
 * It draws into a small canvas, one unit per fat pixel, and knows nothing of
 * the page: /neighbors (main.ts) walks it with keys and taps, and the room's
 * neighbors screen (oikos/src/screens/neighbors.ts) lets it walk itself.
 */

import { HOUSES, aethera, plain, type House, type Visit } from './houses';
import { glow, letters, makeCanvas, mix, px, rng, seedOf, sprite, type Ctx } from './pixels';

export interface NeighborEntry {
  name: string;
  url: string;
  host: string;
  blurb: string;
  color: string;
  house: string | null;
}

interface Lot {
  house: House;
  x: number; // left edge
  visit: Visit;
  body: HTMLCanvasElement;
}

const LOT = 156;
const FIRST = 24;
/** from the bottom of the picture up to the pavement; the names go in here */
const ROAD = 62;
/**
 * The same on a tall screen, as a share of its height. X opens links with the
 * post in a sheet over the bottom quarter of the page, and the page can't
 * tell: houses, names and walkers all have to stand clear of it.
 */
const ROAD_TALL = 0.4;
const REACH = 46; // how close counts as at the door
const SPEED = 62;

const WALKER = [
  '.bbbbbbbb.',
  'bbssssssbb',
  'bsssssssbB',
  'bssesesssB',
  'bsssssssbB',
  '.BBBBBBBB.',
  '...cccc...',
  '..cccccC..',
  '..cccccC..',
  '..cccccC..',
  '..ccccCC..',
];

/** face and coat, by the tint the server deals out; the first is you */
const TINTS: readonly (readonly [string, string])[] = [
  ['#a9f4ff', '#4a4d78'], ['#ffd98a', '#7a4a3a'], ['#ffb3c4', '#6a3a58'], ['#b8f2a0', '#3a6148'],
  ['#d3b8ff', '#51407c'], ['#ffc09a', '#7c5a34'], ['#9fc6ff', '#34507c'], ['#f4f1ea', '#5a5a64'], ['#8ff0d0', '#2f6460'],
];

export class Walker {
  x = 0;
  target: number | null = null;
  /** 1 → 0 over a hop */
  hop = 0;
  private facing = 1;
  private stride = 0;

  constructor(private readonly tint: number) {}

  update(dt: number, still: boolean): void {
    this.hop = still ? 0 : Math.max(0, this.hop - dt * 2.4);
    if (this.target === null) return;
    const d = this.target - this.x;
    const step = still ? Infinity : SPEED * dt;
    if (Math.abs(d) > 0.5) this.facing = Math.sign(d);
    if (Math.abs(d) <= step) {
      this.x = this.target;
      this.target = null;
      this.stride = 0;
    } else {
      this.x += Math.sign(d) * step;
      this.stride += dt * 7;
    }
  }

  draw(ctx: Ctx, x: number, ground: number): void {
    const [face, coat] = TINTS[this.tint % TINTS.length] ?? ['#a9f4ff', '#4a4d78'];
    const walking = this.target !== null;
    const y = ground - Math.round(Math.sin(this.hop * Math.PI) * 9);
    const bob = walking ? Math.round(Math.abs(Math.sin(this.stride))) : 0;
    const swing = walking ? Math.sin(this.stride) * 3 : 0;
    glow(ctx, x + this.facing * 5, y - 14, 22, face, 0.18);
    px(ctx, x - 2 + swing, y - 4, 2, 4, '#171626');
    px(ctx, x + 1 - swing, y - 4, 2, 4, '#1f1e33');
    ctx.save();
    ctx.translate(x, y - 15 - bob);
    ctx.scale(this.facing, 1);
    sprite(ctx, WALKER, -5, 0, { b: '#c4b99f', B: '#7d735f', s: mix('#0b1a20', face, 0.14), e: face, c: coat, C: mix(coat, '#0b0a14', 0.35) });
    ctx.restore();
  }
}

export class Street {
  /** whoever this picture follows */
  private readonly me = new Walker(0);
  /** anyone else out tonight, by the id the server gave them */
  readonly others = new Map<number, Walker>();
  private cam = 0;
  private t = 0;
  private readonly lots: Lot[];
  private readonly end: number;
  private w = 1;
  private h = 1;
  private ground = 1;
  private sky = makeCanvas(1, 1).canvas;
  private skyline = makeCanvas(1, 1).canvas;
  private readonly stars: { x: number; y: number; p: number }[] = [];

  constructor(
    neighbors: readonly NeighborEntry[],
    /** prefers-reduced-motion: nothing drifts, and walking is arriving */
    private readonly still = false,
  ) {
    const houses = [aethera, ...neighbors.map((n) => (n.house && HOUSES[n.house]) || plain(seedOf(n.url), n.color))];
    this.lots = houses.map((house, i) => {
      const { canvas, ctx } = makeCanvas(house.w + 8, house.h + 4);
      ctx.translate(4, house.h + 4);
      house.body(ctx);
      return { house, x: FIRST + i * LOT + Math.round((LOT - 20 - house.w) / 2), visit: { near: 0, look: 0, hop: 0, company: 0 }, body: canvas };
    });
    this.end = FIRST + (houses.length + 1) * LOT;
    this.me.x = this.doorOf(0);
  }

  get x(): number {
    return this.me.x;
  }

  /** the pavement, down the picture */
  get feet(): number {
    return this.ground + 4;
  }

  /** where you are on the picture */
  get viewX(): number {
    return this.me.x - Math.round(this.cam);
  }

  get target(): number | null {
    return this.me.target;
  }

  hop(): void {
    this.me.hop = 1;
  }

  get count(): number {
    return this.lots.length;
  }

  doorOf(i: number): number {
    const lot = this.lots[i];
    return lot ? lot.x + lot.house.door : this.x;
  }

  /** which house the walker is standing at (0 is æthera), or -1 */
  at(x = this.me.x): number {
    let best = -1;
    let d = REACH;
    this.lots.forEach((_, i) => {
      const k = Math.abs(this.doorOf(i) - x);
      if (k < d) [best, d] = [i, k];
    });
    return best;
  }

  /** a house's box on the picture: left, top, width, height */
  box(i: number): [number, number, number, number] {
    const lot = this.lots[i];
    if (!lot) return [0, 0, 0, 0];
    return [lot.x - this.cam, this.ground - lot.house.h, lot.house.w, lot.house.h];
  }

  get moving(): boolean {
    return this.me.target !== null;
  }

  walkTo(x: number): void {
    this.me.target = Math.min(this.end - 40, Math.max(FIRST, x));
  }

  /** from a point on the picture */
  walkToward(viewX: number): void {
    this.walkTo(viewX + this.cam);
  }

  stop(): void {
    this.me.target = null;
  }

  resize(w: number, h: number): void {
    if (w === this.w && h === this.h) return;
    this.w = w;
    this.h = h;
    this.ground = h - Math.max(ROAD, h > w * 1.3 ? Math.round(h * ROAD_TALL) : 0);
    this.paintSky();
    this.paintSkyline();
    this.cam = this.camGoal();
  }

  private camGoal(): number {
    const span = this.end - this.w;
    // a picture wider than the street: put the street in the middle of it
    if (span <= 0) return span / 2;
    return Math.min(span, Math.max(0, this.x - this.w / 2));
  }

  update(dt: number): void {
    if (!this.still) this.t += dt;
    const everyone = [this.me, ...this.others.values()];
    for (const w of everyone) w.update(dt, this.still);
    const ease = this.still ? 1 : 1 - Math.exp(-dt * 4);
    this.cam += (this.camGoal() - this.cam) * ease;
    // a house wakes for anybody at its door, not only you
    const guests = new Map<number, Walker[]>();
    for (const w of everyone) {
      const door = this.at(w.x);
      guests.set(door, [...(guests.get(door) ?? []), w]);
    }
    this.lots.forEach((lot, i) => {
      const here = guests.get(i) ?? [];
      const v = lot.visit;
      const k = (rate: number) => (this.still ? 1 : 1 - Math.exp(-dt * rate));
      v.near += ((here.length ? 1 : 0) - v.near) * k(1.8);
      v.company += ((here.length > 1 ? 1 : 0) - v.company) * k(1.2);
      // it watches you, if you're there, before anyone else
      const who = here[0];
      v.look += ((who ? Math.max(-1, Math.min(1, (who.x - this.doorOf(i)) / 30)) : 0) - v.look) * k(5);
      v.hop = Math.max(0, ...here.map((w) => w.hop));
    });
  }

  draw(ctx: Ctx): void {
    const { w, t } = this;
    const cam = Math.round(this.cam);
    const g = this.ground;
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(this.sky, 0, 0);
    this.stars.forEach((s) => {
      ctx.globalAlpha = 0.35 + 0.3 * Math.sin(t * 0.7 + s.p);
      px(ctx, s.x, s.y, 1, 1, '#ffffff');
    });
    ctx.globalAlpha = 1;
    this.moon(ctx);

    const tile = this.skyline.width;
    const off = (((cam * 0.25) % tile) + tile) % tile;
    for (let x = -off; x < w; x += tile) ctx.drawImage(this.skyline, Math.round(x), g - this.skyline.height);

    px(ctx, 0, g, w, 5, '#2b2734');
    px(ctx, 0, g, w, 1, '#453d4c');
    for (let x = -(((cam % 24) + 24) % 24); x < w; x += 24) px(ctx, x, g + 1, 1, 4, '#1c1924');
    px(ctx, 0, g + 5, w, 2, '#16131c');

    this.wires(ctx, cam, g);
    for (const lot of this.lots) {
      const x = lot.x - cam;
      if (x > w + 90 || x + lot.house.w < -90) continue;
      ctx.drawImage(lot.body, x - 4, g - lot.house.h - 4);
      lot.house.live(ctx, x, g, t, lot.visit);
    }
    this.vacant(ctx, this.end - LOT + 34 - cam, g);
    for (const w of this.others.values()) w.draw(ctx, Math.round(w.x) - cam, g + 2);
    this.me.draw(ctx, Math.round(this.x) - cam, g + 4);
    this.road(ctx, g);
    for (const lot of this.lots) {
      const x = lot.x - cam;
      if (x < w + 90 && x + lot.house.w > -90) lot.house.under?.(ctx, x, g + 7, t, lot.visit);
    }
  }

  private moon(ctx: Ctx): void {
    // tonight's, really: days since a known new moon, over the synodic month
    const phase = (((Date.now() / 864e5 - 10962.76) / 29.530588) % 1 + 1) % 1;
    const r = 9;
    const cx = Math.round(this.w * 0.78);
    const cy = Math.round(this.ground * 0.17) + 6;
    const lit = Math.cos(phase * Math.PI * 2);
    for (let y = -r; y <= r; y++) {
      const half = Math.sqrt(r * r - y * y);
      for (let x = -Math.floor(half); x <= half; x++) {
        const on = phase < 0.5 ? x > lit * half : x < -lit * half;
        px(ctx, cx + x, cy + y, 1, 1, on ? ((x * 3 + y * 5) % 11 === 0 ? '#c9bfa8' : '#ece3cc') : '#12111f');
      }
    }
    glow(ctx, cx, cy, 44, '#cfc4e8', 0.09 * (1 - lit));
  }

  private wires(ctx: Ctx, cam: number, g: number): void {
    const top = g - 92;
    const wood = '#24151b';
    const sag = (x0: number, y0: number, x1: number, y1: number, drop: number, c: string) => {
      const n = Math.max(2, Math.ceil(Math.abs(x1 - x0)));
      let last = y0;
      for (let i = 0; i <= n; i++) {
        const k = i / n;
        const y = y0 + (y1 - y0) * k + Math.sin(k * Math.PI) * drop;
        px(ctx, x0 + (x1 - x0) * k, Math.min(last, y), 1, Math.max(1, Math.round(Math.abs(y - last))), c);
        last = y;
      }
    };
    for (let i = -1; i <= this.lots.length + 1; i++) {
      const x = FIRST + i * LOT - 10 - cam;
      if (x < -LOT * 1.5 || x > this.w + LOT) continue;
      for (const [k, dy] of [[-9, 0], [0, 3], [9, 0]] as const) sag(x + k, top + dy, x + LOT + k, top + dy, 13 + dy, '#3a1f27');
      const lot = this.lots[i - 1];
      if (lot) sag(x + 9, top + 1, lot.x + lot.house.tie[0] - cam, g + lot.house.tie[1], 9, '#4a2a30');
      px(ctx, x - 1, top - 6, 3, 98, wood);
      px(ctx, x - 12, top, 25, 2, wood);
      // the streetlight on it
      px(ctx, x + 2, g - 66, 11, 1, wood);
      px(ctx, x + 10, g - 66, 6, 2, '#5a4a3a');
      px(ctx, x + 11, g - 64, 4, 1, '#ffdf9e');
      glow(ctx, x + 13, g - 62, 40, '#ffb45e', 0.24);
      glow(ctx, x + 13, g + 2, 26, '#ffb45e', 0.16);
      for (let m = 0; m < 2; m++) {
        const a = this.t * (1.3 + m * 0.5) + i * 2 + m * 3;
        px(ctx, x + 13 + Math.cos(a) * 7, g - 60 + Math.sin(a * 1.7) * 4, 1, 1, '#d8c9a8');
      }
    }
  }

  private vacant(ctx: Ctx, x: number, g: number): void {
    const rand = rng(5);
    for (let i = 0; i < 34; i++) {
      const gh = 2 + Math.floor(rand() * 6);
      px(ctx, x - 12 + i * 3, g - gh, 1, gh, rand() < 0.5 ? '#1f3327' : '#2a4232');
    }
    px(ctx, x + 14, g - 24, 2, 24, '#4a3a30');
    px(ctx, x + 2, g - 33, 29, 11, '#b3a68c');
    px(ctx, x + 2, g - 23, 29, 1, '#6e644f');
    letters(ctx, 'VACANT', x + 5, g - 30, '#3a2620');
    // whose lot it is meanwhile
    const cx = x + 52;
    const watching = Math.abs(this.x - this.cam - cx) < 40;
    const tail = Math.round(Math.sin(this.t * 1.1) * 1.5);
    sprite(ctx, ['#..#....', '####....', '####....', '.#####..', '.######.', '.######.', '.#.##.#.'], cx, g - 7, { '#': '#0c0b14' });
    px(ctx, cx + 7, g - 4 + tail, 2, 1, '#0c0b14');
    px(ctx, cx + 7, g - 3, 1, 2, '#0c0b14');
    if (watching) {
      px(ctx, cx + 1, g - 5, 1, 1, '#e8d36a');
      px(ctx, cx + 3, g - 5, 1, 1, '#e8d36a');
    }
  }

  /** wet: the street again, upside down, in ripples */
  private road(ctx: Ctx, g: number): void {
    const y0 = g + 7;
    const depth = this.h - y0;
    px(ctx, 0, y0, this.w, depth, '#0a0911');
    for (let r = 0; r < depth; r++) {
      const k = r / depth;
      const near = Math.min(1, r / ROAD);
      const shift = Math.round(Math.sin(r * 0.8 + this.t * 1.1) * (0.4 + near * 2.2));
      ctx.globalAlpha = 0.42 * (1 - k) ** 1.5;
      ctx.drawImage(ctx.canvas, 0, Math.max(0, Math.round(g + 4 - r * 1.5)), this.w, 1, shift, y0 + r, this.w, 1);
    }
    ctx.globalAlpha = 1;
  }

  private paintSky(): void {
    const { canvas, ctx } = makeCanvas(this.w, this.h);
    const g = this.ground;
    // the room's own sky: black, down to an ember on the horizon
    const stops = ['#04040b', '#070714', '#0d0b1d', '#190d20', '#2b0f1d', '#45151b'];
    const bayer = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];
    for (let y = 0; y < g; y++) {
      const v = (y / g) ** 1.6 * (stops.length - 1);
      const i = Math.floor(v);
      px(ctx, 0, y, this.w, 1, stops[i] ?? '#04040b');
      ctx.fillStyle = stops[i + 1] ?? stops[i] ?? '#04040b';
      for (let x = 0; x < this.w; x++) if (v - i > ((bayer[(y % 4) * 4 + (x % 4)] ?? 0) + 0.5) / 16) ctx.fillRect(x, y, 1, 1);
    }
    this.sky = canvas;
    const rand = rng(1717);
    this.stars.length = 0;
    const n = Math.round((this.w * g) / 900);
    for (let i = 0; i < n; i++) this.stars.push({ x: Math.floor(rand() * this.w), y: Math.floor(rand() ** 1.4 * g * 0.7), p: rand() * 6 });
  }

  /** the room's far field: dead sets in stacks, a few still showing something */
  private paintSkyline(): void {
    const { canvas, ctx } = makeCanvas(620, 84);
    const rand = rng(2049);
    for (let x = 0; x < 600; ) {
      const w = 13 + Math.floor(rand() * 16);
      let y = 84;
      for (let k = Math.floor(rand() * 5); k >= 0 && y > 20; k--) {
        const h = Math.round(w * 0.78);
        const dx = Math.floor(rand() * 4);
        y -= h;
        px(ctx, x + dx, y, w, h, '#110c17');
        px(ctx, x + dx, y, w, 1, '#1e1420');
        const lit = rand();
        px(ctx, x + dx + 2, y + 2, w - 5, h - 5, lit < 0.12 ? '#2c2f55' : lit < 0.2 ? '#4a2330' : lit < 0.25 ? mix('#110c17', '#8fa7b0', 0.35) : '#08060c');
      }
      x += w + Math.floor(rand() * 9);
    }
    this.skyline = canvas;
  }
}
