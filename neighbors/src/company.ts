/**
 * company.ts — the others on the street (/ws/neighbors, aethera/api/street.py).
 *
 * We say where we're going when that changes, and walk everyone else to
 * wherever they said. With no socket the street is just quiet.
 */

import { Walker, type Street } from './street';

type Seen = [id: number, x: number, to: number | null, tint: number];
interface News {
  you?: number;
  all?: Seen[];
  moved?: Seen[];
  hops?: number[];
  left?: number[];
}

const EVERY = 200; // ms between steps we report

export interface Company {
  tell(now: number): void;
  hopped(): void;
}

export function company(street: Street): Company {
  let ws: WebSocket | null = null;
  let you = -1;
  let said = '';
  let last = 0;
  let hop = false;
  let backoff = 2000;
  let timer = 0;

  const see = ([id, x, to, tint]: Seen): void => {
    if (id === you) return;
    let w = street.others.get(id);
    if (!w) {
      w = new Walker(tint + 1); // 0 is you, on your own screen
      w.x = x;
      street.others.set(id, w);
    }
    // a little out: let them walk it. a lot: they were somewhere else
    if (Math.abs(w.x - x) > 40) w.x = x;
    w.target = to ?? x;
  };

  const hear = (raw: string): void => {
    let news: News;
    try {
      news = JSON.parse(raw) as News;
    } catch {
      return;
    }
    if (news.you !== undefined) {
      you = news.you;
      street.others.clear();
    }
    news.all?.forEach(see);
    news.moved?.forEach(see);
    news.hops?.forEach((id) => {
      const w = street.others.get(id);
      if (w) w.hop = 1;
    });
    news.left?.forEach((id) => street.others.delete(id));
  };

  const open = (): void => {
    clearTimeout(timer);
    if (ws || document.hidden) return;
    const sock = new WebSocket(`${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}/ws/neighbors`);
    ws = sock;
    sock.onopen = () => {
      backoff = 2000;
      said = '';
    };
    sock.onmessage = (e) => hear(String(e.data));
    sock.onclose = (e) => {
      if (ws !== sock) return;
      ws = null;
      street.others.clear();
      // 4003: the street is full. Ask again, but not soon
      timer = window.setTimeout(open, e.code === 4003 ? 60_000 : backoff);
      backoff = Math.min(backoff * 2, 60_000);
    };
  };
  const close = (): void => {
    clearTimeout(timer);
    const sock = ws;
    ws = null;
    sock?.close();
    street.others.clear();
  };
  document.addEventListener('visibilitychange', () => (document.hidden ? close() : open()));
  addEventListener('pagehide', close);
  addEventListener('pageshow', open);
  open();

  return {
    hopped: () => {
      hop = true;
    },
    tell: (now) => {
      if (ws?.readyState !== WebSocket.OPEN || now - last < EVERY) return;
      const to = street.target === null ? null : Math.round(street.target);
      const x = Math.round(street.x);
      // walking on to the same place is not news
      const state = to === null ? `at ${x}` : `to ${to}`;
      if (state === said && !hop) return;
      ws.send(JSON.stringify(hop ? { x, to, hop: true } : { x, to }));
      said = state;
      hop = false;
      last = now;
    },
  };
}
