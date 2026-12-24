/* What a clip sends as pictures and sounds: one entry for each asset, its views, and the numbered grids. */
import type { Asset, State, View } from '../../../model';
import { linksOf } from './frames';
import { wearOf } from './common';
import type { Clip, ClipProject, ClipFrame } from './types';

/** H3 takes at most this many pictures in one grid, and four views of one asset. */
export const GRID_MAX = 4;

/** The types that have more views than the main one. Light, style and the others only send their main picture. */
const MORE_VIEWS = ['Character', 'Background', 'Prop'];

/** One asset as a clip sends it. A mixed asset is in two or more states in the clip: it sends all its views. */
export interface Entry {
  asset: Asset;
  /** The state the frames link; the first state when the asset is mixed. */
  state: State;
  mixed: boolean;
}

/** A picture with the name it has in the text. */
export interface NamedFile {
  i: string;
  n: string;
}

/** A picture in a grid: its place in the numbers. */
export interface Shot extends NamedFile {
  at: number;
}

/** One picture for the model, or a numbered grid of several. */
export interface Picture {
  L: { a: Entry; v: Shot[] }[];
  f: string[];
}

export interface Sent {
  img: Picture[];
  snd: Entry[];
}

/** Every view of an asset after its main one: the other views of the default state, then those of the other states. */
export const otherViews = (asset: Asset): View[] => [
  ...(asset.states[0]?.views.slice(1) ?? []),
  ...asset.states.slice(1).flatMap((s) => s.views),
];

/** The main picture of a state, if it has one. */
export const mainOf = (state: State): View | undefined => state.views[0];

/** The state that gives the picture of an entry: its own, or the default one when the asset is mixed. */
export const entryState = (e: Entry): State => (e.mixed ? e.asset.states[0]! : e.state);

/** Props with a sheet, and characters with a body sheet, say so in the name of their main picture. */
export function sheetName(asset: Asset): string {
  const main = mainOf(asset.states[0]!);
  if (asset.t === 'Prop' && main?.made?.sheet) return 'the prop sheet';
  if (asset.t === 'Character' && main?.multi !== '') return 'the character sheet';
  return '';
}

/** The name a view has when nothing else names it: the name of the asset's main picture. */
export function firstName(asset: Asset): string {
  const main = mainOf(asset.states[0]!);
  if (main?.n) return main.n;
  if (asset.t === 'Character') return main?.multi === '' ? 'The picture' : 'Character sheet';
  if (asset.t === 'Prop' && main?.made?.sheet) return 'Prop sheet';
  return 'The picture';
}

/** Clothes say which view it is, for a character in a mixed clip. */
const wearingName = (n: string, wear: string, asset: Asset, mixed: boolean): string => {
  if (!mixed || asset.t !== 'Character' || !wear) return n;
  return `${n ? `${n}, ` : ''}wearing ${wear}`;
};

/** The entries of a clip, in the order of the frames' links. A second state of the same asset makes it mixed. */
export function entriesOf(p: ClipProject, clip: Clip): Entry[] {
  const out: Entry[] = [];
  for (const f of clip) {
    for (const r of linksOf(p, f)) {
      const at = out.findIndex((x) => x.asset.id === r.asset.id);
      if (at < 0) out.push({ asset: r.asset, state: r.state, mixed: false });
      else if (!out[at]!.mixed && out[at]!.state.id !== r.state.id)
        out[at] = { asset: r.asset, state: r.asset.states[0]!, mixed: true };
    }
  }
  return out;
}

/** The named views of an entry, the main one first, at most GRID_MAX. */
export function viewsOf(e: Entry): NamedFile[] {
  const { asset, state, mixed } = e;
  const main = mainOf(entryState(e));
  if (!main) return [];
  const isDefault = mixed || state === asset.states[0];
  const sheet = isDefault && otherCount(asset) > 0;
  const base = wearOf(asset.t, asset.states[0]!.wear);
  const mainName = main.n || (sheet ? sheetName(asset) : '');
  const others: NamedFile[] = MORE_VIEWS.includes(asset.t) ? othersOf(e) : [];
  return [{ i: main.i, n: wearingName(mainName, base, asset, mixed) }, ...others].slice(0, GRID_MAX);
}

/** The views after the main one: all of them when mixed, else those of the entry's own state. */
function othersOf(e: Entry): NamedFile[] {
  const { asset, state, mixed } = e;
  if (!mixed) return state.views.slice(1).map((v) => ({ i: v.i, n: v.n }));
  const base = wearOf(asset.t, asset.states[0]!.wear);
  const same = (asset.states[0]?.views.slice(1) ?? []).map((v) => ({ i: v.i, n: wearingName(v.n, base, asset, true) }));
  const other = asset.states
    .slice(1)
    .flatMap((s) => s.views.map((v) => ({ i: v.i, n: wearingName(v.n, wearOf(asset.t, s.wear), asset, true) })));
  return [...same, ...other];
}

/** How many views an asset has in all, besides its main one. */
export const otherCount = (asset: Asset): number => otherViews(asset).length;

/**
 * What a clip sends. Pictures go into numbered grids: each character alone, and the places and props together
 * while they fit in one grid. flat sends one picture per asset, as the keys of older clips were made.
 */
export function sentOf(p: ClipProject, clip: Clip, flat: boolean): Sent {
  const entries = entriesOf(p, clip);
  const img: Picture[] = [];
  let set: Picture | undefined;
  for (const a of entries.filter((e) => e.asset.t !== 'Sound' && mainOf(entryState(e)))) {
    const v: NamedFile[] = flat ? [{ i: mainOf(entryState(a))!.i, n: '' }] : viewsOf(a);
    const shared = !flat && (a.asset.t === 'Background' || a.asset.t === 'Prop');
    let pic = shared && set && set.f.length + v.length <= GRID_MAX ? set : undefined;
    if (!pic) {
      pic = { L: [], f: [] };
      img.push(pic);
      if (shared) set = pic;
    }
    const target = pic;
    target.L.push({ a, v: v.map((x, i) => ({ ...x, at: target.f.length + i + 1 })) });
    target.f.push(...v.map((x) => x.i));
  }
  return { img, snd: entries.filter((e) => e.asset.t === 'Sound') };
}

/** The assets of the pictures in a clip's grids, once each. */
export const pictureEntries = (s: Sent): Entry[] => s.img.flatMap((p) => p.L.map((x) => x.a));

/** The name a frame's view of a mixed asset has in the text. The first state is "the picture" or the sheet. */
export function viewNameOf(p: ClipProject, f: ClipFrame, asset: Asset): string {
  const link = linksOf(p, f).find((r) => r.asset.id === asset.id);
  const state = link?.state ?? asset.states[0]!;
  const main = mainOf(state);
  if (state === asset.states[0] || !main) return firstName(asset);
  if (main.n) return main.n;
  return `View ${otherViews(asset).findIndex((v) => v.id === main.id) + 2}`;
}

/** Whether a frame has the asset in any state. */
export const frameHas = (p: ClipProject, f: ClipFrame, assetId: string): boolean =>
  linksOf(p, f).some((r) => r.asset.id === assetId);
