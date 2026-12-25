import type { Seen } from './seen';

export interface Pixels {
  data: Uint8ClampedArray;
  width: number;
  height: number;
}

export interface SheetCut<T> {
  picture: T;
  view: Seen['view'];
  flip: boolean;
}

/* front, side and back of a sheet, or only the front */
export function sheetCut<T>(cuts: T[], view: Seen['view'], left: boolean, sideLooksLeft: (front: T, side: T) => boolean): SheetCut<T> | undefined {
  const [front, side, back] = cuts;
  if (!front) return undefined;
  if (!side || !back || view === 'front') return { picture: front, view: 'front', flip: false };
  if (view === 'back') return { picture: back, view, flip: false };
  return { picture: side, view, flip: sideLooksLeft(front, side) !== left };
}

/* The face is on the side where the skin of the front view is found again: sheets come with the side view either way round */
export function faceLeft(front: Pixels, side: Pixels): boolean {
  const skin = [0, 0, 0, 0];
  each(front, [0.4, 0.08, 0.6, 0.13], (d, i) => {
    for (let c = 0; c < 3; c++) skin[c]! += d[i + c]!;
    skin[3]!++;
  });
  const mean = skin.slice(0, 3).map((v) => v / (skin[3] || 1));
  const face = [0, 0];
  const head = [0, 0];
  each(side, [0, 0.05, 1, 0.13], (d, i, x) => {
    head[0]! += x;
    head[1]!++;
    if (mean.every((v, c) => Math.abs(d[i + c]! - v) < 45)) {
      face[0]! += x;
      face[1]!++;
    }
  });
  return face[1]! > 0 && face[0]! / face[1]! < head[0]! / head[1]!;
}

function each({ data, width, height }: Pixels, [x0, y0, x1, y1]: [number, number, number, number], see: (d: Uint8ClampedArray, i: number, x: number) => void): void {
  for (let y = Math.floor(y0 * height); y < y1 * height; y++)
    for (let x = Math.floor(x0 * width); x < Math.floor(x1 * width); x++) {
      const i = (y * width + x) * 4;
      if (data[i + 3]! > 127) see(data, i, x);
    }
}

/* Takes the light background out of the edge, where it shows between the hair: a picture on black gets a halo from it */
export function trimEdge({ data, width: W, height: H }: Pixels): void {
  const light = (i: number) => {
    const [r, g, b] = [data[i * 4]!, data[i * 4 + 1]!, data[i * 4 + 2]!];
    return Math.min(r, g, b) > 120 && Math.max(r, g, b) - Math.min(r, g, b) < 28;
  };
  const deep = Math.round(H * 0.013);
  let edge: number[] = [];
  const gone = new Uint8Array(W * H);
  for (let i = 0; i < W * H; i++) if (data[i * 4 + 3]! < 200) gone[i] = 1;
  for (let i = 0; i < W * H; i++) {
    const x = i % W;
    if (gone[i] || x === 0 || x === W - 1 || i < W || i >= W * (H - 1)) edge.push(i);
  }
  for (let n = 0; n < deep; n++) {
    const next: number[] = [];
    for (const i of edge) {
      const x = i % W;
      for (const j of [i, x ? i - 1 : i, x < W - 1 ? i + 1 : i, i - W, i + W])
        if (j >= 0 && j < W * H && !gone[j] && light(j)) {
          gone[j] = 1;
          next.push(j);
        }
    }
    edge = next;
  }
  for (let i = 0; i < W * H; i++) if (gone[i]) data[i * 4 + 3] = 0;
}
