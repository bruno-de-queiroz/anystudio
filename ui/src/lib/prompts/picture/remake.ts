/*
 * A new description or height changes how an asset looks, so its main picture and then every view
 * are made again from the forms of this file. And the pictures a face sheet starts from.
 */
import { assetById, type Project } from '../../../model/project';
import type { Asset, State, View } from '../../../model/types';
import { VIEWS } from './asset';
import { viewOf } from './from-model';
import type { MakeInput, MakePicture } from './types';

type AssetKind = MakeInput['t'];

function find(p: Project, assetId: string, stateId?: string): { asset: Asset; state: State } {
  const asset = assetById(p, assetId);
  const state = asset?.states.find((s) => s.id === (stateId ?? asset.states[0]!.id));
  if (!asset || !state) throw new Error(`No state ${stateId} of asset ${assetId}`);
  return { asset, state };
}

/** A character from before Lifelike was made with the model of the film, and gets the best one for people now. */
function madeWith(t: AssetKind, view: View, mp: number): Pick<MakeInput, 'pm' | 'mp'> {
  const made = view.made;
  if (t === 'Character' && !(made && 'real' in made)) return { mp };
  return { pm: made?.pm, mp: made?.mp || 1 };
}

const canRemake = (t: AssetKind, v: View): boolean => !!(v.made || v.say || VIEWS[t].some(([n]) => n === v.n));

/** The forms that make a state again. In the views '@main' stands for the new main picture. */
export function remakeForms(p: Project, assetId: string, stateId?: string): { main: MakeInput; views: { id: string; form: MakeInput }[] } {
  const { asset, state } = find(p, assetId, stateId);
  const t = asset.t as AssetKind;
  const [first, ...others] = state.views;
  if (!first) throw new Error(`${asset.n} has no picture`);
  const tall = state.tall ?? asset.tall;
  const wide = state.wide ?? asset.wide;
  const wear = t === 'Prop' ? '' : (state.wear ?? '').trim();
  const base = {
    t,
    n: asset.n,
    cm: tall ? Math.round(tall * 100) : 0,
    w: wide ? Math.round(wide * 1000) / 10 : 0,
    kg: (state.kg ?? asset.kg) || 0,
    look: state.look || asset.look || '',
    how: asset.how || '',
    wear,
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

/**
 * The photograph a character was made from, also through later versions. Its face is far bigger than
 * in a sheet, so face close-ups start from it.
 */
function photoOf(state: State): string {
  const versions = (state.vers ?? []).map((v) => v.views[0]);
  let made = state.views[0]?.made;
  for (let n = 0; made && n < 30; n++) {
    const picture = made.pics?.[0];
    if (!picture || picture.use?.trim()) return '';
    const older = versions.find((v) => v?.i === picture.i);
    if (!older) return /\/sheet(-\d+)?\.\w+$/.test(picture.i) ? '' : picture.i;
    made = older.made;
  }
  return '';
}

/** The references a new view starts from: the main picture, or for face close-ups the photograph and its clothes. */
export function startPictures(p: Project, assetId: string, multi: MakeInput['multi'], stateId?: string): MakePicture[] {
  const { asset, state } = find(p, assetId, stateId);
  const main = state.views[0]?.i ?? '';
  const photo = asset.t === 'Character' && multi === 'face' && photoOf(state);
  return photo ? [{ i: photo, use: '' }, { i: main, use: 'the clothes' }] : [{ i: main, use: '' }];
}
