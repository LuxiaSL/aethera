/**
 * neighbors — the street from /neighbors, walking itself (../neighbors/src):
 * door to door down the row, a while at each, then home again.
 */

import { makeCanvas } from '../../../neighbors/src/pixels';
import { Street } from '../../../neighbors/src/street';
import type { Site } from '../data';
import { H, MONO, Screen, W, type ScreenEnv } from './screen';

const LINGER = 7; // seconds at each door

export class NeighborsScreen extends Screen {
  private readonly street: Street;
  private readonly small = makeCanvas(W / 2, H / 2);
  private stop = 0;
  private wait = 2;

  constructor(site: Site, env: ScreenEnv) {
    super(site, env);
    this.fps = 15;
    this.idleFps = 6;
    this.street = new Street(env.dir.neighbors);
    this.street.resize(W / 2, H / 2);
  }

  protected draw(_t: number, dt: number): void {
    const { street, ctx } = this;
    const step = Math.min(dt, 0.25);
    if (!street.moving && (this.wait -= step) <= 0) {
      this.stop = (this.stop + 1) % street.count;
      street.walkTo(street.doorOf(this.stop));
      this.wait = LINGER;
    }
    this.settled = !street.moving;
    street.update(step);
    street.draw(this.small.ctx);
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(this.small.canvas, 0, 0, W, H);

    const at = street.at();
    const who = this.env.dir.neighbors[at - 1];
    if (at < 0) return;
    ctx.textAlign = 'center';
    ctx.fillStyle = who?.color ?? '#ffb000';
    ctx.font = `36px "VT323", ${MONO}`;
    ctx.fillText(who?.name ?? 'æthera', W / 2, H - 58, W - 40);
    if (who) {
      ctx.fillStyle = '#b9b4c4';
      ctx.font = `24px "VT323", ${MONO}`;
      ctx.fillText(who.host, W / 2, H - 32, W - 40);
    }
    ctx.textAlign = 'left';
  }
}
