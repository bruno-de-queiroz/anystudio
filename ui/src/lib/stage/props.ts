import type { Lens } from '../poses';
import type { Resources } from './resources';
import { seenFrom } from './seen';
import type { Stander, StageFigure } from './types';

export interface PropCut {
  c: HTMLCanvasElement;
  flip: boolean;
  top?: number | false;
}

function sideCut(L: HTMLCanvasElement[], p: StageFigure, lens: Lens): PropCut {
  const d = seenFrom(lens.eye, p);
  const n = Math.abs(d);
  return L.length < 3 ? { c: L[0]!, flip: false } : { c: L[n < 50 ? 0 : n < 130 ? 1 : 2]!, flip: n >= 50 && n < 130 && d > 0 };
}

export function propCut(res: Resources, a: Stander, p: StageFigure, lens: Lens): PropCut | null {
  const one = (url: string | undefined) => (url ? res.cutOuts(url)?.[0] : undefined);
  const own = a.picture ? res.cutOuts(a.picture, a.sheet) : null;
  const d = seenFrom(lens.eye, p);
  const n = Math.abs(d);
  const e = lens.eye;
  const up = (Math.atan2(e[1] - (p.y || 0), Math.hypot(e[0] - p.x, e[2] - p.z)) * 180) / Math.PI;
  const top = up > 55 && one(a.views?.above);
  const c = top || (n >= 130 && one(a.views?.back)) || (n >= 50 && n < 130 && one(a.views?.side));
  if (c) return { c, flip: !top && n >= 50 && n < 130 && d > 0, top: !!top && !!own?.length && own[0]!.width / own[0]!.height };
  if (!own?.length) return null;
  return up > 55 && a.sheet && own[3] ? { c: own[3], flip: false, top: own[0]!.width / own[0]!.height } : sideCut(own, p, lens);
}
