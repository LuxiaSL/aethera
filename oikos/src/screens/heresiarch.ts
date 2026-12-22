/**
 * heresiarch — the attract mode of a roguelike JRPG.
 *
 * Not a picture of it: these are heresiarch's own sprites, from the atlas its
 * build ships at /heresiarch/sprites/ (same origin, through the proxy in
 * front of æthera). Each episode is one zone: a small room drawn in that
 * zone's tiles with the client's own rules (walls by an 8-neighbour mask,
 * frames anchored bottom-centre), the party walking in from the entry
 * stairs, a pack of slimes bobbing. The leader bumps the pack (a first
 * strike), the tube flashes white, and it cuts to the battle: the zone's own
 * backdrop, the slimes facing you. Then the next zone, round all eight.
 *
 * The game itself is a Python engine in wasm; nothing of it runs here. If the
 * atlas can't load, the screen is a title card.
 */

import type { Site } from '../data';
import { H, MONO, Screen, W, type ScreenEnv } from './screen';

const TILE = 16;
const S = 2; // art pixels → screen pixels: 16×12 tiles fill the tube exactly
const ARRIVE = 1.5; // the room, before anyone moves
const STEP = 0.4; // seconds per tile walked
const FLASH = 0.35;
const BATTLE = 4.5; // the cutaway, before it fades
const FADE = 0.6;

interface Frame { sheet: string; x: number; y: number; w: number; h: number; ax?: number; ay?: number }
interface Atlas { sheets: Record<string, string>; frames: Record<string, Frame> }

/** The zones, in order, with the slimes they field (only slimes have battle art). */
const ZONES: { theme: string; name: string; pack: string[] }[] = [
  { theme: 'shrine_path', name: 'SHRINE ENTRANCE', pack: ['fodder_slime', 'fodder_slime'] },
  { theme: 'mossy_path', name: 'MOSSY PATH', pack: ['swime', 'slime', 'mystic_slime'] },
  { theme: 'bamboo_thicket', name: 'BAMBOO THICKET', pack: ['chunky_slime', 'swime'] },
  { theme: 'spirit_clearing', name: 'SPIRIT CLEARING', pack: ['mystic_slime', 'toxic_slime'] },
  { theme: 'torii_descent', name: 'TORII DESCENT', pack: ['swime', 'chunky_slime', 'swime'] },
  { theme: 'inner_sanctum', name: 'INNER SANCTUM', pack: ['toxic_slime', 'mystic_slime', 'slime'] },
  { theme: 'giga_slime_lair', name: 'GIGA SLIME LAIR', pack: ['omega_slime'] },
  { theme: 'the_pit', name: 'THE PIT', pack: ['chunky_slime', 'toxic_slime', 'swime'] },
];

const PARTY = ['onmyoji', 'einherjar', 'martyr'];

/**
 * One room, 16×12. '<' is where the party comes in, '>' the way down, 'P'
 * the pack it walks into, 'p' a second pack that only bobs. The hero walks
 * the row of '<' straight to 'P'.
 */
const ROOM = [
  '################',
  '################',
  '##...........###',
  '##...........###',
  '##...........###',
  '##<......P.......',
  '##...........###',
  '##.........p.###',
  '##...........>##',
  '##...........###',
  '################',
  '################',
].map((r) => r.slice(0, 16));
const WALK = new Set(['.', '<', '>', 'P', 'p']);

function cell(x: number, y: number): string {
  return ROOM[y]?.[x] ?? '#';
}
function walk(x: number, y: number): boolean {
  return WALK.has(cell(x, y));
}
function find(ch: string): [number, number] {
  for (let y = 0; y < ROOM.length; y++) {
    const x = (ROOM[y] ?? '').indexOf(ch);
    if (x >= 0) return [x, y];
  }
  return [0, 0];
}
const ENTRY = find('<');
const PACK = find('P');
const PACK2 = find('p');
/** tiles walked before the bump: from the entry to the tile beside the pack */
const STEPS = PACK[0] - 1 - ENTRY[0];
const WALK_END = ARRIVE + STEPS * STEP;
/** one zone, start to fade: no dead air between them */
const EPISODE = WALK_END + FLASH + BATTLE + FADE;

