/**
 * main.ts — /neighbors, on foot.
 *
 * The page arrives as a plain list of links. This lays each link over its
 * house, so they stay real links (hover, middle click, Tab, screen readers),
 * and puts the street behind them. If anything here fails, the list is still
 * the page.
 */

import { company } from './company';
import { makeCanvas } from './pixels';
import { ROAD, Street, type NeighborEntry } from './street';

function start(): void {
  const data = document.getElementById('neighbors-data');
  const list = document.getElementById('street');
  const view = document.getElementById('view');
  if (!data || !list || !(view instanceof HTMLCanvasElement)) return;
  const neighbors = JSON.parse(data.textContent ?? '[]') as NeighborEntry[];
  const items = [...list.children].filter((li): li is HTMLElement => li instanceof HTMLElement);
  const screen = view.getContext('2d', { alpha: false });
  if (!screen || items.length !== neighbors.length + 1) return;

  const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const street = new Street(neighbors, still);
  let small = makeCanvas(1, 1);
  let scale = 1;

  const fit = (): void => {
    const [w, h] = [innerWidth, innerHeight];
    scale = Math.min(6, Math.max(1, Math.floor(Math.min(h / 190, w / 170))));
    small = makeCanvas(Math.ceil(w / scale), Math.ceil(h / scale));
    view.width = small.canvas.width * scale;
    view.height = small.canvas.height * scale;
    view.style.width = `${view.width}px`;
    view.style.height = `${view.height}px`;
    street.resize(small.canvas.width, small.canvas.height);
  };

  const place = (): void => {
    const at = street.at();
    items.forEach((li, i) => {
      const [x, y, w, h] = street.box(i);
      li.style.transform = `translate(${Math.round(x * scale)}px, ${Math.round(y * scale)}px)`;
      li.style.width = `${w * scale}px`;
      li.style.setProperty('--h', `${h * scale}px`);
      li.classList.toggle('at', i === at);
    });
  };

  const frame = (dt: number): void => {
    street.update(dt);
    street.draw(small.ctx);
    screen.imageSmoothingEnabled = false;
    screen.drawImage(small.canvas, 0, 0, view.width, view.height);
    place();
  };

  const others = company(street);
  const hop = (): void => {
    street.hop();
    others.hopped();
  };

  // ---- walking ----
  const held = new Set<number>();
  const go = (): void => {
    const dir = [...held].pop();
    if (dir) street.walkTo(street.x + dir * 40);
  };
  const DIR: Record<string, number> = { ArrowLeft: -1, a: -1, A: -1, ArrowRight: 1, d: 1, D: 1 };
  addEventListener('keydown', (e) => {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    const dir = DIR[e.key];
    if (dir) {
      held.delete(dir);
      held.add(dir);
      e.preventDefault();
    } else if (e.key === ' ') {
      if (!e.repeat) hop();
      e.preventDefault();
    } else if (e.key === 'ArrowUp' || (e.key === 'Enter' && document.activeElement === document.body)) {
      items[street.at()]?.querySelector('a')?.click();
      e.preventDefault();
    }
  });
  addEventListener('keyup', (e) => {
    const dir = DIR[e.key];
    if (dir && held.delete(dir) && !held.size) street.stop();
  });
  addEventListener('blur', () => {
    if (held.size) street.stop();
    held.clear();
  });
  view.addEventListener('pointerdown', (e) => {
    // tap yourself to hop; anywhere else, to go there
    const feet = small.canvas.height - ROAD + 4;
    const [px, py] = [e.clientX / scale, e.clientY / scale];
    if (Math.abs(px - street.viewX) < 9 && py > feet - 24 && py < feet + 6) {
      hop();
      return;
    }
    street.walkToward(px);
    view.setPointerCapture(e.pointerId);
  });
  view.addEventListener('pointermove', (e) => {
    if (view.hasPointerCapture(e.pointerId)) street.walkToward(e.clientX / scale);
  });
  addEventListener('wheel', (e) => street.walkTo(street.x + (e.deltaY + e.deltaX) * 0.35), { passive: true });
  items.forEach((li, i) => {
    li.querySelector('a')?.addEventListener('focus', (e) => {
      // Tab walks you there; a click is already on its way out
      if ((e.target as HTMLElement).matches(':focus-visible')) street.walkTo(street.doorOf(i));
      list.scrollLeft = 0;
    });
  });

  // ---- the loop: 30 a second, and none while nobody's looking ----
  let last = 0;
  let raf = 0;
  const loop = (now: number): void => {
    raf = requestAnimationFrame(loop);
    if (now - last < 31) return;
    const dt = Math.min(0.1, (now - last) / 1000);
    last = now;
    go();
    frame(dt);
    others.tell(now);
  };
  document.addEventListener('visibilitychange', () => {
    cancelAnimationFrame(raf);
    if (!document.hidden) raf = requestAnimationFrame(loop);
  });
  addEventListener('resize', fit);

  fit();
  frame(0);
  document.documentElement.classList.add('walking');
  raf = requestAnimationFrame(loop);
  // out of the house and off to the first one along
  if (neighbors.length) setTimeout(() => !held.size && !street.moving && street.walkTo(street.doorOf(1) - 30 + (Math.random() - 0.5) * 28), still ? 0 : 900);
}

try {
  start();
} catch (e) {
  document.documentElement.classList.remove('walking');
  console.error('neighbors: no street, only the list', e);
}
