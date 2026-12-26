/**
 * houses.ts — who lives here.
 *
 * A house built by hand is made of its owner's own site: its colours, its
 * ornaments, whatever it does that nobody else's does. Name it in HOUSES and
 * put that name in the neighbor's "house" in aethera/neighbors.json. Anyone
 * without one gets a plain house in their colour until theirs is built.
 *
 * `body` is painted once. `live` runs every frame over it, and is told about
 * whoever is at the door (Visit). Origin: left edge, on the ground, y up is minus.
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
  live(ctx: Ctx, x: number, y: number, t: number, visit: Visit): void;
  /** what it has in the wet road, over its reflection; `y` is where the road starts */
  under?(ctx: Ctx, x: number, y: number, t: number, visit: Visit): void;
}

/** whoever is at the door */
export interface Visit {
  /** 0 → 1, easing, as they come up */
  near: number;
  /** which way they are from the door, -1 → 1 */
  look: number;
  /** their hop, 1 → 0; 0 when they're on the ground */
  hop: number;
  /** 0 → 1, easing, when there is more than one of them */
  company: number;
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
  live(ctx, x, y, t, { near }) {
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

// ---- obedience ---------------------------------------------------------------
// The harbour in ruins, in the greys of an engraving: masts, pennants, mist.
// Through the arch, over the beach from the front page, a suspension bridge
// that starts to buckle as you come up, and one figure crossing it who is
// always coming back ("eternally returning"). Two colours only: the yellow
// that lies under their page, on the door, and żar, a little ember, on the
// tower. The garden is panoptes'.

const YELLOW = '#feed01';
const ARCH = { x: 33, y: -46, w: 38, h: 36 };
const EYES: readonly (readonly [number, number])[] = [[4, -12], [12, -16], [9, -6], [18, -10], [16, -3], [108, -12], [114, -6], [104, -5]];

/** stone, cross-hatched, crumbling along the top where `ragged` */
function stone(ctx: Ctx, rand: () => number, x: number, w: number, h: number, tone: string, ragged = 0): void {
  for (let i = 0; i < w; i++) {
    const top = h - Math.floor(rand() * ragged);
    px(ctx, x + i, -top, 1, top, tone);
    for (let k = 0; k < top; k++) {
      // darker towards the right and the foot, as if lit from the harbour
      const shade = 0.12 + (i / w) * 0.3 + (1 - k / top) * 0.12;
      if ((i + k) % 3 === 0 && rand() < shade) px(ctx, x + i, -k - 1, 1, 1, mix(tone, '#0c0c10', 0.4));
      else if ((i - k) % 5 === 0 && rand() < 0.3 - shade * 0.4) px(ctx, x + i, -k - 1, 1, 1, mix(tone, '#ffffff', 0.22));
    }
  }
}

export const obedience: House = {
  w: 122,
  h: 104,
  door: 88,
  tie: [76, -88],
  body(ctx) {
    const rand = rng(77);
    const [far, mid, near, pale, dark] = ['#3c3d44', '#6f7074', '#85868a', '#b4b4b2', '#1a1a1f'];
    // towers across the water
    px(ctx, 1, -46, 7, 46, far);
    px(ctx, 0, -48, 9, 2, far);
    px(ctx, 4, -54, 1, 6, far);
    px(ctx, 10, -34, 11, 34, far);
    for (let i = 0; i < 11; i += 3) px(ctx, 10 + i, -36, 2, 2, far);
    // the wall, fallen away at one end
    for (let i = 0; i < 5; i++) stone(ctx, rand, 17 + i * 3, 3, 18 + i * 9, mid, 7);
    stone(ctx, rand, 30, 44, 62, mid, 3);
    for (const [cy, c] of [[-58, pale], [-56, dark], [-51, near]] as const) px(ctx, 28, cy, 46, 1, c);
    // the tower
    stone(ctx, rand, 74, 30, 86, near);
    for (let i = 0; i < 30; i += 6) px(ctx, 74 + i, -90, 4, 4, near);
    for (const cy of [-86, -62, -34]) {
      px(ctx, 72, cy, 34, 1, pale);
      px(ctx, 73, cy + 1, 32, 1, near);
      px(ctx, 74, cy + 2, 30, 1, dark);
    }
    for (const wx of [78, 86, 94]) {
      for (const wy of [-79, -55]) {
        px(ctx, wx, wy + 1, 6, 13, dark);
        px(ctx, wx + 1, wy, 4, 1, dark);
        px(ctx, wx, wy + 14, 6, 1, pale);
      }
    }
    // the arch's own stones, and the door
    for (let i = 0; i < 40; i++) {
      const a = (i / 39) * Math.PI;
      px(ctx, 52 - Math.cos(a) * 21, -28 - Math.sin(a) * 20, 1, 2, pale);
    }
    px(ctx, 31, -28, 2, 28, pale);
    px(ctx, 71, -28, 2, 28, pale);
    px(ctx, 81, -26, 14, 26, pale);
    px(ctx, 83, -27, 10, 1, pale);
    px(ctx, 78, -2, 20, 2, pale);
    // the brazier
    px(ctx, 85, -92, 7, 2, '#26262b');
    px(ctx, 87, -90, 3, 4, '#26262b');
    // the garden
    const hedge = (cx: number, w: number, h: number) => {
      for (let i = 0; i < w; i++) {
        const top = Math.round(h * Math.sqrt(Math.max(0, 1 - ((i - w / 2) / (w / 2 + 1)) ** 2)) + rand() * 1.5);
        px(ctx, cx + i, -top, 1, top, '#222a27');
        for (let k = 0; k < top; k += 2) if (rand() < 0.4) px(ctx, cx + i, -k - 1, 1, 1, '#3b4641');
      }
    };
    hedge(0, 24, 20);
    hedge(100, 20, 16);
  },
  live(ctx, x, y, t, { near, look }) {
    const { w, h } = ARCH;
    const [bx, by] = [x + ARCH.x, y + ARCH.y];
    const day = (c: string) => mix(c, '#101116', 0.42 - near * 0.42);
    /** everything in the view is cut to the arch */
    const see = (i: number, r: number, c: string): void => {
      if (i < 0 || i >= w || r < 0 || r >= h) return;
      const rim = 18 - Math.sqrt(Math.max(0, 1 - ((i - w / 2 + 0.5) / (w / 2)) ** 2)) * 18;
      if (r >= rim) px(ctx, bx + i, by + r, 1, 1, c);
    };
    const tide = 29 + Math.sin(t * 0.35) * 1.5;
    const haze = Array.from({ length: h }, (_, r) => day(mix('#d2d1cd', '#a3a5a7', r / h)));
    const [hill, sea, sand, foam] = [day('#a0a2a5'), day('#8f9295'), day('#77797c'), day('#e2e2df')];
    for (let i = 0; i < w; i++) {
      const top = 17 + Math.sin(i * 0.23) * 1.3 + Math.sin(i * 0.09 + 1) * 1.8;
      const edge = Math.round(tide + Math.sin(i * 0.4 + t * 0.3) * 0.8);
      for (let r = 0; r < h; r++) see(i, r, r > edge ? sand : r === edge && (i * 7) % 11 < 8 ? foam : r > 23 ? sea : r > top ? hill : haze[r] ?? hill);
    }
    // the bridge: the wind gets up as you do
    const iron = day('#3a3b40');
    const sway = 0.5 + near * 2.4;
    const deck = (i: number) => 21 + Math.sin(i * 0.33 + t * 1.1) * sway * Math.sin((i / w) * Math.PI);
    const cable = (i: number) => (i < 9 ? 14 - i : i > 28 ? 5 + (i - 28) : 5 + (1 - ((i - 18.5) / 9.5) ** 2) * 10);
    for (let i = 0; i < w; i++) {
      const [d, c] = [Math.round(deck(i)), Math.round(cable(i))];
      see(i, c, iron);
      if (i % 3 === 0) for (let r = c + 1; r < d; r += 2) see(i, r, iron);
      see(i, d, iron);
      see(i, d + 1, day('#55565b'));
    }
    for (const tx of [8, 28]) {
      for (let r = 4; r < 28; r++) {
        see(tx, r, iron);
        see(tx + 2, r, iron);
      }
      for (const r of [5, 10, 15]) see(tx + 1, r, iron);
    }
    // out at one end and in at the other
    const walk = Math.floor((t * 1.6 + 24) % (w + 12)) - 6;
    for (let r = 1; r < 4; r++) see(walk, Math.round(deck(walk)) - r, day('#111115'));
    const gull = Math.floor((t * 2.6) % (w + 40));
    const wing = Math.sin(t * 2.4) > 0 ? 0 : 1;
    see(gull, 10 + wing, iron);
    see(gull + 1, 11, iron);
    see(gull + 2, 10 + wing, iron);
    glow(ctx, bx + w / 2, by + 18, 44, '#c9ccd2', 0.06 + near * 0.1);

    // masts, and what's left flying on them
    const mast = (mx: number, len: number, lean: number, phase: number): void => {
      for (let i = 0; i < len; i++) px(ctx, x + mx + i * lean, y - i, 1, 1, '#97979a');
      px(ctx, x + mx + len * 0.7 * lean - 5, y - Math.round(len * 0.7), 11, 1, '#7a7a7e');
      for (let i = 0; i < 10; i++) {
        const wave = Math.round(Math.sin(t * 1.8 - i * 0.7 + phase) * (i / 6));
        px(ctx, x + mx + len * lean + 1 + i, y - len + wave, 1, Math.max(1, Math.round(4 - i * 0.35)), i % 4 === 3 ? '#8c8c8e' : '#c9c9c6');
      }
    };
    mast(13, 62, 0.05, 0);
    mast(25, 78, -0.03, 2);
    for (let i = 0; i < 12; i++) px(ctx, x + 102 + i, y - 104 + Math.round(Math.sin(t * 1.8 - i * 0.6) * (i / 7)), 1, Math.max(1, 4 - Math.floor(i / 3)), '#c9c9c6');
    px(ctx, x + 101, y - 105, 1, 18, '#97979a');

    px(ctx, x + 83, y - 25, 10, 23, mix('#4f4b18', YELLOW, 0.3 + near * 0.7));
    px(ctx, x + 91, y - 13, 1, 2, '#2b2a10');
    glow(ctx, x + 88, y - 12, 24, YELLOW, 0.03 + near * 0.12);

    const heat = 0.7 + 0.3 * Math.sin(t * 1.3);
    px(ctx, x + 86, y - 93, 5, 1, mix('#7a2413', '#ff8a3c', heat));
    px(ctx, x + 87, y - 94, 2, 1, mix('#5a1a10', '#ffb45e', heat));
    glow(ctx, x + 88, y - 94, 18, '#ff6a2a', 0.22 * heat);
    const spark = (t * 0.22) % 1;
    ctx.globalAlpha = 1 - spark;
    px(ctx, x + 88 + Math.sin(spark * 8) * 3, y - 95 - spark * 22, 1, 1, '#ff9a4a');

    // mist, lying in the ruins
    for (let i = 0; i < 9; i++) {
      const drift = Math.sin(t * 0.13 + i * 1.9) * 12;
      ctx.globalAlpha = 0.09 + 0.05 * Math.sin(t * 0.3 + i);
      px(ctx, x - 14 + ((i * 29) % 96) + drift, y - 3 - ((i * 5) % 19), 34 + (i % 3) * 9, 2 + (i % 2), '#d4d6da');
    }
    ctx.globalAlpha = 1;

    EYES.forEach(([ex, ey], i) => {
      const open = Math.min(1, Math.max(0, near * 2.4 - (i / EYES.length) * 1.4));
      const [cx, cy] = [x + ex, y + ey];
      if (open < 0.35) {
        // shut, they pass for flowers
        px(ctx, cx, cy, 1, 1, i % 2 ? '#d4d4d0' : '#a5a5a5');
        return;
      }
      px(ctx, cx - 2, cy, 5, 1, '#efeee6');
      if (open > 0.7) {
        px(ctx, cx - 1, cy - 1, 3, 1, '#efeee6');
        px(ctx, cx - 1, cy + 1, 3, 1, '#c9c9c4');
      }
      px(ctx, cx + Math.round(look), cy - (open > 0.7 ? 1 : 0), 1, open > 0.7 ? 2 : 1, '#111115');
    });
  },
};

// ---- celeste -----------------------------------------------------------------
// "you are now in control of your blinking!": at the door, the windows blink
// when you hop and not otherwise. The leaf over the door is the one in their
// titles. A coin to settle a dispute, the button you shouldn't press, the
// graveyard that stays folded until asked for, and a new minute dawning.

const LEAF = ['.##....#.', '####..##.', '#######..', '.######..', '..####...', '...##.##.', '....#..##'];
const EYE = { w: 20, h: 14 };

export const celeste: House = {
  w: 114,
  h: 92,
  door: 33,
  tie: [8, -58],
  body(ctx) {
    const [wall, board, blue, roof, shingle] = ['#a3a4b0', '#9293a1', '#3d44d8', '#22245a', '#2c2f70'];
    px(ctx, 50, -86, 9, 26, '#6c6d80');
    px(ctx, 49, -87, 11, 3, '#83849a');
    for (let i = 0; i < 26; i++) {
      const half = Math.round((i / 26) * 37);
      px(ctx, 33 - half, -84 + i, half * 2 + 1, 1, i % 4 === 3 ? shingle : roof);
      px(ctx, 33 - half - 1, -84 + i, 2, 1, blue);
      px(ctx, 33 + half, -84 + i, 2, 1, blue);
    }
    px(ctx, 0, -58, 67, 58, wall);
    for (let y = -55; y < 0; y += 4) px(ctx, 0, y, 67, 1, board);
    px(ctx, 0, -58, 67, 2, blue);
    for (const cx of [0, 65]) px(ctx, cx, -58, 2, 58, '#c3c4ce');
    sprite(ctx, LEAF, 29, -71, { '#': '#d5d7f5' });
    for (const ex of [8, 39]) {
      px(ctx, ex - 1, -51, EYE.w + 2, EYE.h + 2, blue);
      px(ctx, ex - 1, -35, EYE.w + 2, 1, '#c3c4ce');
    }
    // door
    px(ctx, 26, -25, 15, 25, blue);
    px(ctx, 28, -23, 11, 23, '#14153a');
    px(ctx, 37, -11, 1, 2, '#d5d7f5');
    px(ctx, 23, -2, 21, 2, '#c3c4ce');
    // the grey box, and the button
    px(ctx, 5, -23, 16, 14, '#d4d4d9');
    px(ctx, 5, -10, 16, 1, '#77788a');
    px(ctx, 47, -19, 15, 8, '#c44');
    px(ctx, 48, -20, 13, 1, '#c44');
    px(ctx, 48, -19, 13, 1, '#e06a6a');
    px(ctx, 48, -11, 13, 1, '#8a2a2e');
    for (let i = 0; i < 4; i++) px(ctx, 50 + i * 3, -16, i % 2 ? 1 : 2, 2, '#f7e4e4');
    // the lawn
    const rand = rng(461);
    for (let i = 0; i < 46; i++) px(ctx, 68 + i, -1 - Math.floor(rand() * 3), 1, 3, rand() < 0.5 ? '#1f3327' : '#2a4232');
  },
  live(ctx, x, y, t, { near, look, hop }) {
    // unattended they blink by themselves; at the door that's your job
    const own = near < 0.5 ? Math.max(0, 1 - Math.abs(((t + 1) % 6) - 0.5) / 0.3) : 0;
    const lid = Math.round(Math.max(own, Math.sin(hop * Math.PI), 0.35 - near * 0.35) * EYE.h);
    for (const ex of [8, 39]) {
      const [cx, cy] = [x + ex, y - 50];
      px(ctx, cx, cy, EYE.w, EYE.h, mix('#8f8fa6', '#fdfdff', 0.35 + near * 0.65));
      const ix = cx + 6 + Math.round(look * 5);
      px(ctx, ix + 1, cy + 3, 6, 9, '#3d44d8');
      px(ctx, ix, cy + 4, 8, 7, '#3d44d8');
      px(ctx, ix + 2, cy + 5, 4, 5, '#0b0c26');
      px(ctx, ix + 2, cy + 5, 2, 2, '#ffffff');
      if (lid > 0) {
        px(ctx, cx, cy, EYE.w, Math.min(EYE.h, lid), '#83849a');
        px(ctx, cx, cy + Math.min(EYE.h, lid) - 1, EYE.w, 1, '#22245a');
      }
    }
    glow(ctx, x + 33, y - 43, 46, '#aab0ff', 0.03 + near * 0.12);

    // the coin turns over while there's a dispute to settle
    const turn = Math.cos(t * 2.2 * (near > 0.3 ? 1 : 0));
    const cw = Math.max(1, Math.round(Math.abs(turn) * 7));
    px(ctx, x + 13 - cw / 2, y - 19, cw, 6, turn > 0 ? '#d8a63a' : '#b98a2c');
    if (cw > 3) px(ctx, x + 13 - cw / 2 + 1, y - 20, cw - 2, 8, turn > 0 ? '#e8bd55' : '#c99a3a');

    // the graveyard, shown
    ['', '', '?'].forEach((mark, i) => {
      const up = Math.round(Math.min(1, Math.max(0, near * 1.8 - i * 0.35)) * 16);
      const gx = x + 71 + i * 14;
      px(ctx, gx - 1, y - 1, 12, 1, '#33281f');
      if (up < 1) return;
      px(ctx, gx, y - up, 10, up, '#6f7280');
      px(ctx, gx + 1, y - up - 1, 8, 1, '#868998');
      px(ctx, gx + 9, y - up, 1, up, '#51535f');
      if (up < 11) return;
      if (mark) letters(ctx, mark, gx + 3, y - up + 3, '#2a2b35');
      else for (const [r, w] of [[4, 6], [6, 4 + i], [8, 5 - i]] as const) px(ctx, gx + 2, y - up + r, w, 1, '#3c3e4a');
    });

    // a new minute, every minute (t stands still under prefers-reduced-motion)
    const s = (Date.now() / 1000) % 60;
    if (t > 0 && s < 9) {
      const up = Math.sin((s / 9) * Math.PI) * 13;
      const [sx, sy, top] = [x + 54, y - 81 - up, y - 87];
      for (let r = -6; r <= 6; r++) {
        const half = Math.floor(Math.sqrt(40 - r * r));
        if (sy + r < top) px(ctx, sx - half, sy + r, half * 2 + 1, 1, '#ffd45e');
      }
      glow(ctx, sx, Math.min(top, sy), 30, '#ffc04a', 0.3 * (up / 13));
    }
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
  live(ctx, x, y, t, { near }) {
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

// ---- anima labs --------------------------------------------------------------
// The building is their mark: Λ for the door, five dots up through the I of
// the name, and the tree off their front page growing out of the roof in amber
// squares. There it has roots as deep as its branches, so here the road shows
// roots where a reflection would be. The rainforest is under glass. Somebody
// is always in: a light, who comes out to meet you and hops when you hop. The candle doesn't go out (Still Alive). And one visitor makes the tree
// grow, but it takes two to bring it into leaf.

const [AMBER, MOSS, BONE] = ['#d4a574', '#7fb069', '#cdc2b5'];
const AXIS = 60;
const ANIMA = [
  '...#......#....#...#...#.....#......#...',
  '...#......##...#.......##...##......#...',
  '..#.#.....##...#...#...##...##.....#.#..',
  '..#.#.....#.#..#.......#.#.#.#.....#.#..',
  '..#.#.....#.#..#...#...#.#.#.#.....#.#..',
  '.#...#....#..#.#.......#..#..#....#...#.',
  '.#...#....#...##...#...#..#..#....#...#.',
  '#.....#...#...##.......#.....#...#.....#',
  '#.....#...#....#...#...#.....#...#.....#',
];

interface Twig {
  /** angle from its parent, and length */
  turn: number;
  len: number;
  depth: number;
  next: Twig[];
}

function sprout(rand: () => number, len: number, depth: number, turn = 0): Twig {
  const next: Twig[] = [];
  if (depth > 1) {
    for (const side of [-1, 1]) {
      // the first forks always, as in the mark; further out, mostly
      if (depth > 4 || rand() < 0.86) next.push(sprout(rand, len * (0.68 + rand() * 0.12), depth - 1, side * (0.36 + rand() * 0.2)));
    }
  }
  return { turn, len, depth, next };
}
const BRANCHES = sprout(rng(2025), 16, 6);
const ROOTS = sprout(rng(802), 13, 6);

/** Visit every step along a tree: position, how far from the trunk, depth left, whether it's a tip. */
function climb(
  twig: Twig, x: number, y: number, angle: number, dist: number, reach: number, sway: number, step: number,
  visit: (x: number, y: number, dist: number, depth: number, tip: boolean) => void,
): void {
  const a = angle + twig.turn + sway * (7 - twig.depth);
  for (let d = 0; d < twig.len; d += step) {
    if (dist + d > reach) return;
    visit(x + Math.sin(a) * d, y - Math.cos(a) * d, dist + d, twig.depth, false);
  }
  const [ex, ey] = [x + Math.sin(a) * twig.len, y - Math.cos(a) * twig.len];
  if (twig.depth <= 2) visit(ex, ey, dist + twig.len, twig.depth, true);
  for (const n of twig.next) climb(n, ex, ey, a, dist + twig.len, reach, sway, step, visit);
}

/** the two halls of forest either side of the door */
const HALLS = [[17, 27], [76, 27]] as const;

export const anima: House = {
  w: 120,
  h: 116,
  door: AXIS,
  tie: [104, -53],
  body(ctx) {
    const rand = rng(501);
    const [stone, edge, deep] = ['#171b26', '#262c3b', '#0a0d15'];
    px(ctx, 12, -54, 96, 54, stone);
    for (let i = 0; i < 90; i++) px(ctx, 12 + Math.floor(rand() * 96), -Math.floor(rand() * 54) - 1, 2, 1, edge);
    px(ctx, 9, -56, 102, 3, BONE);
    px(ctx, 9, -53, 102, 1, '#6f675e');
    px(ctx, 12, -38, 96, 1, '#6f675e');
    sprite(ctx, ANIMA, AXIS - 19, -50, { '#': BONE });
    for (const [hx, w] of HALLS) {
      px(ctx, hx - 1, -35, w + 2, 33, '#6f675e');
      // dusk through the trees, brightest low down, where the river would be
      for (let r = 0; r < 31; r++) px(ctx, hx, -34 + r, w, 1, mix('#141c2c', '#46648c', (r / 31) ** 1.6));
      // trunks, then ferns, darker as they come nearer
      for (let i = 0; i < 5; i++) px(ctx, hx + 1 + Math.floor(rand() * (w - 2)), -34, 1, 31, '#111a26');
      for (let i = 0; i < 26; i++) {
        const fx = hx + Math.floor(rand() * w);
        const tall = 5 + rand() * 14;
        const lean = (rand() - 0.5) * 0.9;
        const c = i < 13 ? '#1d3230' : rand() < 0.6 ? '#2c4a34' : '#13221d';
        for (let k = 0; k < tall; k++) {
          const lx = fx + lean * k * (k / tall);
          if (lx >= hx && lx < hx + w) px(ctx, lx, -4 - k, 1, 1, c);
        }
      }
      for (let i = 0; i < 6; i++) px(ctx, hx + 1 + Math.floor(rand() * (w - 2)), -5 - Math.floor(rand() * 6), 1, 1, '#d8543c');
      px(ctx, hx + 13, -34, 1, 31, '#6f675e');
      px(ctx, hx, -22, w, 1, '#6f675e');
    }
    // Λ
    for (let i = 0; i < 36; i++) {
      const half = Math.round(i * 0.33);
      px(ctx, AXIS - half, -36 + i, half * 2 + 1, 1, deep);
      px(ctx, AXIS - half - 3, -36 + i, 3, 1, BONE);
      px(ctx, AXIS + half + 1, -36 + i, 3, 1, BONE);
    }
    px(ctx, AXIS - 2, -38, 5, 2, BONE);
    px(ctx, AXIS - 18, -2, 37, 2, '#8d857b');
    // the candle's sill
    px(ctx, 20, -23, 5, 1, BONE);
  },
  live(ctx, x, y, t, { near, look, hop, company }) {
    // the light at the end of the forest, through the door
    for (let i = 5; i < 34; i++) {
      const half = Math.round(i * 0.33);
      px(ctx, x + AXIS - half, y - 36 + i, half * 2 + 1, 1, mix('#121a2a', '#a9ccff', (i / 34) ** 2 * (0.4 + near * 0.6)));
    }
    glow(ctx, x + AXIS, y - 8, 34, '#8fb8ff', 0.1 + near * 0.14);

    // rain, a long way back
    ctx.globalAlpha = 0.16;
    HALLS.forEach(([hx, w], k) => {
      for (let i = 0; i < 4; i++) {
        const fall = (t * (0.35 + (i % 3) * 0.07) + i * 0.31 + k * 0.17) % 1;
        px(ctx, x + hx + ((i * 11 + k * 5 + 3) % w), y - 34 + fall * 22, 1, 7, '#c9dcff');
      }
    });
    ctx.globalAlpha = 1;

    px(ctx, x + 22, y - 27, 1, 4, '#efe6d6');
    px(ctx, x + 22, y - 29, 1, 2, mix('#ffb45e', '#fff0c2', 0.5 + 0.3 * Math.sin(t * 1.7)));
    glow(ctx, x + 22, y - 28, 13, '#ffb45e', 0.3);

    // whoever lives here: about their own business, until there's someone to meet
    const home = 89 + Math.sin(t * 0.23) * 9 + Math.sin(t * 0.61) * 2;
    // to the door, then out onto the step beside you
    const out = Math.min(1, Math.max(0, near * 2 - 0.9));
    const lx = home + (AXIS - home) * Math.min(1, near * 2.2) + out * 15;
    const inside = HALLS.some(([hx, w]) => lx > hx + 1 && lx < hx + w - 2) || out > 0 || Math.abs(lx - AXIS) < 7;
    if (inside) {
      const ly = y - 9 + out * 2 - Math.sin(t * 1.4) - Math.sin(hop * Math.PI) * 9;
      glow(ctx, x + lx, ly, 15, '#ffe2b0', 0.4 + near * 0.15);
      px(ctx, x + lx - 1, ly - 2, 3, 5, '#fff3d6');
      px(ctx, x + lx - 2, ly - 1, 5, 3, '#fff3d6');
      if (out > 0) {
        // looking at you
        const eye = Math.round(x + lx) - 1 + Math.round(Math.max(-1, Math.min(0.4, look * 2 - 1)));
        px(ctx, eye, ly - 1, 1, 1, '#6b4a2a');
        px(ctx, eye + 2, ly - 1, 1, 1, '#6b4a2a');
      }
    }

    // the tree. Light climbs it from the roots, and starts again
    const pulse = ((t * 0.16) % 1) * 95 - 20;
    const top = y - 57;
    const lit = (d: number) => Math.max(0, 1 - Math.abs(d - pulse) / 14);
    let leaf = 0;
    climb(BRANCHES, x + AXIS, top, 0, 0, 34 + near * 36, Math.sin(t * 0.35) * 0.012, 3, (tx, ty, d, depth, tip) => {
      // on the lattice, as theirs is
      const gx = x + AXIS + Math.round((tx - x - AXIS) / 2) * 2;
      const gy = top + Math.round((ty - top) / 2) * 2;
      if (!tip) {
        const size = depth > 4 ? 3 : depth > 2 ? 2 : 1;
        px(ctx, gx - (size > 2 ? 1 : 0), gy, size, size, mix(mix('#4a3a2c', AMBER, 0.35 + near * 0.45 + depth * 0.03), '#ffe9c4', lit(d) * 0.6));
        return;
      }
      const open = Math.min(1, Math.max(0, company * 2 - (leaf % 9) / 9));
      if (open > 0.1) {
        const c = leaf % 7 === 3 ? '#e0604a' : leaf % 3 ? MOSS : '#a5cf8a';
        const s = open > 0.6 ? 3 : 2;
        px(ctx, gx - 1, gy - 1, s, s, c);
        if (open > 0.6) px(ctx, gx + 2, gy + 1, 2, 2, mix(MOSS, '#1d3220', 0.35));
      }
      leaf++;
    });
    glow(ctx, x + AXIS, y - 86, 46, company > 0.3 ? MOSS : AMBER, 0.05 + near * 0.07 + company * 0.05);
  },
  under(ctx, x, y, t, { near }) {
    const pulse = ((t * 0.16) % 1) * 95 - 20;
    climb(ROOTS, x + AXIS, y, Math.PI, 0, 30 + near * 40, 0, 1, (tx, ty, d, depth) => {
      ctx.globalAlpha = (0.3 + near * 0.35) * (0.35 + depth * 0.11) * Math.max(0, 1 - d / 74);
      // the same light, on its way up to the door
      px(ctx, tx, ty, depth > 4 ? 2 : 1, 1, mix(AMBER, '#ffe9c4', Math.max(0, 1 - Math.abs(-d * 0.3 - pulse) / 9)));
    });
    ctx.globalAlpha = 1;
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
    live(ctx, x, y, _t, { near }) {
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
export const HOUSES: Record<string, House> = { obedience, celeste, synestheizure, anima };
