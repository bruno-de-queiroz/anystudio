import type { GenerateModel, GenerateValues } from '../../../components';
import { isSeed, newSeed, type AssetType, type Layout, type Project, type View } from '../../../model';
import { cameraOf } from '../../../lib/prompts/asset-form';
import type { FloorRoom } from '../../../lib/rooms';
import type { ViewDraft } from '../../../make';
import { sizeForm } from '../sizes';
import type { Pose } from './Studio';

export interface Target {
  asset?: string;
  state?: string;
  view?: string;
}

export type Pic = ViewDraft['pics'][number];

export const planOf = (pics: Pic[]): Pic | undefined => pics.find((p) => p.as === 'plan');

export function keptRoom(p: Project, t: Target) {
  let room = find(p, t).view?.made?.room as FloorRoom | undefined;
  return {
    get: () => room,
    set: (next: FloorRoom | undefined) => {
      room = next;
    },
  };
}
export type KeptRoom = ReturnType<typeof keptRoom>;

export function find(p: Project, t: Target) {
  const asset = p.assets.find((a) => a.id === t.asset);
  const state = asset?.states.find((s) => s.id === t.state) ?? asset?.states[0];
  const index = state?.views.findIndex((v) => v.id === t.view) ?? -1;
  const view = state?.views[index];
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
    forms: view?.made?.forms ?? '',
    sheet: false,
  };
}
export type Fields = ReturnType<typeof startFields>;

export function startPics(p: Project, t: Target): Pic[] {
  const { asset, state, view } = find(p, t);
  const made = view?.made?.pics;
  if (made) return made.map((x) => ({ ...x }));
  const from = view ?? state?.views[0] ?? asset?.states[0]!.views[0];
  return from ? [{ i: from.i, use: '' }] : [];
}

export function startPose(p: Project, t: Target): Pose | undefined {
  return cameraOf(find(p, t).view) as Pose | undefined;
}

export const multiOf = (layout: Layout): View['multi'] => (layout === 'turntable' ? 'body' : layout === 'grid' ? 'face' : '');
export const layoutOf = (multi: View['multi']): Layout => (multi === 'body' ? 'turntable' : multi === 'face' ? 'grid' : 'single');

export function startKnobs(p: Project, t: Target, type: AssetType, models: GenerateModel[]): GenerateValues {
  const { view, main } = find(p, t);
  const made = view?.made;
  const film = p.film as { pm?: string; mp?: number; loras?: GenerateValues['loras'] };
  const wanted = [made?.pm, type === 'Character' ? 'qwen' : type === 'Prop' ? 'pimage' : undefined, film.pm];
  const model = wanted.find((id) => models.some((m) => m.id === id)) ?? models[0]!.id;
  const layout = view ? (made?.layout ?? layoutOf(view.multi)) : main && type === 'Character' ? 'turntable' : main && type === 'Prop' ? 'grid' : 'single';
  const big = (model === 'pimage' && type === 'Prop') || layout !== 'single' || (type === 'Character' && main);
  return {
    model,
    mp: made?.mp ?? (view ? 1 : big ? 2 : type === 'Background' ? Number(film.mp) || 1 : 1),
    seed: made?.seed !== undefined && isSeed(made.seed) ? made.seed : newSeed(),
    layout,
    lifelike: made?.real ?? type !== 'Background',
    faces: made?.faces ?? true,
    control: made?.control ?? 1,
    loras: { ...film.loras, ...made?.loras },
  };
}
