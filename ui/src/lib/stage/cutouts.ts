/* The pieces of a sheet as pictures of their own, with a soft edge */
import { context2d, layer, newCanvas } from './canvas';
import { cutPixels, pickPieces } from './cutPixels';

const MAX_WIDTH = 1400;

export function cutOuts(picture: HTMLImageElement, row: boolean): HTMLCanvasElement[] {
  const k = Math.min(1, MAX_WIDTH / picture.naturalWidth);
  const W = Math.round(picture.naturalWidth * k);
  const H = Math.round(picture.naturalHeight * k);
  const g = context2d(newCanvas(W, H), { willReadFrequently: true });
  g.drawImage(picture, 0, 0, W, H);
  const D = g.getImageData(0, 0, W, H);
  const { lab, L: all } = cutPixels(D.data, W, H, ...(row ? ([0.12, 0.1] as const) : ([] as const)));
  return pickPieces(all, H, row).map((b) => {
    const w = b.x1 - b.x0 + 1;
    const h = b.y1 - b.y0 + 1;
    const q = new ImageData(w, h);
    for (let y = 0; y < h; y++)
      for (let x = 0; x < w; x++) {
        const s = (y + b.y0) * W + x + b.x0;
        const t = (y * w + x) * 4;
        let n = 0;
        for (let a = -1; a < 2; a++) for (let c = -1; c < 2; c++) if (lab[s + a * W + c] === b.n) n++;
        for (let c = 0; c < 3; c++) q.data[t + c] = D.data[s * 4 + c]!;
        q.data[t + 3] = lab[s] === b.n ? n * 28 : 0;
      }
    const [o, x] = layer(w, h);
    x.putImageData(q, 0, 0);
    return o;
  });
}
