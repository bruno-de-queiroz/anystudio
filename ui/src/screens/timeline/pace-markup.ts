/**
 * The SVG of a scene's pacing curve as text. The editor writes it straight into the page while a point is dragged,
 * so a drag draws nothing through React. Only numbers and fixed words go into it.
 */
import { curveEndLabels, curveSamplePoints, handleTip, MAX_DOUBLINGS, type Curve } from '../../lib/flow';

export const PACE_H = 160;
const PAD = 9;

/** A point in pixels: x along the width, y from the middle line by doublings. */
export const pxX = (w: number, x: number) => x * w;
export const pxY = (y: number) => PACE_H / 2 - (y / MAX_DOUBLINGS) * (PACE_H / 2 - PAD);

/** The edges between frames as fractions of the scene, from the frame lengths. */
export function edgesOf(lengths: number[]): number[] {
  const total = lengths.reduce((a, b) => a + b, 0) || 1;
  let at = 0;
  return lengths.slice(0, -1).map((d) => (at += d) / total);
}

export function paceMarkup(curve: Curve, w: number, lengths: number[], sel: number | null): string {
  const X = (x: number) => pxX(w, x).toFixed(1);
  const Y = (y: number) => pxY(y).toFixed(1);
  const line = curveSamplePoints(curve).map((q) => `${X(q.x)},${Y(q.y)}`).join(' ');
  const [quick, long] = curveEndLabels('pace');
  const edges = edgesOf(lengths).map((x, i) => {
    const px = X(x);
    return `<line x1="${px}" x2="${px}" y1="0" y2="${PACE_H}" class="tw:stroke-line"/>` +
      `<rect x="${Number(px) - 6}" y="0" width="12" height="${PACE_H}" fill="transparent" data-b="${i}" class="tw:cursor-ew-resize"/>`;
  });
  const handles = sel === null || !curve[sel] ? '' : (['a', 'b'] as const).map((k) => {
    const q = curve[sel]!;
    const tip = handleTip(q, k);
    if (!tip) return '';
    return `<line x1="${X(q.x)}" y1="${Y(q.y)}" x2="${X(tip.x)}" y2="${Y(tip.y)}" class="tw:stroke-dim"/>` +
      `<rect x="${Number(X(tip.x)) - 4}" y="${Number(Y(tip.y)) - 4}" width="8" height="8" rx="1.5" class="tw:fill-dim" data-h="${sel}${k}"/>`;
  }).join('');
  const points = curve.map((q, i) => {
    const inner = i > 0 && i < curve.length - 1;
    const cx = Math.min(Math.max(pxX(w, q.x), 7), w - 7).toFixed(1);
    const cy = Y(q.y);
    const label = `Point ${i + 1}`;
    const value = `aria-valuemin="-2" aria-valuemax="2" aria-valuenow="${q.y.toFixed(2)}"`;
    return `<circle cx="${cx}" cy="${cy}" r="13" fill="transparent" data-p="${i}" class="tw:cursor-grab"/>` +
      `<circle cx="${cx}" cy="${cy}" r="7" data-p="${i}" tabindex="0" role="slider" aria-label="${label}" ${value} class="${i === sel ? 'tw:fill-ink' : 'tw:fill-acc'} tw:stroke-acc"${inner ? '' : ' data-fixed=""'}/>`;
  }).join('');
  return (
    `<rect width="${w}" height="${PACE_H}" rx="6" class="tw:fill-field" data-line=""/>` +
    `<line x1="0" x2="${w}" y1="${Y(0)}" y2="${Y(0)}" class="tw:stroke-line"/>` +
    `<text x="8" y="14" class="tw:fill-dim tw:text-xs">${quick}</text>` +
    `<text x="8" y="${PACE_H - 6}" class="tw:fill-dim tw:text-xs">${long}</text>` +
    edges.join('') +
    `<polygon points="0,${Y(0)} ${line} ${w},${Y(0)}" class="tw:fill-acc/15"/>` +
    `<polyline points="${line}" fill="none" class="tw:stroke-acc" stroke-width="2"/>` +
    handles + points
  );
}
