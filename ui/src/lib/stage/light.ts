import { context2d, layer, newCanvas } from './canvas';

export type Rgb = [number, number, number] | number[];
export const WHITE: Rgb = [255, 255, 255];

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

const COARSE = 48;
const BRIGHTER = 2;

/* A picture in the light that another one of the same spot has: only its bright and dark parts change, not what is in it */
export function relit(picture: HTMLImageElement, light: HTMLCanvasElement): HTMLCanvasElement {
  const [W, H] = [picture.naturalWidth, picture.naturalHeight];
  const [w, h] = [COARSE, Math.round((COARSE * H) / W)];
  const bright = (from: CanvasImageSource) => {
    const [, g] = layer(w, h);
    g.imageSmoothingQuality = 'high';
    g.filter = 'blur(2px)';
    g.drawImage(from, 0, 0, w, h);
    const d = g.getImageData(0, 0, w, h).data;
    return Array.from({ length: w * h }, (_, i) => d[i * 4]! + d[i * 4 + 1]! + d[i * 4 + 2]! + 1);
  };
  const [is, wanted] = [bright(picture), bright(light)];
  const gain = is.map((v, i) => Math.min(BRIGHTER, wanted[i]! / v));
  const [out, g] = layer(W, H);
  g.drawImage(picture, 0, 0);
  const all = g.getImageData(0, 0, W, H);
  for (let y = 0; y < H; y++) {
    const v = Math.max(0, Math.min(h - 1.001, ((y + 0.5) / H) * h - 0.5));
    const [r, b] = [Math.floor(v), v % 1];
    for (let x = 0; x < W; x++) {
      const u = Math.max(0, Math.min(w - 1.001, ((x + 0.5) / W) * w - 0.5));
      const [c, a] = [Math.floor(u), u % 1];
      const i = r * w + c;
      const k = (gain[i]! * (1 - a) + gain[i + 1]! * a) * (1 - b) + (gain[i + w]! * (1 - a) + gain[i + w + 1]! * a) * b;
      const at = (y * W + x) * 4;
      for (let q = at; q < at + 3; q++) all.data[q] = all.data[q]! * k;
    }
  }
  g.putImageData(all, 0, 0);
  return out;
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
