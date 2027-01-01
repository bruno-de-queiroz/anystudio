import type { ViewDraft } from '../../make';
import type { GenerateValues } from '../../components/organisms';
import { assetById, diskCategory, slug, stateById, type AssetType, type Id, type Project, type View } from '../../model';
import { FRAMES_ONLY } from '../../model/knobs';
import { seedOfFilm } from '../../model/seed';
import { assetMegapixels, assetModel, factsOf, remakeForms, viewOf, type AssetFilm, type MakeInput, type ModelInfo } from './picture';

const SHEETS: Record<GenerateValues['layout'], 'body' | 'face' | ''> = { single: '', grid: 'face', turntable: 'body' };

export function isMainDraft(p: Project, assetId: Id, stateId: Id, draft: ViewDraft): boolean {
  const main = stateById(p, assetId, stateId).state.views[0];
  return !main || draft.id === main.id;
}

type Box = [number, number, number, number];

/** The names of the props that stand on this one in a photo of a scenario. */
function standingOn(p: Project, asset: Id): string[] {
  const names = p.assets.flatMap((place) =>
    place.states.flatMap((s) => {
      const taken = ((s.room as { taken?: Record<Id, Record<string, Box>> } | undefined)?.taken ?? {});
      return Object.entries(taken[asset] ?? {}).flatMap(([img, [x, y, w, h]]) =>
        Object.keys(taken).filter((id) => {
          const b = id !== asset && taken[id]![img];
          if (!b) return false;
          const [middle, foot] = [b[0] + b[2] / 2, b[1] + b[3]];
          return x < middle && middle < x + w && b[1] < y + h / 10 && y - 0.02 < foot && foot < y + h / 2;
        }),
      );
    }),
  );
  return [...new Set(names)].flatMap((id) => assetById(p, id)?.n ?? []);
}

export function formOf(p: Project, assetId: Id, stateId: Id, draft: ViewDraft): MakeInput {
  const { asset, state } = stateById(p, assetId, stateId);
  const t = asset.t as MakeInput['t'];
  const main = isMainDraft(p, assetId, stateId, draft);
  const { knobs } = draft;
  const added = main && t === 'Character' ? SHEETS[knobs.layout] : '';
  const multi = draft.multi ?? (draft.id ? undefined : added);
  return {
    ...factsOf(asset, state),
    say: draft.say || '',
    vn: draft.n,
    pics: draft.pics.map((x) => ({ ...x })),
    pm: knobs.model,
    mp: knobs.mp,
    forms: (state.views[0]?.made?.forms as string | undefined) ?? '',
    real: knobs.lifelike,
    remake: !!draft.remake,
    ...(main && t === 'Prop' && { without: standingOn(p, assetId) }),
    ...(t === 'Character' || !main ? { multi } : {}),
    ...(!main && { view: viewOf(p, assetId, stateId) }),
  };
}

export function assetFilm(p: Project, assetId: Id, models?: ModelInfo[]): AssetFilm {
  const film = p.film as { format?: string; pm?: string; mp?: number; art?: { world?: string; style?: string } };
  return {
    format: film.format ?? '16:9',
    model: film.pm === FRAMES_ONLY ? undefined : film.pm,
    placeMegapixels: film.mp,
    world: film.art?.world,
    style: assetById(p, assetId)!.ownStyle ? undefined : film.art?.style,
    hasStyleAsset: p.assets.some((a) => a.t === 'Style'),
    models,
  };
}

export function fileOfView(p: Project, assetId: Id, stateId: Id, draft: ViewDraft): { dir: string; name: string } {
  const asset = assetById(p, assetId)!;
  const { cat, dir } = asset as { cat?: string; dir?: string };
  const folder = `${diskCategory((cat || asset.t) as AssetType)}/${slug(dir || asset.n)}`;
  if (!isMainDraft(p, assetId, stateId, draft)) {
    const label = draft.n.trim() || draft.say?.trim().slice(0, 40) || 'View';
    return { dir: folder, name: `${slug(asset.n)}-${slug(label)}` };
  }
  return { dir: folder, name: asset.t === 'Character' ? 'sheet' : slug(asset.n) };
}

export function facesFor(p: Project, assetId: Id, stateId: Id, form: MakeInput, knobs: GenerateValues) {
  const { state } = stateById(p, assetId, stateId);
  const image = state.views.find((v) => v.multi === 'face')?.i || state.views[0]?.i;
  if (!knobs.faces || form.multi || form.t !== 'Character' || !form.view || !image) return [];
  return [{ name: form.n, what: 'person', image }];
}

export function cameraOf(view: View | undefined): unknown {
  const made = view?.made as { camera?: unknown; eye?: unknown } | undefined;
  return made?.camera ?? made?.eye;
}

export function draftsOf(p: Project, assetId: Id, stateId: Id): ViewDraft[] {
  const { state } = stateById(p, assetId, stateId);
  if (!state.views.length) return [];
  const { main, views } = remakeForms(p, assetId, stateId);
  const old = state.views[0]!.i;
  const film = assetFilm(p, assetId);
  const { t } = main;
  return [{ id: state.views[0]!.id, form: main }, ...views].map(({ id, form }) => {
    const view = state.views.find((v) => v.id === id)!;
    return {
      id,
      n: view.n,
      say: form.say,
      multi: form.multi,
      remake: true,
      camera: t === 'Character' ? cameraOf(view) : undefined,
      pics: form.pics.map(({ i, use, as }) => ({ i: i === '@main' ? old : i, use, ...(as && { as }) })),
      knobs: {
        model: assetModel(form, film),
        mp: form.mp ?? assetMegapixels(form, assetModel(form, film), film),
        seed: view.made?.seed ?? seedOfFilm(p.film),
        random: false,
        layout: form.multi === 'face' ? 'grid' : form.multi === 'body' ? 'turntable' : t === 'Prop' && !form.view ? (view.made?.layout ?? 'grid') : 'single',
        lifelike: form.real ?? (main.t !== 'Background'),
        faces: false,
        control: 1,
        loras: {},
      },
    };
  });
}

export function freshPics(p: Project, assetId: Id, stateId: Id, draft: ViewDraft): ViewDraft['pics'] {
  const { state } = stateById(p, assetId, stateId);
  const now = state.views[0]?.i;
  const before = state.vers?.at(-1)?.views[0]?.i;
  if (!now || isMainDraft(p, assetId, stateId, draft)) return draft.pics;
  return draft.pics.map((x) => (x.i === before ? { ...x, i: now } : x));
}
