import type { Asset, State, View } from '../../../model';
import { linksOf } from './frames';
import { wearOf } from './common';
import type { Clip, ClipProject, ClipFrame } from './types';

export const GRID_MAX = 4;

const MORE_VIEWS = ['Character', 'Background', 'Prop'];

export interface Entry {
  asset: Asset;
  state: State;
  mixed: boolean;
}

export interface NamedFile {
  i: string;
  n: string;
}

export interface Shot extends NamedFile {
  at: number;
}

export interface Picture {
  L: { a: Entry; v: Shot[] }[];
  f: string[];
}

export interface Sent {
  img: Picture[];
  snd: Entry[];
}

export const otherViews = (asset: Asset): View[] => [
  ...(asset.states[0]?.views.slice(1) ?? []),
  ...asset.states.slice(1).flatMap((s) => s.views),
];

export const mainOf = (state: State): View | undefined => state.views[0];

export const entryState = (e: Entry): State => (e.mixed ? e.asset.states[0]! : e.state);

export function sheetName(asset: Asset): string {
  const main = mainOf(asset.states[0]!);
  if (asset.t === 'Prop' && main?.made?.sheet) return 'the prop sheet';
  if (asset.t === 'Character' && main?.multi !== '') return 'the character sheet';
  return '';
}

export function firstName(asset: Asset): string {
  const main = mainOf(asset.states[0]!);
  if (main?.n) return main.n;
  if (asset.t === 'Character') return main?.multi === '' ? 'The picture' : 'Character sheet';
  if (asset.t === 'Prop' && main?.made?.sheet) return 'Prop sheet';
  return 'The picture';
}

const wearingName = (n: string, wear: string, asset: Asset, mixed: boolean): string => {
  if (!mixed || asset.t !== 'Character' || !wear) return n;
  return `${n ? `${n}, ` : ''}wearing ${wear}`;
};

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

export const otherCount = (asset: Asset): number => otherViews(asset).length;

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

export const pictureEntries = (s: Sent): Entry[] => s.img.flatMap((p) => p.L.map((x) => x.a));

export function viewNameOf(p: ClipProject, f: ClipFrame, asset: Asset): string {
  const link = linksOf(p, f).find((r) => r.asset.id === asset.id);
  const state = link?.state ?? asset.states[0]!;
  const main = mainOf(state);
  if (state === asset.states[0] || !main) return firstName(asset);
  if (main.n) return main.n;
  return `View ${otherViews(asset).findIndex((v) => v.id === main.id) + 2}`;
}

export const frameHas = (p: ClipProject, f: ClipFrame, assetId: string): boolean =>
  linksOf(p, f).some((r) => r.asset.id === assetId);
