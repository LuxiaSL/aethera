/**
 * houses.ts — who lives here.
 *
 * A house built by hand is made of its owner's own site: its colours, its
 * ornaments, whatever it does that nobody else's does. Name it in HOUSES and
 * put that name in the neighbor's "house" in aethera/neighbors.json. Anyone
 * without one gets a plain house in their colour until theirs is built.
 *
 * `body` is painted once. `live` runs every frame over it, with `near` easing
 * 0 → 1 as somebody walks up. Origin: left edge, on the ground, y up is minus.
 *
 * Nothing on this street flashes or strobes. Light fades. Keep it that way.
 */

import { glow, letters, mix, px, rng, sprite, type Ctx } from './pixels';

export interface House {
  w: number;
  /** tall enough to hold everything `body` paints */
  h: number;
  /** centre of the door, from the left edge */
  door: number;
  /** where the line from the pole ties on */
  tie: [number, number];
  body(ctx: Ctx): void;
  live(ctx: Ctx, x: number, y: number, t: number, near: number): void;
}

const NIGHT = '#070811';
const LAMP = '#ffcf87';

// ---- æthera: the machine from the middle of the room ------------------------

const AE = ['.###.###.', '....#...#', '.########', '#...#....', '.###.####'];

export const aethera: House = {
  w: 76,
  h: 92,
  door: 20,
  tie: [66, -70],
  body(ctx) {
    const [hi, mid, lo, dark] = ['#a89c86', '#857a68', '#5d5549', '#373129'];
    // rabbit ears
    for (let i = 0; i < 16; i++) {
      px(ctx, 36 - i * 0.7, -75 - i, 1, 1, '#6b6474');
      px(ctx, 40 + i * 0.9, -75 - i, 1, 1, '#6b6474');
    }
    // the monitor
    px(ctx, 6, -75, 64, 48, mid);
    px(ctx, 6, -75, 64, 2, hi);
    px(ctx, 6, -75, 2, 48, hi);
    px(ctx, 67, -73, 3, 46, lo);
    px(ctx, 6, -30, 64, 3, lo);
    px(ctx, 12, -69, 52, 34, dark);
    px(ctx, 14, -67, 48, 30, '#0b0705');
    px(ctx, 28, -27, 20, 3, dark);
    // the case under it, which is where you go in
    px(ctx, 0, -24, 76, 24, mid);
    px(ctx, 0, -24, 76, 2, hi);
    px(ctx, 0, -3, 76, 3, lo);
    px(ctx, 73, -22, 3, 19, lo);
    px(ctx, 38, -18, 28, 4, dark);
    px(ctx, 40, -17, 24, 1, NIGHT);
    for (let i = 0; i < 7; i++) px(ctx, 40 + i * 4, -10, 2, 5, lo);
    px(ctx, 13, -19, 14, 19, dark);
    px(ctx, 15, -17, 10, 17, '#2b1409');
  },
  live(ctx, x, y, t, near) {
    const lit = 0.75 + 0.1 * Math.sin(t * 0.8) + near * 0.15;
    px(ctx, x + 14, y - 67, 48, 30, mix('#0b0705', '#5a2108', 0.4 * lit));
    sprite(ctx, AE, x + 24, y - 60, { '#': mix('#5a2108', '#ffb000', lit) }, 3);
    for (let i = 0; i < 15; i++) px(ctx, x + 14, y - 67 + i * 2, 48, 1, 'rgba(0,0,0,0.22)');
    px(ctx, x + 15, y - 17, 10, 17, mix('#2b1409', '#ffb45e', 0.35 + near * 0.4));
    px(ctx, x + 69, y - 19, 2, 2, '#ff4a3d');
    glow(ctx, x + 38, y - 50, 62, '#ff8a1e', 0.16 * lit);
    glow(ctx, x + 20, y - 4, 26, '#ff9a3e', 0.2 + near * 0.15);
  },
};

// ---- synestheizure ----------------------------------------------------------
// Their terminal's greens and mauves; the {@}~{@}~ garlands and the ^v^ bats
// off their title screen; S:\> in the front window. The chimney smokes the
// name, every letter in a colour of its own that never changes.

const LETTER: Record<string, string> = {
  S: '#f06a8a', Y: '#f2d16b', N: '#d98a4e', E: '#7fcf8e', T: '#6fa8e0',
  H: '#b88ae6', I: '#f1ede2', Z: '#9a5fd0', U: '#e0a45a', R: '#e2574c',
};
const NAME = 'SYNESTHEIZURE';

const ROSE = [
  ['.....', '..l..', '.lpl.', '..l..', '.....'], // bud
  ['.....', '.lp..', '.pqpl', '..p..', '.....'],
  ['..p..', '.pqpl', 'pqdqp', '.pqp.', 'l.p..'], // open
];
const BAT = [
  ['#.....#', '##.#.##', '.#####.', '...#...'],
  ['.......', '..###..', '###.###', '#.....#'],
];

