import type { GenerateModel, GenerateValues } from '../../../components';
import { isSeed, seedOfFilm, type AssetType, type Layout, type Project, type View } from '../../../model';
import { cameraOf } from '../../../lib/prompts/asset-form';
import { closedRoom, emptySide, type Camera } from '../../../lib/stage';
import type { ViewDraft } from '../../../make';
import { roomOf } from '../../../stage/scene';
import { sizeForm } from '../sizes';
import type { Pose } from './Studio';

export interface Target {
  asset?: string;
  state?: string;
  view?: string;
}

export type Pic = ViewDraft['pics'][number];

export function find(p: Project, t: Target) {
  const asset = p.assets.find((a) => a.id === t.asset);
  const state = asset?.states.find((s) => s.id === t.state) ?? asset?.states[0];
  const index = state?.views.findIndex((v) => v.id === t.view) ?? -1;
  const view = state?.views[index];
  const main = view ? index === 0 : !state?.views.length;
  return { asset, state, view, index, main };
}

export function startFields(p: Project, t: Target, fresh: boolean) {
  const { asset, state, view } = find(p, t);
  return {
    n: (fresh && asset?.n) || '',
    size: sizeForm((fresh && asset) || {}),
    look: (fresh && asset?.look) || '',
    how: (fresh && asset?.how) || '',
    wear: (fresh && state?.wear) || '',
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

/** The camera of a view. A new one begins where nothing shows the place yet. */
export function startPose(p: Project, t: Target): Pose | undefined {
  const { state, view, main } = find(p, t);
  const room = roomOf(state);
  if (view || main || !room || !closedRoom(room.geo)) return cameraOf(view) as Pose | undefined;
  const cams = state!.views.flatMap((v) => {
    const from = cameraOf(v) as Pose | undefined;
    return from?.i === room.i && from.cam ? [from.cam] : [];
  });
  return { cam: emptySide(room.geo.box!, room.cam as Camera, cams), i: room.i };
}

export const multiOf = (layout: Layout): View['multi'] => (layout === 'turntable' ? 'body' : layout === 'grid' ? 'face' : '');
export const layoutOf = (multi: View['multi']): Layout => (multi === 'body' ? 'turntable' : multi === 'face' ? 'grid' : 'single');

export function startKnobs(p: Project, t: Target, type: AssetType, models: GenerateModel[]): GenerateValues {
  const { view, main } = find(p, t);
  const made = view?.made;
  const film = p.film as { random?: boolean; pm?: string; mp?: number; loras?: GenerateValues['loras'] };
  const wanted = [made?.pm, type === 'Character' ? 'qwen' : type === 'Prop' ? 'pimage' : undefined, film.pm];
  const model = wanted.find((id) => models.some((m) => m.id === id)) ?? models[0]!.id;
  const layout = view ? (made?.layout ?? layoutOf(view.multi)) : main && type === 'Character' ? 'turntable' : main && type === 'Prop' ? 'grid' : 'single';
  const big = (model === 'pimage' && type === 'Prop') || layout !== 'single' || (type === 'Character' && main);
  return {
    model,
    mp: made?.mp ?? (view ? 1 : big ? 2 : type === 'Background' ? Number(film.mp) || 1 : 1),
    seed: made?.seed !== undefined && isSeed(made.seed) ? made.seed : seedOfFilm(p.film),
    random: !!film.random,
    layout,
    lifelike: made?.real ?? type !== 'Background',
    faces: made?.faces ?? true,
    control: made?.control ?? 1,
    loras: { ...film.loras, ...made?.loras },
  };
}
