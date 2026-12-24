/* Where everybody stands in the view, and one of them drawn alone */
import { gripsOf, lensOf, type Grip } from '../poses';
import { layer } from './canvas';
import { PLAIN_PROP } from './colours';
import { bodyOf, drawBody, type Capsule } from './figures';
import { lit, smaller, WHITE, type Rgb } from './light';
import { propCut, type PropCut } from './props';
import type { Resources } from './resources';
import type { Stander, StageFigure, StageScene } from './types';

export interface Spot {
  a: Stander;
  p: StageFigure;
  order: number; // among those who are placed: sets the colour
  body?: Capsule[]; // a character
  cut?: PropCut | null; // a prop
  z: number; // depth
  x: number;
  y: number;
  w: number;
  h: number;
}

/** Those of the cast who stand in the place, in the order of the cast. */
export const placed = (scene: StageScene): Stander[] => scene.cast.filter((a) => scene.who[a.name]);

/* from far to near */
export function spotsOf(scene: StageScene, res: Resources, W: number, H: number): Spot[] {
  const lens = lensOf(scene.camera, W, H);
  return placed(scene)
    .map((a, n): Spot => {
      const p = scene.who[a.name]!;
      const b = lens.toScreen([p.x, p.y || 0, p.z]);
      if (a.kind === 'Character') {
        const body = bodyOf(p, n);
        const Q = body
          .flatMap(([from, to, r]) => [[lens.toScreen(from), r] as const, [lens.toScreen(to), r] as const])
          .filter(([q]) => q[2] > 0.15);
        if (!Q.length) return { a, p, order: n, z: 0, x: 0, y: 0, w: 0, h: 0 };
        const edge = (i: 0 | 1, s: number) => Q.map(([q, r]) => q[i] + (s * r * lens.scale) / q[2]);
        const x = Math.min(...edge(0, -1));
        const y = Math.min(...edge(1, -1));
        const z = Q.reduce((s, [q]) => s + q[2], 0) / Q.length;
        return { a, p, order: n, body, z, x, y, w: Math.max(...edge(0, 1)) - x, h: Math.max(...edge(1, 1)) - y };
      }
      const t = lens.toScreen([p.x, (p.y || 0) + p.h, p.z]);
      const cut = propCut(res, a, p, lens);
      const h = b[1] - t[1];
      const w = cut ? (h * cut.c.width) / cut.c.height : h * 0.3;
      /* from above the true width counts, not the height that is hardly seen */
      if (cut?.top) {
        const wide = (p.h * cut.top * lens.scale) / b[2];
        const high = (wide * cut.c.height) / cut.c.width;
        return { a, p, order: n, cut, z: b[2], x: b[0] - wide / 2, y: b[1] - high / 2, w: wide, h: high };
      }
      return { a, p, order: n, cut, z: b[2], x: b[0] - w / 2, y: t[1], w, h };
    })
    .filter((q) => q.z > 0.3 && q.h > 2)
    .sort((a, b) => b.z - a.z);
}

/** The nearest one under a point of the view. */
export function spotAt(spots: Spot[], x: number, y: number): Spot | undefined {
  return [...spots].reverse().find((q) => x > q.x - 3 && x < q.x + q.w + 3 && y > q.y && y < q.y + q.h);
}

/* one of them alone on nothing. What seems to be in front of them hides them */
export function drawOne(q: Spot, scene: StageScene, res: Resources, W: number, H: number, tone: Rgb = WHITE): HTMLCanvasElement {
  const [y, k] = layer(W, H);
  if (q.body) drawBody(k, lensOf(scene.camera, W, H), q.body, W, H);
  else if (q.cut) {
    k.translate(q.x + (q.cut.flip ? q.w : 0), q.y);
    k.scale(q.cut.flip ? -1 : 1, 1);
    k.imageSmoothingQuality = 'high';
    k.drawImage(lit(smaller(q.cut.c, q.h), tone), 0, 0, q.w, q.h);
    k.setTransform(1, 0, 0, 1, 0, 0);
  } else {
    k.fillStyle = PLAIN_PROP;
    k.fillRect(q.x, q.y, q.w, q.h);
  }
  if (q.z > 0.8 && scene.place) {
    const [m, g] = layer(W, H);
    if (res.drawMesh(g, scene.place, scene.camera, W, H, { before: q.z - 0.1 })) {
      k.globalCompositeOperation = 'destination-out';
      k.drawImage(m, 0, 0, W, H, 0, 0, W, H);
    }
  }
  return y;
}

/** What can be dragged on the chosen person. */
export function gripsIn(scene: StageScene, selected: string, W: number, H: number): Grip[] {
  const character = scene.cast.some((a) => a.name === selected && a.kind === 'Character');
  return gripsOf(scene.who[selected], character, scene.camera, W, H);
}