function roses(ctx: Ctx, spots: readonly (readonly [number, number])[], x: number, y: number, near: number): void {
  const ink = { p: mix('#8a4058', '#f283a0', near), q: mix('#a3506a', '#ffb3c4', near), d: '#5e2238', l: '#4f8a62' };
  spots.forEach(([rx, ry], i) => {
    // they open one after another along the garland
    const open = Math.min(1, Math.max(0, near * 2.2 - (i / spots.length) * 1.2));
    sprite(ctx, ROSE[Math.round(open * 2)] ?? [], x + rx - 2, y + ry - 2, ink);
  });
}

// both slopes of the gable, the eave, then up the right-hand corner
const GARLAND: readonly (readonly [number, number])[] = [
  ...Array.from({ length: 5 }, (_, i) => [27 + i * 5, -66 - i * 7] as const),
  ...Array.from({ length: 5 }, (_, i) => [55 + i * 5, -87 + i * 7] as const).slice(0, 4),
  ...Array.from({ length: 7 }, (_, i) => [26 + i * 8, -58 + (i % 2)] as const),
  ...Array.from({ length: 6 }, (_, i) => [77 + (i % 2) * 2, -50 + i * 8] as const),
];

export const synestheizure: House = {
  w: 84,
  h: 116,
  door: 40,
  tie: [70, -66],
  body(ctx) {
    const [wall, board, line, roof, shingle] = ['#1b2b24', '#22362d', '#8a5166', '#33202c', '#452b3a'];
    // chimney, behind the roof
    px(ctx, 63, -96, 8, 34, '#3a2730');
    px(ctx, 62, -98, 10, 3, line);
    // main house and its gable
    px(ctx, 22, -60, 56, 60, wall);
    for (let y = -57; y < 0; y += 4) px(ctx, 22, y, 56, 1, board);
    for (let i = 0; i < 36; i++) {
      const half = Math.round((i / 36) * 32);
      px(ctx, 50 - half, -96 + i, half * 2 + 1, 1, i % 4 === 3 ? shingle : roof);
      px(ctx, 50 - half - 1, -96 + i, 2, 1, line);
      px(ctx, 50 + half, -96 + i, 2, 1, line);
    }
    // the turret
    px(ctx, 4, -72, 20, 72, '#18261f');
    for (let y = -69; y < 0; y += 4) px(ctx, 4, y, 20, 1, board);
    for (let i = 0; i < 32; i++) {
      const half = Math.round((i / 32) * 13);
      px(ctx, 14 - half, -104 + i, half * 2 + 1, 1, i % 4 === 3 ? shingle : roof);
    }
    px(ctx, 14, -111, 1, 8, line);
    px(ctx, 1, -72, 26, 2, line);
    // double-ruled corners and floors, as their windows are framed
    for (const bx of [22, 76]) {
      px(ctx, bx, -60, 1, 60, line);
      px(ctx, bx + 2, -60, 1, 60, line);
    }
    for (const by of [-60, -33]) {
      px(ctx, 22, by, 57, 1, line);
      px(ctx, 22, by + 2, 57, 1, line);
    }
    // window frames: turret, upstairs, the terminal
    px(ctx, 9, -62, 10, 17, line);
    px(ctx, 9, -34, 10, 15, line);
    px(ctx, 29, -53, 12, 16, line);
    px(ctx, 58, -53, 12, 16, line);
    px(ctx, 51, -25, 23, 18, line);
    px(ctx, 52, -24, 21, 16, '#0f1613');
    // the round window in the gable
    px(ctx, 45, -79, 11, 11, '#6a6796');
    for (const [cx, cy] of [[45, -79], [55, -79], [45, -69], [55, -69]] as const) px(ctx, cx, cy, 1, 1, roof);
    px(ctx, 47, -77, 7, 7, '#1a1830');
    // door
    px(ctx, 33, -22, 14, 22, line);
    px(ctx, 34, -23, 12, 1, line);
    px(ctx, 35, -20, 10, 20, '#4a1f30');
    px(ctx, 43, -10, 1, 2, '#f5b98f');
    px(ctx, 31, -2, 18, 2, '#3b3040');
    // the vine
    for (let y = -52; y < 0; y++) px(ctx, 78 + Math.sin(y * 0.45) * 1.5, y, 1, 1, '#3d6b4c');
  },
  live(ctx, x, y, t, near) {
    const warm = mix('#6b4636', '#f5b98f', 0.35 + near * 0.65);
    px(ctx, x + 10, y - 61, 8, 15, warm);
    px(ctx, x + 10, y - 33, 8, 13, mix(warm, '#1b2b24', 0.35));
    px(ctx, x + 30, y - 52, 10, 14, mix(warm, '#8a86c8', 0.55));
    px(ctx, x + 59, y - 52, 10, 14, warm);
    for (const [wx, wy, h] of [[14, -61, 15], [14, -33, 13], [35, -52, 14], [64, -52, 14]] as const) px(ctx, x + wx, y + wy, 1, h, '#8a5166');
    for (const [wx, wy, w] of [[10, -54, 8], [30, -46, 10], [59, -46, 10]] as const) px(ctx, x + wx, y + wy, w, 1, '#8a5166');

    // the terminal: S:\> and the lines it writes when there's someone to read them
    letters(ctx, 'S', x + 54, y - 22, '#f283a0');
    px(ctx, x + 58, y - 21, 1, 1, '#f283a0');
    px(ctx, x + 58, y - 19, 1, 1, '#f283a0');
    const typed = ((t * 5) % 60) * near;
    [13, 9, 15].forEach((len, i) => {
      const n = Math.max(0, Math.min(len, typed - i * 15));
      px(ctx, x + 54, y - 15 + i * 2, Math.floor(n), 1, ['#e8e2d0', '#f5b98f', '#8a9a8e'][i] ?? '#e8e2d0');
    });
    glow(ctx, x + 62, y - 14, 26, '#f283a0', 0.05 + near * 0.13);
    glow(ctx, x + 40, y - 40, 60, '#f5a070', 0.03 + near * 0.08);

    roses(ctx, GARLAND, x, y, near);
    roses(ctx, [[50, -74], [40, -15]], x, y, near);

    // the letters: born at the chimney, blown over the roofs in order, fading
    for (let i = 0; i < NAME.length; i++) {
      const life = ((t * 0.075 + i / NAME.length) % 1 + 1) % 1;
      const ch = NAME.charAt(i);
      ctx.globalAlpha = Math.min(1, life * 8) * (1 - life) * (0.5 + near * 0.5);
      letters(ctx, ch, x + 66 + life * 104, y - 104 - Math.sqrt(life) * 34 + Math.sin(life * 9 - t * 0.5) * 4, LETTER[ch] ?? '#fff');
    }
    ctx.globalAlpha = 1;

    for (let i = 0; i < 3; i++) {
      const a = t * (0.42 + i * 0.07) + i * 2.1;
      const bx = x + 34 + Math.cos(a) * (34 + i * 7);
      const by = y - 108 + Math.sin(a * 1.7) * 9 - i * 5;
      sprite(ctx, BAT[Math.sin(t * 5 + i * 2) > 0 ? 0 : 1] ?? [], bx, by, { '#': '#9a5a72' });
    }
  },
};

