import { MIN_FRAME_TENTHS, PACE_SAMPLES, SHARE_SAMPLES, TENTHS_PER_SECOND } from './constants';
import { curveFn } from './curve';
import { sumSeconds } from './math';
import type { Curve, Frame } from './types';

/* how much of the pacing curve each frame covers, before the length is known. A high curve makes a frame shorter, so its weight is lower */
export function frameWeights(frames: readonly Frame[], p: Curve | undefined): number[] {
  const v = curveFn(p);
  const total = sumSeconds(frames);
  const weights: number[] = [];
  let start = 0;
  for (const f of frames) {
    const n = Math.max(4, Math.round((PACE_SAMPLES * f.dur) / total));
    let s = 0;
    for (let k = 0; k < n; k++) s += v((start + ((k + 0.5) / n) * f.dur) / total);
    weights.push((s / n) * f.dur / total);
    start += +f.dur;
  }
  return weights;
}

/* where each frame ends on the curve's own time line, from 0 to 1 */
function cumulativeAreas(v: (x: number) => number): number[] {
  const areas = [0];
  for (let k = 0; k < SHARE_SAMPLES; k++) areas.push(areas[k] + v((k + 0.5) / SHARE_SAMPLES));
  return areas;
}

/* the frame edges in 0..1, placed so each frame gets its weight of the curve's area */
function frameEdges(w: number[], v: (x: number) => number): number[] {
  const areas = cumulativeAreas(v);
  const N = SHARE_SAMPLES;
  const total = w.reduce((a, b) => a + b, 0);
  const edges = [0];
  let sum = 0;
  let k = 0;
  for (const q of w) {
    sum += q;
    const goal = Math.min(1, sum / total) * areas[N];
    while (k < N - 1 && areas[k + 1] < goal) k++;
    edges.push((k + (goal - areas[k]) / (areas[k + 1] - areas[k])) / N);
  }
  return edges;
}

/* share the scene's length out in whole tenths of a second, at least half a second each, adding up to exactly len */
export function shareLength(w: number[], p: Curve | undefined, len: number): number[] {
  if (!w.length) return [];
  const edges = frameEdges(w, curveFn(p));
  const n = w.length;
  const tenths = Math.max(n * MIN_FRAME_TENTHS, Math.round(len * TENTHS_PER_SECOND));
  const raw = w.map((_, i) => (edges[i + 1] - edges[i]) * tenths);
  const d = raw.map((x) => Math.max(MIN_FRAME_TENTHS, Math.floor(x)));
  let left = tenths - d.reduce((a, b) => a + b, 0);
  /* the frames that lost most when rounded down get the spare tenths first */
  const order = raw.map((_, i) => i).sort((i, j) => raw[j] - d[j] - (raw[i] - d[i]));
  for (let i = 0; left > 0; i++, left--) d[order[i % n]]++;
  /* too many tenths: take them from the longest frame, one at a time */
  while (left < 0) {
    const i = d.indexOf(Math.max(...d));
    d[i]--;
    left++;
  }
  return d.map((x) => x / TENTHS_PER_SECOND);
}