/** Same hash the client uses (int32 multiply-xor), so floors vary the same way. */
function tileHash(x: number, y: number): number {
  return ((Math.imul(x, 73856093) ^ Math.imul(y, 19349663)) >>> 0);
}

export class HeresiarchScreen extends Screen {
  private atlas: Atlas | null = null;
  private sheets: Record<string, HTMLImageElement> = {};
  private state: 'loading' | 'ready' | 'failed' = 'loading';
  private base: string;

  constructor(site: Site, env: ScreenEnv) {
    super(site, env);
    this.fps = 12;
    this.idleFps = 4;
    this.base = site.href.endsWith('/') ? site.href : `${site.href}/`;
    void this.load();
  }

  private async load(): Promise<void> {
    try {
      const res = await fetch(`${this.base}sprites/atlas.json`);
      if (!res.ok) throw new Error(`atlas ${res.status}`);
      const atlas = (await res.json()) as Atlas;
      const entries = Object.entries(atlas.sheets ?? {});
      await Promise.all(
        entries.map(
          ([name, file]) =>
            new Promise<void>((resolve, reject) => {
              const img = new Image();
              img.onload = () => {
                this.sheets[name] = img;
                resolve();
              };
              img.onerror = () => reject(new Error(`sheet ${file}`));
              img.src = `${this.base}sprites/${file}`;
            }),
        ),
      );
      this.atlas = atlas;
      this.state = 'ready';
    } catch {
      this.state = 'failed';
    }
  }

  // ---- drawing helpers (art pixels; S scales) ----

  private frame(name: string): Frame | undefined {
    return this.atlas?.frames[name];
  }

  /** The zone's own frame, falling back to the base (zone 1) frame. */
  private tframe(theme: string, name: string): Frame | undefined {
    return this.frame(`${theme}.${name}`) ?? this.frame(name);
  }

  /** Draw `f` with its anchor on art pixel (ax, ay). */
  private blit(f: Frame | undefined, ax: number, ay: number, flip = false): void {
    if (!f) return;
    const img = this.sheets[f.sheet];
    if (!img) return;
    const x = (ax - (f.ax ?? f.w / 2)) * S;
    const y = (ay - (f.ay ?? f.h)) * S;
    const ctx = this.ctx;
    if (flip) {
      ctx.save();
      ctx.translate(x + f.w * S, y);
      ctx.scale(-1, 1);
      ctx.drawImage(img, f.x, f.y, f.w, f.h, 0, 0, f.w * S, f.h * S);
      ctx.restore();
    } else {
      ctx.drawImage(img, f.x, f.y, f.w, f.h, x, y, f.w * S, f.h * S);
    }
  }

  private drawRoom(theme: string): void {
    const ctx = this.ctx;
    ctx.fillStyle = '#07070b';
    ctx.fillRect(0, 0, W, H);
    // decor this zone owns, else the base decor
    const decor = Object.keys(this.atlas?.frames ?? {})
      .filter((n) => n.startsWith(`${theme}.decor_`))
      .map((n) => n.slice(theme.length + 1));
    const decorSet = decor.length ? decor : ['decor_grass_0', 'decor_grass_1', 'decor_lantern'];
    for (let y = 0; y < ROOM.length; y++) {
      for (let x = 0; x < 16; x++) {
        const c = cell(x, y);
        const bx = x * TILE + TILE / 2;
        const by = y * TILE + TILE;
        if (c === '#') {
          const mask = (walk(x, y - 1) ? 1 : 0) | (walk(x + 1, y) ? 2 : 0) | (walk(x, y + 1) ? 4 : 0) | (walk(x - 1, y) ? 8 : 0);
          const diag = walk(x - 1, y - 1) || walk(x + 1, y - 1) || walk(x - 1, y + 1) || walk(x + 1, y + 1);
          this.blit(mask || diag ? this.tframe(theme, `wall_${mask}`) : this.tframe(theme, 'void'), bx, by);
          continue;
        }
        this.blit(this.tframe(theme, `floor_${tileHash(x, y) & 3}`), bx, by);
        if (c === '<') this.blit(this.tframe(theme, 'stairs_up'), bx, by);
        else if (c === '>') this.blit(this.tframe(theme, 'stairs_down'), bx, by);
        else if (c === '.') {
          const h = tileHash(x * 7 + 3, y * 13 + 5);
          if (h % 1000 < 55) this.blit(this.tframe(theme, decorSet[(h >>> 10) % decorSet.length] ?? ''), bx, by);
        }
      }
    }
  }

