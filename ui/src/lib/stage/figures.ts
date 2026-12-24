/* The grey figures and their place in the picture */
import { bodyLimbs, type Lens, type Vec3 } from '../poses';
import { limbColour } from './colours';
import type { StageFigure } from './types';

export type Capsule = [from: Vec3, to: Vec3, radius: number, colour: string];

export function bodyOf(p: StageFigure, order: number): Capsule[] {
  return bodyLimbs(p).map((l) => [l.from, l.to, l.radius, limbColour(order, l.shade)]);
}

/* drawn into a view of w x h that shows the whole picture of W x H */
export function drawBody(g: CanvasRenderingContext2D, lens: Lens, body: Capsule[], W: number, H: number, w = W, h = H): void {
  const sx = w / W;
  const sy = h / H;
  body
    .map(([a, b, r, c]) => [lens.toScreen(a), lens.toScreen(b), r, c] as const)
    .filter(([a, b]) => a[2] > 0.15 && b[2] > 0.15)
    .sort((a, b) => b[0][2] + b[1][2] - a[0][2] - a[1][2])
    .forEach(([a, b, r, c]) => {
      g.strokeStyle = c;
      g.lineCap = 'round';
      g.lineWidth = ((2 * r * lens.scale) / ((a[2] + b[2]) / 2)) * sx;
      g.beginPath();
      g.moveTo(a[0] * sx, a[1] * sy);
      g.lineTo(b[0] * sx + 0.01, b[1] * sy);
      g.stroke();
    });
  g.lineWidth = 1;
}
