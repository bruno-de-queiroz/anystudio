import type { DollView } from './doll';

export interface SheetCut<T> {
  picture: T;
  view: DollView;
  flip: boolean;
}

/* three views: front, side, back. Six: front, turned left, side, back, other side, turned right. The first side looks to the left */
export function sheetCut<T>(cuts: T[], view: DollView, left: boolean): SheetCut<T> | undefined {
  if (!cuts.length) return undefined;
  if (cuts.length < 3) return { picture: cuts[0]!, view: 'front', flip: false };
  const six = cuts.length === 6;
  if (view === 'front') return { picture: cuts[0]!, view, flip: false };
  if (view === 'back') return { picture: cuts[six ? 3 : 2]!, view, flip: false };
  return { picture: cuts[six ? (left ? 2 : 4) : 1]!, view, flip: !six && !left };
}
