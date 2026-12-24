/** Picture sizes, as app.js works them out. */

/** P-Image stays clean up to four megapixels; the others draw ghost outlines above two. */
export const megapixels = (model: string): number[] => (model === 'pimage' ? [1, 1.5, 2, 3, 4] : [1, 1.5, 2]);

/** A format scaled to this many megapixels, in steps of 32. One keeps the format's own size. */
export function sizeAt([w, h]: [number, number], mp: number): [number, number] {
  if (mp === 1) return [w, h];
  const k = Math.sqrt((mp * 1e6) / (w * h));
  return [Math.round((w * k) / 32) * 32, Math.round((h * k) / 32) * 32];
}
