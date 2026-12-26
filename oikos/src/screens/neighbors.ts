/**
 * neighbors — the street at /neighbors, a few houses at a time.
 *
 * One house per friend's site, drawn from the same pixels as the page
 * (aethera/api/neighbors.py). The lights go on in one after another, with
 * whose it is written underneath.
 */

import type { NeighborEntry, Site } from '../data';
import { H, MONO, Screen, W, rng, type ScreenEnv } from './screen';

const FACE = `"VT323", ${MONO}`;
const NIGHT = '#070816';
const PX = 6; // one house pixel
const LOT = 118; // width of a lot
const PER_VIEW = 4;
const GROUND = 250;
const DWELL = 3; // seconds each house stays lit

/** `color` over the night, as the page's color-mix does it */
function dim(color: string, k: number): string {
  const n = parseInt(color.slice(1), 16);
  const mix = (c: number, night: number) => Math.round(c * k + night * (1 - k));
  return `rgb(${mix((n >> 16) & 255, 16)}, ${mix((n >> 8) & 255, 18)}, ${mix(n & 255, 42)})`;
}

export class NeighborsScreen extends Screen {
  private stars: { x: number; y: number; a: number }[];

  constructor(site: Site, env: ScreenEnv) {
    super(site, env);
    this.fps = 4; // nothing moves between one light and the next but a few stars
    const rand = rng(88031);
    this.stars = Array.from({ length: 60 }, () => ({
      x: Math.floor(rand() * W), y: Math.floor(rand() * (GROUND - 90)), a: 0.2 + rand() * 0.6,
    }));
  }

  protected draw(t: number): boolean | void {
    const all = this.env.dir.neighbors;
    const active = all.length ? Math.floor(t / DWELL) % all.length : -1;
    const twinkle = Math.floor(t);
    if (this.unchanged(active, twinkle)) return false;

    const ctx = this.ctx;
    this.clear(NIGHT);
    this.stars.forEach((s, i) => {
      ctx.fillStyle = `rgba(255,255,255,${(i + twinkle) % 9 ? s.a : s.a * 0.3})`;
      ctx.fillRect(s.x, s.y, 2, 2);
    });

    ctx.textAlign = 'center';
    ctx.fillStyle = this.site.accent;
    ctx.font = `44px ${FACE}`;
    ctx.fillText('neighbors', W / 2, 66);

    // the road
    ctx.fillStyle = '#3a3d5c';
    ctx.fillRect(0, GROUND, W, 4);
    ctx.fillStyle = '#15172c';
    ctx.fillRect(0, GROUND + 4, W, 24);
    ctx.fillStyle = '#6d7090';
    for (let x = 8; x < W; x += 40) ctx.fillRect(x, GROUND + 14, 20, 3);

    const who = all[active];
    if (!who) {
      ctx.fillStyle = '#8a8db0';
      ctx.font = `28px ${FACE}`;
      ctx.fillText('no neighbors yet', W / 2, 330);
      ctx.textAlign = 'left';
      return;
    }

    // the last view slides back to stay full, so nobody ends up on a street alone
    const first = Math.min(Math.floor(active / PER_VIEW) * PER_VIEW, Math.max(0, all.length - PER_VIEW));
    const view = all.slice(first, first + PER_VIEW);
    const left = (W - view.length * LOT) / 2;
    view.forEach((n, i) => this.house(n, left + i * LOT + (LOT - 16 * PX) / 2, first + i === active));

    ctx.fillStyle = who.color;
    ctx.font = `34px ${FACE}`;
    ctx.fillText(who.name, W / 2, 318, W - 40);
    ctx.fillStyle = '#a5a8c8';
    ctx.font = `24px ${FACE}`;
    ctx.fillText(who.host, W / 2, 346, W - 40);
    ctx.textAlign = 'left';
  }

  private house(n: NeighborEntry, x: number, lit: boolean): void {
    const rows = this.env.dir.houses[n.house] ?? [];
    const ctx = this.ctx;
    const ink: Record<string, string> = {
      r: lit ? n.color : dim(n.color, 0.6),
      '#': dim(n.color, 0.26),
      c: dim(n.color, 0.5),
      d: NIGHT,
      w: lit ? '#ffd98a' : '#2a2c48',
    };
    const top = GROUND - rows.length * PX;
    rows.forEach((row, ry) => {
      [...row].forEach((p, rx) => {
        const c = ink[p];
        if (!c) return;
        ctx.fillStyle = c;
        ctx.fillRect(x + rx * PX, top + ry * PX, PX, PX);
      });
    });
  }
}
