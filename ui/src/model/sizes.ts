export const megapixels = (model: string): number[] => (model === 'pimage' ? [1, 1.5, 2, 3, 4] : [1, 1.5, 2]);

export function sizeAt([w, h]: [number, number], mp: number): [number, number] {
  if (mp === 1) return [w, h];
  const k = Math.sqrt((mp * 1e6) / (w * h));
  return [Math.round((w * k) / 32) * 32, Math.round((h * k) / 32) * 32];
}
