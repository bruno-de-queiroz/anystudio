/* Reads a project of format 2 into the values the picture texts take. Everything the texts know about
   a frame or an asset comes through here; the texts themselves never read the project. */
import { assetById, chain, type Frame, type Project } from '../../../model/project';
import { resolve } from '../../../model/links';
import type { Resolved } from '../../../model/types';
import { figureFacts } from './figures';
import { MODELS } from './models';
import { aspectOf } from './size';
import type { FrameInput, LightWords, LikeSource, LookWords, Model, PictureSource, ViewOf, Wardrobe } from './types';

/** An asset as the picture texts see it: its main picture, its other views, and the words of its state. */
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

/** The first non-empty value of a key, from the frame, then its scene, then the film. */
function inherited(p: Project, frame: Frame, group: 'art' | 'photo', key: string): string {
  for (const [level, holder] of chain(p, { level: 'frame', id: frame.id })) {
    const bag = level === 'film' ? (holder[group] as Record<string, string> | undefined) : ((holder.d as Record<string, Record<string, string>> | undefined)?.[group]);
    const value = bag?.[key];
    if (value) return value;
  }
  return '';
}

const lookWords = (p: Project, frame: Frame): LookWords => ({
  feature: inherited(p, frame, 'art', 'feature'),
  dressing: inherited(p, frame, 'art', 'dressing'),
  wardrobe: inherited(p, frame, 'art', 'wardrobe'),
  style: inherited(p, frame, 'art', 'style'),
  palette: inherited(p, frame, 'art', 'palette'),
  world: inherited(p, frame, 'art', 'world'),
});

const lightWords = (p: Project, frame: Frame): LightWords => ({
  light: inherited(p, frame, 'photo', 'light'),
  temp: inherited(p, frame, 'photo', 'temp'),
});

/** The likes of a frame: the other frames it should match, with a picture, in the film's order. */
function likesOf(p: Project, frame: Frame): LikeSource[] {
  const list = (frame.like as number[] | undefined) ?? [];
  const out: LikeSource[] = [];
  for (const id of list) {
    const g = p.frames.find((f) => f.id === id);
    if (!g || g.id === frame.id || !g.img) continue;
    const how = (frame.how as Record<string, string> | undefined)?.[`frame:${g.id}`];
    out.push({ id: g.id, number: p.frames.indexOf(g) + 1, img: g.img as string, how });
  }
  return out;
}

/** The frame's picture input. The turns and the block room come from the figures kept on the frame. */
export function frameInput(p: Project, frameId: number, wardrobe: Wardrobe = 'picture'): FrameInput {
  const frame = p.frames.find((f) => f.id === frameId);
  if (!frame) throw new Error(`No frame ${frameId}`);
  const resolved = resolve(p, { level: 'frame', id: frameId });
  const assets = resolved.map(pictureSource);
  const film = p.film as Record<string, unknown>;
  const pm = film.pm as string | undefined;
  return {
    id: frame.id,
    number: p.frames.indexOf(frame) + 1,
    ask: (frame.ask as string | undefined) ?? '',
    free: !!frame.free,
    cam: frame.cam as FrameInput['cam'],
    aspect: aspectOf(String(film.format ?? '16:9')),
    art: lookWords(p, frame),
    photo: lightWords(p, frame),
    assets,
    ownCharacters: frame.links.flatMap((l) => {
      const a = assetById(p, l.a);
      return a?.t === 'Character' ? [a.n] : [];
    }),
    likes: likesOf(p, frame),
    faces: resolved.filter((r) => r.asset.t === 'Character').map(pictureSource).sort((x, y) => assetOrder(p, x.id) - assetOrder(p, y.id)),
    noFaces: !!film.noFaces,
    model: MODELS.includes(pm as Model) ? (pm as Model) : DEFAULT_MODEL,
    ...figureFacts(p, frame, assets),
    wardrobe,
  };
}

/** The model of a film that does not name a valid one. */
const DEFAULT_MODEL: Model = 'qwen';

/** Where an asset stands in the film's list: faces are sent in that order. */
const assetOrder = (p: Project, id: string): number => p.assets.findIndex((a) => a.id === id);

/** The view of an asset that a new view is made from: its clothes, height and kind, as its state keeps them. */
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