  private drawMob(id: string, tx: number, ty: number, t: number, alerted: boolean): void {
    const bounce = Math.floor(t * 2.5 + tx) % 2;
    const f = this.frame(`mob_${id}_${bounce}`) ?? this.frame(`mob_default_${bounce}`);
    const bx = tx * TILE + TILE / 2;
    const by = ty * TILE + TILE;
    this.blit(f, bx, by);
    if (alerted) this.blit(this.frame('ui_alert'), bx, by - TILE);
  }

  private drawHero(job: string, x: number, y: number, dir: string, walkF: number): void {
    const f = this.frame(`hero_${job}_${dir}_${walkF}`) ?? this.frame(`hero_default_${dir}_${walkF}`);
    this.blit(f, x * TILE + TILE / 2, y * TILE + TILE);
  }

  private caption(text: string, sub: string): void {
    const ctx = this.ctx;
    ctx.fillStyle = 'rgba(8,6,14,0.78)';
    ctx.fillRect(0, H - 34, W, 34);
    ctx.fillStyle = '#d4af37';
    ctx.font = `15px ${MONO}`;
    ctx.textAlign = 'left';
    ctx.fillText(text, 12, H - 13);
    ctx.fillStyle = '#8a8698';
    ctx.font = `12px ${MONO}`;
    ctx.textAlign = 'right';
    ctx.fillText(sub, W - 12, H - 13);
    ctx.textAlign = 'left';
  }

  private titleCard(t: number): void {
    const ctx = this.ctx;
    ctx.fillStyle = '#0d0d12';
    ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = '#d4af37';
    ctx.font = `34px ${MONO}`;
    ctx.textAlign = 'center';
    ctx.fillText('H E R E S I A R C H', W / 2, H / 2 - 10);
    ctx.fillStyle = '#8a8698';
    ctx.font = `14px ${MONO}`;
    ctx.fillText('descend · build synergy · kill god', W / 2, H / 2 + 22);
    if (Math.floor(t * 1.5) % 2 === 0) {
      ctx.fillStyle = '#e8e4d8';
      ctx.fillText(this.state === 'loading' ? 'loading…' : 'press start', W / 2, H / 2 + 70);
    }
    ctx.textAlign = 'left';
  }

