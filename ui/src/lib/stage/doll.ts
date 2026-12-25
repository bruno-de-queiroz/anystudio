import type { Lens } from '../poses';
import { context2d, layer, newCanvas } from './canvas';
import type { Capsule } from './figures';

export type DollView = 'front' | 'side' | 'back';

type Box = [x0: number, y0: number, x1: number, y1: number]; // of a cutout, from 0 to 1

const HEAD: Box = [0, 0, 1, 0.17];
const FACE: Box = [0.4, 0.08, 0.6, 0.13];
const TRUNK: Box = [0.22, 0.17, 0.78, 0.52];
const HIPS: Box = [0.25, 0.44, 0.75, 0.54];

/* the piece of a standing person for each limb of bodyLimbs that is drawn */
function pieces(view: DollView): Record<number, Box> {
  const side = view === 'side';
  const both = (y0: number, y1: number, out: number, inner: number): [right: Box, left: Box] => {
    if (side) return [[0.33, y0, 0.67, y1], [0.33, y0, 0.67, y1]];
    const [near, far]: [Box, Box] = [[out, y0, inner, y1], [1 - inner, y0, 1 - out, y1]];
    return view === 'back' ? [far, near] : [near, far];
  };
  const upper = both(0.22, 0.36, 0, 0.24);
  const lower = both(0.36, 0.48, 0, 0.2);
  const thighs = both(0.52, 0.73, 0.2, 0.5);
  const shins = both(0.73, 0.94, 0.2, 0.5);
  const feet = both(0.94, 0.99, 0.2, 0.5);
  return {
    0: TRUNK, 3: FACE, 7: [0.25, 0.18, 0.75, 0.24], 8: HIPS,
    11: upper[0], 12: lower[0], 13: FACE, 14: upper[1], 15: lower[1], 16: FACE,
    17: thighs[0], 18: shins[0], 19: thighs[1], 20: shins[1], 23: feet[0], 24: feet[1],
  };
}

function meanOf(cut: HTMLCanvasElement, [x0, y0, x1, y1]: Box): string {
  const g = context2d(newCanvas(8, 8), { willReadFrequently: true });
  g.drawImage(cut, x0 * cut.width, y0 * cut.height, (x1 - x0) * cut.width, (y1 - y0) * cut.height, 0, 0, 8, 8);
  const d = g.getImageData(0, 0, 8, 8).data;
  const sum = [0, 0, 0, 0];
  for (let i = 0; i < d.length; i += 4) {
    const a = d[i + 3]!;
    for (let c = 0; c < 3; c++) sum[c]! += d[i + c]! * a;
    sum[3]! += a;
  }
  return `rgb(${sum.slice(0, 3).map((v) => Math.round(v / (sum[3] || 1))).join()})`;
}

/* The body in the look of the person. What is on the map ends up in the picture, so it may only show what belongs there */
export function drawDoll(g: CanvasRenderingContext2D, lens: Lens, body: Capsule[], cut: HTMLCanvasElement, view: DollView, W: number, H: number): void {
  const part = pieces(view);
  const head = body[4]!;
  const parts = body
    .map(([a, b, r], i) => ({ a: lens.toScreen(a), b: lens.toScreen(b), r, i }))
    .filter(({ a, b, i }) => a[2] > 0.15 && b[2] > 0.15 && (i === 4 || part[i]))
    .sort((p, q) => q.a[2] + q.b[2] - p.a[2] - p.b[2]);
  for (const { a, b, r, i } of parts) {
    const width = (4 * r * lens.scale) / (a[2] + b[2]);
    const along = Math.atan2(b[1] - a[1], b[0] - a[0]);
    if (i === 4) {
      const [x0, y0, x1, y1] = HEAD;
      const [w, h] = [(x1 - x0) * cut.width, (y1 - y0) * cut.height];
      const high = (width * 1.5 * head[2]) / r;
      g.save();
      g.translate(a[0], a[1]);
      g.rotate(along + Math.PI / 2);
      g.drawImage(cut, x0 * cut.width, y0 * cut.height, w, h, (-high * w) / h / 2, -high * 0.55, (high * w) / h, high);
      g.restore();
      continue;
    }
    const box = part[i]!;
    const [v, x] = layer(W, H);
    x.lineCap = 'round';
    x.lineWidth = width;
    x.strokeStyle = meanOf(cut, box);
    x.beginPath();
    x.moveTo(a[0], a[1]);
    x.lineTo(b[0] + 0.01, b[1]);
    x.stroke();
    const [from, to] = i === 0 ? [b, a] : [a, b]; // the trunk goes up, its picture goes down
    const long = Math.hypot(b[0] - a[0], b[1] - a[1]) + width;
    x.globalCompositeOperation = 'source-atop';
    x.translate((a[0] + b[0]) / 2, (a[1] + b[1]) / 2);
    x.rotate(Math.atan2(to[1] - from[1], to[0] - from[0]) - Math.PI / 2);
    x.drawImage(cut, box[0] * cut.width, box[1] * cut.height, (box[2] - box[0]) * cut.width, (box[3] - box[1]) * cut.height, -width / 2, -long / 2, width, long);
    g.drawImage(v, 0, 0);
  }
}
