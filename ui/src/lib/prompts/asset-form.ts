/* The form of an asset's picture, read from the project and the draft that a screen made. */
import type { ViewDraft } from '../../make';
import type { GenerateValues } from '../../components/organisms';
import { assetById, type Id, type Project } from '../../model';
import { newSeed } from '../../model/seed';
import { assetMegapixels, assetModel, remakeForms, viewOf, type AssetFilm, type MakeInput, type ModelInfo } from './picture';

const FOLDERS: Record<string, string> = { Character: 'Characters', Background: 'Backgrounds', Prop: 'Props', Style: 'Styles', Light: 'Light', Sound: 'Sounds', Map: 'Maps', Other: 'Other' };

const slug = (text: string): string => text.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'untitled';

/** What the Layout knob means for the sheet of a new character. */
const SHEETS: Record<GenerateValues['layout'], 'body' | 'face' | ''> = { single: '', grid: 'face', turntable: 'body' };

function find(p: Project, assetId: Id, stateId: Id) {
  const asset = assetById(p, assetId);
  const state = asset?.states.find((s) => s.id === stateId);
  if (!asset || !state) throw new Error(`No state ${stateId} of asset ${assetId}`);
  return { asset, state };
}

/** The first view of a state is its main picture; so is the first one a state gets. */
export function isMainDraft(p: Project, assetId: Id, stateId: Id, draft: ViewDraft): boolean {
  const main = find(p, assetId, stateId).state.views[0];
  return !main || draft.id === main.id;
}

export function formOf(p: Project, assetId: Id, stateId: Id, draft: ViewDraft): MakeInput {
  const { asset, state } = find(p, assetId, stateId);
  const t = asset.t as MakeInput['t'];
  const main = isMainDraft(p, assetId, stateId, draft);
  const tall = state.tall ?? asset.tall;
  const wide = state.wide ?? asset.wide;
  const { knobs } = draft;
  const multi = draft.multi ?? (main && t === 'Character' ? SHEETS[knobs.layout] : '');
  return {
    t,
    n: asset.n,
    cm: tall ? Math.round(tall * 100) : 0,
    w: wide ? Math.round(wide * 1000) / 10 : 0,
    kg: (state.kg ?? asset.kg) || 0,
    look: state.look || asset.look || '',
    how: asset.how || '',
    wear: t === 'Prop' ? '' : (state.wear ?? '').trim(),
    say: draft.say || '',
    vn: draft.n,
    pics: draft.pics.map((x) => ({ ...x })),
    pm: knobs.model,
    mp: knobs.mp,
    /* the other forms of a prop are kept with its main picture */
    forms: (state.views[0]?.made?.forms as string | undefined) ?? '',
    real: knobs.lifelike,
    remake: !!draft.id,
    /* a prop's main picture is always its sheet of sides, and a place has no sheet */
    ...(t === 'Character' || !main ? { multi } : {}),
    ...(!main && { view: viewOf(p, assetId, stateId) }),
  };
}

/** The film's settings that an asset's picture reads. */
export function assetFilm(p: Project, models?: ModelInfo[]): AssetFilm {
  const film = p.film as { format?: string; pm?: string; mp?: number; art?: { world?: string; style?: string } };
  return {
    format: film.format ?? '16:9',
    model: film.pm,
    placeMegapixels: film.mp,
    world: film.art?.world,
    style: film.art?.style,
    hasStyleAsset: p.assets.some((a) => a.t === 'Style'),
    models,
  };
}

/** Where the made file is kept. */
export function fileOfView(p: Project, assetId: Id, stateId: Id, draft: ViewDraft): { dir: string; name: string } {
  const asset = assetById(p, assetId)!;
  const { cat, dir } = asset as { cat?: string; dir?: string };
  const folder = `${slug(FOLDERS[cat || asset.t] ?? asset.t)}/${slug(dir || asset.n)}`;
  if (!isMainDraft(p, assetId, stateId, draft)) {
    const label = draft.n.trim() || draft.say?.trim().slice(0, 40) || 'View';
    return { dir: folder, name: `${slug(asset.n)}-${slug(label)}` };
  }
  return { dir: folder, name: asset.t === 'Character' ? 'sheet' : slug(asset.n) };
}

/** The faces painted again in a view of a character: from its face sheet, else its main picture. */
export function facesFor(p: Project, assetId: Id, stateId: Id, form: MakeInput, knobs: GenerateValues) {
  const { state } = find(p, assetId, stateId);
  const image = state.views.find((v) => v.multi === 'face')?.i || state.views[0]?.i;
  if (!knobs.faces || form.t !== 'Character' || !form.view || !image) return [];
  return [{ name: form.n, what: 'person', image }];
}

/** The views of a state as drafts, the main one first, to make them all again. */
export function draftsOf(p: Project, assetId: Id, stateId: Id): ViewDraft[] {
  const { state } = find(p, assetId, stateId);
  if (!state.views.length) return [];
  const { main, views } = remakeForms(p, assetId, stateId);
  const old = state.views[0]!.i;
  const film = assetFilm(p);
  return [{ id: state.views[0]!.id, form: main }, ...views].map(({ id, form }) => {
    const view = state.views.find((v) => v.id === id)!;
    return {
      id,
      n: view.n,
      say: form.say,
      multi: form.multi,
      /* '@main' is the main picture as it is when this draft is made */
      pics: form.pics.map((x) => ({ i: x.i === '@main' ? old : x.i, use: x.use })),
      knobs: {
        model: assetModel(form, film),
        mp: form.mp ?? assetMegapixels(form, assetModel(form, film), film),
        seed: view.made?.seed ?? newSeed(),
        layout: form.multi === 'face' ? 'grid' : form.multi === 'body' ? 'turntable' : 'single',
        lifelike: form.real ?? (main.t !== 'Background'),
        /* the app never painted faces again in an asset's picture */
        faces: false,
        control: 1,
        loras: {},
      },
    };
  });
}

/** When the main picture was just made again, the views start from the new one. */
export function freshPics(p: Project, assetId: Id, stateId: Id, draft: ViewDraft): ViewDraft['pics'] {
  const { state } = find(p, assetId, stateId);
  const now = state.views[0]?.i;
  const before = state.vers?.at(-1)?.views[0]?.i;
  if (!now || isMainDraft(p, assetId, stateId, draft)) return draft.pics;
  return draft.pics.map((x) => (x.i === before ? { ...x, i: now } : x));
}