  protected draw(t: number): boolean | void {
    this.settled = false;
    if (this.state !== 'ready') {
      if (this.unchanged(this.state, Math.floor(t * 1.5) % 2)) return false;
      this.titleCard(t);
      return;
    }
    this.ctx.imageSmoothingEnabled = false;
    const ep = Math.floor(t / EPISODE);
    const zone = ZONES[ep % ZONES.length] ?? ZONES[0]!;
    const local = t - ep * EPISODE;
    const walkEnd = WALK_END;

    if (local < walkEnd + FLASH) {
      // ---- the floor: walk in from the entry, the pack spots you ----
      const k = Math.max(0, Math.min(STEPS, (local - ARRIVE) / STEP));
      const hx = ENTRY[0] + k;
      const hy = ENTRY[1];
      const moving = local > ARRIVE && k < STEPS;
      const walkF = moving ? [1, 0, 2, 0][Math.floor(local / (STEP / 2)) % 4] ?? 0 : 0;
      this.drawRoom(zone.theme);
      this.drawMob(zone.pack[0] ?? 'slime', PACK[0], PACK[1], t, k > STEPS / 2);
      this.drawMob(zone.pack[zone.pack.length - 1] ?? 'slime', PACK2[0], PACK2[1], t, false);
      // followers trail the leader along the row
      for (let i = PARTY.length - 1; i >= 1; i--) {
        const fx = Math.max(ENTRY[0], hx - i);
        if (fx >= hx) continue;
        this.drawHero(PARTY[i] ?? 'default', fx, hy, 'right', moving ? walkF : 0);
      }
      this.drawHero(PARTY[0] ?? 'default', hx, hy, 'right', walkF);
      this.caption(`B${(ep % 3) + 1}F · ${zone.name}`, 'heresiarch');
      if (local > walkEnd) {
        // the bump: first strike, then the tube whites out
        const a = Math.min(1, (local - walkEnd) / FLASH);
        this.ctx.fillStyle = `rgba(255,255,255,${(a * 0.95).toFixed(3)})`;
        this.ctx.fillRect(0, 0, W, H);
      }
      return;
    }

    // ---- the cutaway: the zone's battle backdrop, the pack facing you ----
    const bt = local - walkEnd - FLASH;
    const ctx = this.ctx;
    const bg = this.frame(`bg_${zone.theme}`) ?? this.frame('bg_shrine_path');
    ctx.fillStyle = '#0d0d12';
    ctx.fillRect(0, 0, W, H);
    if (bg) {
      const img = this.sheets[bg.sheet];
      // the backdrop is 160×96: 3.2× fills the width, the HUD strip sits below
      if (img) ctx.drawImage(img, bg.x, bg.y, bg.w, bg.h, 0, 0, W, (bg.h * W) / bg.w);
    }
    const stageH = bg ? (bg.h * W) / bg.w : H * 0.8;
    const n = zone.pack.length;
    zone.pack.forEach((id, i) => {
      const f = this.frame(`battle_${id}_${Math.floor(bt * 2 + i) % 2}`) ?? this.frame('battle_default_0');
      if (!f) return;
      const img = this.sheets[f.sheet];
      if (!img) return;
      const k = 3;
      const cx = (W * (i + 1)) / (n + 1);
      const bob = Math.sin(bt * 4 + i) * 2;
      ctx.drawImage(img, f.x, f.y, f.w, f.h, cx - (f.w * k) / 2, stageH * 0.9 - f.h * k + bob, f.w * k, f.h * k);
    });
    // a whiteout fading away as the cut lands
    if (bt < 0.3) {
      ctx.fillStyle = `rgba(255,255,255,${(0.95 * (1 - bt / 0.3)).toFixed(3)})`;
      ctx.fillRect(0, 0, W, H);
    }
    ctx.fillStyle = 'rgba(8,6,14,0.9)';
    ctx.fillRect(0, stageH, W, H - stageH);
    ctx.fillStyle = '#d4af37';
    ctx.font = `16px ${MONO}`;
    ctx.fillText('⚡ You struck first!  +1 AP banked.', 16, stageH + 28);
    ctx.fillStyle = '#e8e4d8';
    ctx.font = `13px ${MONO}`;
    const opts = ['Act', 'Survive', 'Cheat'];
    const sel = Math.floor(bt * 1.2) % opts.length;
    opts.forEach((o, i) => {
      ctx.fillStyle = i === sel ? '#ffe08a' : '#8a8698';
      ctx.fillText(`${i === sel ? '▸' : ' '} ${o}`, 16 + i * 110, stageH + 54);
    });
    if (bt > BATTLE) {
      const a = Math.min(1, (bt - BATTLE) / FADE);
      ctx.fillStyle = `rgba(7,7,11,${a.toFixed(3)})`;
      ctx.fillRect(0, 0, W, H);
    }
  }
}
