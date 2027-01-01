import { assetById, chain, type Frame, type Project } from '../../../model/project';
import { resolve } from '../../../model/links';
import type { Resolved } from '../../../model/types';
import { FRAMES_ONLY } from '../../../model/knobs';
import { figureFacts, hasPanorama, realPlace } from './figures';
import { hasModel, MODELS, type ModelInfo } from './models';
import { aspectOf } from './size';
import type { FrameInput, LightWords, LikeSource, LookWords, Model, PictureSource, ViewOf } from './types';

export function pictureSource(r: Resolved): PictureSource {
  const [main, ...others] = r.views;
  const sheet = (main?.made as Record<string, unknown> | undefined)?.sheet;
  return {
    id: r.asset.id,
    t: r.asset.t,
    n: r.asset.n,
    i: main?.i ?? '',
    vn: main?.n ?? '',
    one: r.asset.t === 'Character' && main?.multi === '',
    sheet: r.asset.t === 'Prop' && !!sheet,
    look: r.look,
    wear: r.wear,
    how: r.how,
    tall: r.tall,
    wide: r.wide,
    kg: r.kg,
    vs: others.map((v) => ({ i: v.i, n: v.n, multi: v.multi })),
  };
}

function inherited(p: Project, frame: Frame, group: 'art' | 'photo', key: string): string {
  for (const [level, holder] of chain(p, { level: 'frame', id: frame.id })) {
    const bag = level === 'film' ? (holder[group] as Record<string, string> | undefined) : ((holder.d as Record<string, Record<string, string>> | undefined)?.[group]);
    const value = bag?.[key];
    if (value) return value;
  }
  return '';
}

const frameOwn = (frame: Frame, group: 'art' | 'photo', key: string): string => (frame.d as Record<string, Record<string, string>> | undefined)?.[group]?.[key] ?? '';

const lookWords = (p: Project, frame: Frame): LookWords => ({
  feature: inherited(p, frame, 'art', 'feature'),
  dressing: inherited(p, frame, 'art', 'dressing'),
  wardrobe: inherited(p, frame, 'art', 'wardrobe'),
  style: inherited(p, frame, 'art', 'style'),
  palette: inherited(p, frame, 'art', 'palette'),
  ownPalette: frameOwn(frame, 'art', 'palette'),
  world: inherited(p, frame, 'art', 'world'),
});

const lightWords = (p: Project, frame: Frame): LightWords => ({
  light: inherited(p, frame, 'photo', 'light'),
  temp: inherited(p, frame, 'photo', 'temp'),
  own: !!(frameOwn(frame, 'photo', 'light') || frameOwn(frame, 'photo', 'temp')),
});

function standingIn(p: Project, frame: Frame, place?: Resolved): FrameInput['standing'] {
  const { who = {}, out = {} } = (frame.stage ?? {}) as { who?: Record<string, { pin?: 1 }>; out?: Record<string, unknown> };
  const ids = new Set([...Object.keys((place?.state.props as object | undefined) ?? {}), ...Object.keys(who).filter((id) => who[id]!.pin)]);
  return p.assets
    .filter((a) => ids.has(a.id) && !out[a.id])
    .map(({ id, n, how }) => ({ id, n, how: frame.how?.[id] || frame.links.find((l) => l.a === id)?.how || how || '' }));
}

/** The place of a frame as its camera sees it, while nobody is in it */
function emptyOf(p: Project, frame: Frame): string | undefined {
  if (!realPlace(p, frame)) return undefined;
  const there = resolve(p, { level: 'frame', id: frame.id });
  if (!there.some((r) => r.asset.t === 'Character')) return undefined;
  return (frame.stage as { plate?: { i?: string } }).plate?.i ?? there.find((r) => r.asset.t === 'Background')?.views[0]?.i;
}

function likesOf(p: Project, frame: Frame): LikeSource[] {
  const list = (frame.like as number[] | undefined) ?? [];
  const out: LikeSource[] = [];
  for (const id of list) {
    const g = p.frames.find((f) => f.id === id);
    if (!g || g.id === frame.id || !g.img) continue;
    const how = (frame.how as Record<string, string> | undefined)?.[`frame:${g.id}`];
    out.push({ id: g.id, number: p.frames.indexOf(g) + 1, img: g.img as string, place: emptyOf(p, g), light: (g.d as { photo?: LightWords } | undefined)?.photo?.light, how });
  }
  return out;
}

export function frameInput(p: Project, frameId: number): FrameInput {
  const frame = p.frames.find((f) => f.id === frameId);
  if (!frame) throw new Error(`No frame ${frameId}`);
  const resolved = resolve(p, { level: 'frame', id: frameId });
  const moods = frame.moods as Record<string, string> | undefined;
  const strong = frame.strong as Record<string, number> | undefined;
  const assets = resolved.map((r) => ({ ...pictureSource(r), mood: moods?.[r.asset.id]?.trim(), strong: strong?.[r.asset.id] }));
  const film = p.film as Record<string, unknown>;
  return {
    id: frame.id,
    number: p.frames.indexOf(frame) + 1,
    ask: (frame.ask as string | undefined) ?? '',
    cam: frame.cam as FrameInput['cam'],
    aspect: aspectOf(String(film.format ?? '16:9')),
    art: lookWords(p, frame),
    photo: lightWords(p, frame),
    assets,
    characters: assets.filter((a) => a.t === 'Character').map((a) => a.n),
    likes: likesOf(p, frame),
    standing: standingIn(p, frame, resolved.find((r) => r.asset.t === 'Background')),
    faces: resolved.filter((r) => r.asset.t === 'Character').map(pictureSource).sort((x, y) => assetOrder(p, x.id) - assetOrder(p, y.id)),
    noFaces: !!film.noFaces,
    model: frameModel(p, frameId),
    ...figureFacts(p, frame, assets),
  };
}

/** What a frame is painted with: the model chosen for the film, or else the one that redraws a panorama where there is one. models: what this computer has. */
export function frameModel(p: Project, frameId: number, models?: ModelInfo[]): Model {
  const chosen = MODELS.find((m) => m === p.film.pm);
  const model = chosen ?? (hasPanorama(p, p.frames.find((f) => f.id === frameId)!) ? FRAMES_ONLY : 'qwen');
  return models && !hasModel(models, model) && hasModel(models, 'qwen') ? 'qwen' : model;
}

const assetOrder = (p: Project, id: string): number => p.assets.findIndex((a) => a.id === id);

export function viewOf(p: Project, assetId: string, stateId?: string): ViewOf {
  const asset = assetById(p, assetId);
  if (!asset) throw new Error(`No asset ${assetId}`);
  const state = asset.states.find((s) => s.id === (stateId ?? asset.states[0]!.id));
  if (!state) throw new Error(`No state ${stateId} of ${asset.n}`);
  return {
    asset: asset.n,
    t: asset.t as ViewOf['t'],
    look: state.look || asset.look || '',
    wear: state.wear ?? '',
    tall: state.tall ?? asset.tall,
    wide: state.wide ?? asset.wide,
    kg: state.kg ?? asset.kg,
    how: asset.how,
    id: asset.id,
    main: state.views[0]?.i,
    one: state.views[0]?.multi === '',
  };
}