// ---- everybody else, for now ------------------------------------------------

export function plain(seed: number, color: string): House {
  const rand = rng(seed);
  const w = 48 + Math.floor(rand() * 5) * 4;
  const wallH = rand() < 0.5 ? 34 : 56;
  const flat = rand() < 0.3;
  const roofH = flat ? 6 : 18 + Math.floor(rand() * 10);
  const door = Math.round(w / 2);
  const wall = mix(NIGHT, color, 0.24);
  const roof = mix(NIGHT, color, 0.62);
  const windows: [number, number][] = [];
  for (let wy = -wallH + 7; wy < -10; wy += 22) {
    for (const wx of [7, w - 17]) windows.push([wx, wy]);
    if (wy < -28) windows.push([door - 5, wy]);
  }
  return {
    w,
    h: wallH + roofH + 10,
    door,
    tie: [w - 8, -wallH - 3],
    body(ctx) {
      px(ctx, 0, -wallH, w, wallH, wall);
      for (let y = -wallH + 3; y < 0; y += 5) px(ctx, 0, y, w, 1, mix(wall, color, 0.08));
      if (!flat) px(ctx, w - 16, -wallH - roofH - 3, 6, roofH, mix(NIGHT, color, 0.4));
      for (let i = 0; i < roofH; i++) {
        const half = flat ? w / 2 + 3 : Math.round((i / roofH) * (w / 2 + 4));
        px(ctx, w / 2 - half, -wallH - roofH + i, half * 2, 1, i % 4 === 3 ? mix(roof, NIGHT, 0.25) : roof);
      }
      px(ctx, door - 6, -19, 12, 19, roof);
      px(ctx, door - 5, -18, 10, 18, mix(NIGHT, color, 0.12));
      for (const [wx, wy] of windows) px(ctx, wx - 1, wy - 1, 12, 13, roof);
    },
    live(ctx, x, y, _t, near) {
      windows.forEach(([wx, wy], i) => {
        const on = Math.min(1, Math.max(0, near * 2 - i * 0.2));
        px(ctx, x + wx, y + wy, 10, 11, mix('#1a1c30', LAMP, 0.15 + on * 0.85));
        px(ctx, x + wx + 5, y + wy, 1, 11, roof);
        px(ctx, x + wx, y + wy + 5, 10, 1, roof);
      });
      glow(ctx, x + w / 2, y - 18, 44, LAMP, near * 0.16);
    },
  };
}

/** built by hand, by the name in neighbors.json */
export const HOUSES: Record<string, House> = { synestheizure };
