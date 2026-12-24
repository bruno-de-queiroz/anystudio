import { stateById, type Project } from '../../../model/project';
import type { Asset, State, View } from '../../../model/types';
import { VIEWS } from './asset';
import { viewOf } from './from-model';
import type { MakeInput, MakePicture } from './types';

type AssetKind = MakeInput['t'];

function madeWith(t: AssetKind, view: View, mp: number): Pick<MakeInput, 'pm' | 'mp'> {
  const made = view.made;
  if (t === 'Character' && !(made && 'real' in made)) return { mp };
  return { pm: made?.pm, mp: made?.mp || 1 };
}

const canRemake = (t: AssetKind, v: View): boolean => !!(v.made || v.say || VIEWS[t].some(([n]) => n === v.n));

export function factsOf(asset: Asset, state: State) {
  const t = asset.t as AssetKind;
  const tall = state.tall ?? asset.tall;
  const wide = state.wide ?? asset.wide;
  return {
    t,
    n: asset.n,
    cm: tall ? Math.round(tall * 100) : 0,
    w: wide ? Math.round(wide * 1000) / 10 : 0,
    kg: (state.kg ?? asset.kg) || 0,
    look: state.look || asset.look || '',
    how: asset.how || '',
    wear: t === 'Prop' ? '' : (state.wear ?? '').trim(),
  };
}

export function remakeForms(p: Project, assetId: string, stateId?: string): { main: MakeInput; views: { id: string; form: MakeInput }[] } {
  const { asset, state } = stateById(p, assetId, stateId);
  const t = asset.t as AssetKind;
  const [first, ...others] = state.views;
  if (!first) throw new Error(`${asset.n} has no picture`);
  const base = {
    ...factsOf(asset, state),
    remake: true,
  };
  const picturesOf = (v: View): MakePicture[] => (v.made?.pics as MakePicture[] | undefined) ?? [{ i: first.i, use: '' }];
  const extra = (v: View) => ({ real: v.made?.real as boolean | undefined });
  const main: MakeInput = {
    ...base,
    ...extra(first),
    multi: t === 'Character' && first.multi === '' ? '' : undefined,
    say: first.say || '',
    forms: (first.made?.forms as string | undefined) || '',
    pics: picturesOf(first),
    ...madeWith(t, first, 2),
  };
  const view = viewOf(p, assetId, state.id);
  const views = others.filter((v) => canRemake(t, v)).map((v) => ({
    id: v.id,
    form: {
      ...base,
      ...extra(v),
      view,
      vn: v.n || '',
      say: v.say || VIEWS[t].find(([n]) => n === v.n)?.[1] || v.n,
      multi: v.multi,
      pics: picturesOf(v).map((x) => (x.i === first.i ? { ...x, i: '@main' } : x)),
      ...madeWith(t, v, v.multi ? 2 : 1),
    },
  }));
  return { main, views };
}
