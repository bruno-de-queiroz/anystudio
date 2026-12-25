import type { Lens, Vec3 } from '../poses';
import { context2d, layer, newCanvas } from './canvas';
import type { Capsule } from './figures';

export type DollView = 'front' | 'side' | 'back';

type Box = [x0: number, y0: number, x1: number, y1: number]; // of a cutout, from 0 to 1

export const HEAD: Box = [0, 0, 1, 0.17];
const COLLAR: Box = [0.32, 0.17, 0.68, 0.23];
const FACE: Box = [0.4, 0.08, 0.6, 0.13];
const TRUNK: Box = [0.22, 0.17, 0.78, 0.6];
const PLAIN = [3, 7, 8, 13, 16]; // neck, shoulders, hips and hands: only their colour, a stretched picture looks like a seam
const UNDER = [7, 8]; // shoulders and hips only fill gaps, over the clothes they are patches
const SLIM: Record<number, number> = { 7: 0.55, 11: 0.8, 14: 0.8 }; // the figure of the 3D view has round shoulders, wider than a person's
const HIPS: Box = [0.3, 0.52, 0.7, 0.58];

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
    0: TRUNK, 3: COLLAR, 7: [0.25, 0.24, 0.42, 0.32], 8: HIPS,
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

/* a piece of the cutout, each row as wide as the limb: what is empty beside a sleeve would become a flat edge */
function fullRows(cut: HTMLCanvasElement, [x0, y0, x1, y1]: Box): HTMLCanvasElement {
  const [left, top, w, h] = [x0 * cut.width, y0 * cut.height, (x1 - x0) * cut.width, (y1 - y0) * cut.height].map(Math.round) as Box;
  const [v, g] = layer(w, h);
  const d = context2d(cut).getImageData(left, top, w, h).data;
  for (let y = 0; y < h; y++) {
    let from = 0;
    let to = w;
    while (from < w && d[4 * (y * w + from) + 3]! < 250) from++;
    while (to > from && d[4 * (y * w + to - 1) + 3]! < 250) to--;
    if (to > from) g.drawImage(cut, left + from, top + y, to - from, 1, 0, y, w, 1);
  }
  return v;
}

/* a limb with a soft shadow on what is behind it, or a sleeve before a coat of the same colour can't be seen */
function lay(g: CanvasRenderingContext2D, limb: HTMLCanvasElement, width: number): void {
  g.save();
  g.globalCompositeOperation = 'source-atop';
  g.shadowColor = 'rgba(0,0,0,.7)';
  g.shadowBlur = width * 0.35;
  g.drawImage(limb, 0, 0);
  g.restore();
  g.drawImage(limb, 0, 0);
}

function handEnd(elbow: Vec3, wrist: Vec3, tall: number): Vec3 {
  const d = wrist.map((v, i) => v - elbow[i]!);
  const n = Math.hypot(...d) || 1;
  return wrist.map((v, i) => v + (d[i]! / n) * 0.055 * tall) as Vec3;
}

/* The body in the look of the person. Whatever it shows ends up in the picture. Gives how much of the face is seen, from 0 to 1 */
export function drawDoll(g: CanvasRenderingContext2D, lens: Lens, body: Capsule[], cut: HTMLCanvasElement, view: DollView, tall: number, W: number, H: number): number {
  const part = pieces(view);
  const [face, shown] = layer(W, H);
  let at: [number, number, number] | null = null;
  const parts = body
    .map(([a, b, r], i) => {
      const [elbow] = body[i - 1] ?? [a];
      if (i === 13 || i === 16) return { a: lens.toScreen(a), b: lens.toScreen(handEnd(elbow, a, tall)), r: 0.026 * tall, i };
      return { a: lens.toScreen(a), b: lens.toScreen(b), r: r * (SLIM[i] ?? 1), i };
    })
    .filter(({ a, b, i }) => a[2] > 0.15 && b[2] > 0.15 && (i === 4 || part[i]))
    .sort((p, q) => Number(UNDER.includes(q.i)) - Number(UNDER.includes(p.i)) || q.a[2] + q.b[2] - p.a[2] - p.b[2]);
  for (const { a, b, r, i } of parts) {
    const width = (4 * r * lens.scale) / (a[2] + b[2]);
    const along = Math.atan2(b[1] - a[1], b[0] - a[0]);
    if (i === 4) {
      const k = (tall * lens.scale) / a[2] / cut.height;
      const high = HEAD[3] * cut.height * k;
      shown.save();
      shown.translate(a[0], a[1]);
      shown.rotate(along + Math.PI / 2);
      for (const [x0, y0, x1, y1] of [HEAD, COLLAR]) {
        const [w, h] = [(x1 - x0) * cut.width, (y1 - y0) * cut.height];
        shown.drawImage(cut, x0 * cut.width, y0 * cut.height, w, h, (-w * k) / 2, y0 * cut.height * k - high * 0.55, w * k, h * k);
      }
      shown.restore();
      g.drawImage(face, 0, 0);
      at = [a[0], a[1], high * 0.25];
      shown.globalCompositeOperation = 'destination-out';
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
    if (at) shown.drawImage(v, 0, 0);
    if (PLAIN.includes(i)) {
      lay(g, v, width);
      continue;
    }
    const [from, to] = i === 0 ? [b, a] : [a, b]; // the trunk goes up, its picture goes down
    const long = Math.hypot(b[0] - a[0], b[1] - a[1]) + width;
    x.globalCompositeOperation = 'source-atop';
    x.translate((a[0] + b[0]) / 2, (a[1] + b[1]) / 2);
    x.rotate(Math.atan2(to[1] - from[1], to[0] - from[0]) - Math.PI / 2);
    x.drawImage(fullRows(cut, box), -width / 2, -long / 2, width, long);
    lay(g, v, width);
  }
  if (!at) return 0;
  const [x, y, r] = at.map(Math.round) as typeof at;
  const d = shown.getImageData(x - r, y - r, 2 * r + 1, 2 * r + 1).data;
  let n = 0;
  for (let i = 3; i < d.length; i += 4) if (d[i]! > 127) n++;
  return (4 * n) / d.length;
}
