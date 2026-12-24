/* Cut-outs: what stands on the plain background of a sheet, from left to right. The background is what can be
   walked to from the border without crossing an edge. Pure work on the pixels */
export interface Piece {
  n: number; // its number in lab
  a: number; // pixels
  x0: number;
  x1: number;
  y0: number;
  y1: number;
}

export interface CutPixels {
  lab: Int32Array;
  L: Piece[];
}

/* small: a piece must be at least this part of the largest; low: and this part of the height */
export function cutPixels(d: Uint8ClampedArray, W: number, H: number, small = 0.35, low = 0.25): CutPixels {
  const N = W * H;
  const B: number[][] = [[], [], []];
  for (let x = 0; x < W; x += 3) for (const y of [1, H - 2]) for (let k = 0; k < 3; k++) B[k]!.push(d[(y * W + x) * 4 + k]!);
  const bg = B.map((l) => l.sort((a, b) => a - b)[l.length >> 1]!);
  const off = (i: number) => Math.max(...[0, 1, 2].map((k) => Math.abs(d[i * 4 + k]! - bg[k]!)));
  const tint = (i: number) => {
    const m = (d[i * 4]! + d[i * 4 + 1]! + d[i * 4 + 2]!) / 3;
    const n = (bg[0]! + bg[1]! + bg[2]!) / 3;
    return Math.max(...[0, 1, 2].map((k) => Math.abs(d[i * 4 + k]! - m - bg[k]! + n)));
  };
  const far = (i: number, j: number) => Math.max(...[0, 1, 2].map((k) => Math.abs(d[i * 4 + k]! - d[j * 4 + k]!)));
  const out = new Uint8Array(N);
  const st: number[] = [];
  const near = (i: number) =>
    [i % W ? i - 1 : -1, i % W < W - 1 ? i + 1 : -1, i - W, i + W < N ? i + W : -1].filter((j) => j >= 0);
  const walk = () => {
    while (st.length) {
      const i = st.pop()!;
      for (const j of near(i))
        if (!out[j] && off(j) < 70 && tint(j) < 10 && far(i, j) < 7) {
          out[j] = 1;
          st.push(j);
        }
    }
  };
  for (let i = 0; i < N; i++)
    if ((i % W === 0 || i % W === W - 1 || i < W || i >= N - W) && off(i) < 40 && tint(i) < 10) {
      out[i] = 1;
      st.push(i);
    }
  walk();
  /* gaps between legs and arms */
  for (let i = 0; i < N; i++)
    if (!out[i] && off(i) < 9 && tint(i) < 4) {
      const x = i % W;
      const y = (i / W) | 0;
      let all = x > 3 && y > 3 && x < W - 4 && y < H - 4;
      for (let v = -3; v < 4 && all; v += 3) for (let u = -3; u < 4; u += 3) if (off(i + v * W + u) > 9) all = false;
      if (all) {
        out[i] = 1;
        st.push(i);
        walk();
      }
    }
  const lab = new Int32Array(N);
  const L: Piece[] = [];
  for (let s = 0; s < N; s++)
    if (!out[s] && !lab[s]) {
      const n = L.length + 1;
      const b: Piece = { n, a: 0, x0: W, x1: 0, y0: H, y1: 0 };
      lab[s] = n;
      const q = [s];
      while (q.length) {
        const i = q.pop()!;
        const x = i % W;
        const y = (i / W) | 0;
        b.a++;
        b.x0 = Math.min(b.x0, x);
        b.x1 = Math.max(b.x1, x);
        b.y0 = Math.min(b.y0, y);
        b.y1 = Math.max(b.y1, y);
        for (const j of near(i))
          if (!out[j] && !lab[j]) {
            lab[j] = n;
            q.push(j);
          }
      }
      L.push(b);
    }
  const most = Math.max(0, ...L.map((b) => b.a));
  return {
    lab,
    L: most < N * 0.01 || most > N * 0.85 ? [] : L.filter((b) => b.a > most * small && b.y1 - b.y0 > H * low).sort((a, b) => a.x0 - b.x0),
  };
}

/* Which pieces of a sheet the camera view uses, in the order it needs them. row: a prop sheet, whose upper row shows its sides */
export function pickPieces(all: Piece[], H: number, row: boolean): Piece[] {
  const upper = all.filter((b) => b.y0 + b.y1 < H);
  const L =
    row && upper.length
      ? upper.filter((b) => !upper.some((o) => o.a > b.a && Math.min(o.x1, b.x1) - Math.max(o.x0, b.x0) > 0.5 * (b.x1 - b.x0)))
      : all.slice();
  /* six views can stand in two rows */
  if (!row && L.length === 6) {
    const y = (b: Piece) => (b.y0 + b.y1) / 2;
    const Y = L.map(y);
    const lo = Math.min(...Y);
    const hi = Math.max(...Y);
    if (hi - lo > H * 0.3) L.sort((a, b) => Number(y(a) > (lo + hi) / 2) - Number(y(b) > (lo + hi) / 2) || a.x0 - b.x0);
  }
  /* a sheet of six views turns step by step. The camera view needs its front, its side that looks to the right, and its back */
  return !row && L.length === 6 ? [L[0]!, L[4]!, L[3]!] : L;
}
