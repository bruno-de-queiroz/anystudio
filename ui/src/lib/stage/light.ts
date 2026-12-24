/* The light of the place on a cut-out, so its colours do not look strange there */
import { context2d, layer, newCanvas } from './canvas';

export type Rgb = [number, number, number] | number[];
export const WHITE: Rgb = [255, 255, 255];

/* in halves: at once, a big picture made very small becomes speckles */
export function smaller(c: HTMLCanvasElement, h: number): HTMLCanvasElement {
  while (c.height > 2 * h && c.height > 8 && c.width > 8) {
    const [v, g] = layer(Math.ceil(c.width / 2), Math.ceil(c.height / 2));
    g.imageSmoothingQuality = 'high';
    g.drawImage(c, 0, 0, v.width, v.height);
    c = v;
  }
  return c;
}

export function lit(c: HTMLCanvasElement, tone: Rgb): HTMLCanvasElement {
  const [o, x] = layer(c.width, c.height);
  x.drawImage(c, 0, 0);
  x.globalCompositeOperation = 'multiply';
  x.fillStyle = `rgb(${tone})`;
  x.fillRect(0, 0, o.width, o.height);
  x.globalCompositeOperation = 'destination-in';
  x.drawImage(c, 0, 0);
  return o;
}

/* Read at each drawing, not kept: a browser may scale the first reading of a picture a little differently from later ones */
export function lightOf(picture: HTMLImageElement): Rgb {
  const g = context2d(newCanvas(16, 16));
  g.drawImage(picture, 0, 0, 16, 16);
  const d = g.getImageData(0, 0, 16, 16).data;
  const s = [0, 1, 2].map((k) => {
    let t = 1;
    for (let i = k; i < 1024; i += 4) t += d[i]!;
    return t;
  });
  const m = Math.max(...s);
  return s.map((v) => Math.round(255 * (v / m) ** 0.8));
}
