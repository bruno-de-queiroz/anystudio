/* Picture sizes, as app.js works them out. */

/** P-Image stays clean up to four megapixels; the others draw ghost outlines above two. */
export const megapixels = (model: string): number[] => (model === 'pimage' ? [1, 1.5, 2, 3, 4] : [1, 1.5, 2]);

/** A format scaled to this many megapixels, in steps of 32. One keeps the format's own size. */
export function sizeAt([w, h]: [number, number], mp: number): [number, number] {
  if (mp === 1) return [w, h];
  const k = Math.sqrt((mp * 1e6) / (w * h));
  return [Math.round((w * k) / 32) * 32, Math.round((h * k) / 32) * 32];
}

/** The film's format: its name and the size H3 works at. */
export const FORMATS: Record<string, [name: string, width: number, height: number]> = {
  '16:9': ['Widescreen', 1344, 768],
  '1.85:1': ['Cinema', 1376, 736],
  '2.39:1': ['Scope', 1568, 672],
  '4:3': ['Classic', 1024, 768],
  '1:1': ['Square', 768, 768],
  '4:5': ['Portrait', 768, 960],
  '9:16': ['Vertical', 768, 1344],
};

export const formatSize = (format: unknown): [number, number] => {
  const [, w, h] = FORMATS[format as string] ?? FORMATS['16:9']!;
  return [w, h];
};
