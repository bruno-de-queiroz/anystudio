/** What the editor starts with: the earlier recipe of a view, or what a new one is made from. */
import type { GenerateModel, GenerateValues } from '../../../components';
import { isSeed, newSeed, type AssetType, type Layout, type Project, type View } from '../../../model';
import { sizeForm } from '../sizes';

export interface Target {
  asset?: string;
  state?: string;
  view?: string;
}

export interface Pic {
  i: string;
  use: string;
}

/** What format 1 and the picture node write beside the fields of a recipe. */
type Made = NonNullable<View['made']> & { real?: boolean; forms?: string; faces?: boolean; loras?: GenerateValues['loras'] };

export function find(p: Project, t: Target) {
  const asset = p.assets.find((a) => a.id === t.asset);
  const state = asset?.states.find((s) => s.id === t.state) ?? asset?.states[0];
  const index = state?.views.findIndex((v) => v.id === t.view) ?? -1;
  const view = state?.views[index];
  /** The view is, or will be, the main one of its state. */
  const main = view ? index === 0 : !state?.views.length;
  return { asset, state, view, index, main };
}

export function startFields(p: Project, t: Target) {
  const { asset, state, view } = find(p, t);
  return {
    n: '',
    size: sizeForm({}),
    look: '',
    how: '',
    wear: asset ? '' : (state?.wear ?? ''),
    label: view?.n ?? '',
    say: view?.say ?? '',
    forms: (view?.made as Made | undefined)?.forms ?? '',
    sheet: false,
  };
}
export type Fields = ReturnType<typeof startFields>;

export function startPics(p: Project, t: Target): Pic[] {
  const { asset, state, view } = find(p, t);
  const made = view?.made?.pics;
  if (made) return made.map((x) => ({ ...x }));
  // a new view starts from the picture that shows who or what it is
  const from = view ?? state?.views[0] ?? asset?.states[0]!.views[0];
  return from ? [{ i: from.i, use: '' }] : [];
}

export const multiOf = (layout: Layout): View['multi'] => (layout === 'turntable' ? 'body' : layout === 'grid' ? 'face' : '');
export const layoutOf = (multi: View['multi']): Layout => (multi === 'body' ? 'turntable' : multi === 'face' ? 'grid' : 'single');

export function startKnobs(p: Project, t: Target, type: AssetType, models: GenerateModel[]): GenerateValues {
  const { view, main } = find(p, t);
  const made = view?.made as Made | undefined;
  const film = p.film as { pm?: string; mp?: number; loras?: GenerateValues['loras'] };
  const wanted = [made?.pm, type === 'Character' ? 'qwen' : type === 'Prop' ? 'pimage' : undefined, film.pm];
  const model = wanted.find((id) => models.some((m) => m.id === id)) ?? models[0]!.id;
  // a first picture is a sheet: a turnaround of a person, a grid of a thing
  const layout = view ? layoutOf(view.multi) : main && type === 'Character' ? 'turntable' : main && type === 'Prop' ? 'grid' : 'single';
  const big = (model === 'pimage' && type === 'Prop') || layout !== 'single' || (type === 'Character' && main);
  return {
    model,
    mp: made?.mp ?? (view ? 1 : big ? 2 : type === 'Background' ? Number(film.mp) || 1 : 1),
    seed: made?.seed !== undefined && isSeed(made.seed) ? made.seed : newSeed(),
    layout,
    lifelike: made?.real ?? type !== 'Background',
    faces: made?.faces ?? true,
    control: 1,
    loras: { ...film.loras, ...made?.loras },
  };
}
