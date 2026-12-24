/* The clips, the film and what Run would do, from a project. Each project object is read once. */
import type { ClipRequest, FilmRequest, Plan } from '../../make/tools';
import type { GenerateValues } from '../../components/organisms';
import type { Project } from '../../model';
import { formatSize } from '../../model/formats';
import { isOutdated } from '../../state/selectors';
import { flowKey, clipSummaries, type FilmData } from '../flow';
import { hash } from '../stage/hash';
import {
  clipOf,
  clipRequest,
  clipsOf,
  gridKey,
  keyOf,
  overLimit,
  pvKey,
  rendered,
  stalePreviews,
  tooLong,
  type Clip,
  type ClipFrame,
  type ClipProject,
} from './clip';
import { pictureSignature } from './picture/signature';
import { pictureSettings } from './settings';

function once<T>(make: (p: Project) => T): (p: Project) => T {
  const kept = new WeakMap<Project, T>();
  return (p) => {
    if (!kept.has(p)) kept.set(p, make(p));
    return kept.get(p)!;
  };
}

/** The project as the clip code reads it: a new film has no takes and no renders yet. */
export const asClips = once((p): ClipProject => {
  const film = p.film as Partial<ClipProject['film']>;
  return { ...p, film: { ...p.film, format: film.format ?? '16:9', q: film.q ?? 'Draft', takes: film.takes ?? {}, renders: film.renders ?? {} } } as ClipProject;
});

export const signatureOf = (p: Project, frame: { id: number }): string => String(pictureSignature(p, frame.id));

function clipAt(p: ClipProject, frameId: number): { frame: ClipFrame; clip: Clip } {
  const frame = p.frames.find((f) => f.id === frameId);
  if (!frame) throw new Error(`No frame ${frameId}`);
  return { frame, clip: clipOf(p, frame)! };
}

export function previewRequest(project: Project, frameId: number): ClipRequest {
  const p = asClips(project);
  const { frame } = clipAt(p, frameId);
  return { body: clipRequest(p, [frame], 'preview'), frame: frame.id, key: pvKey(p, frame) };
}

/** The LoRAs of the chosen video model, and no face pass when it is switched off. */
export function finalRequest(project: Project, frameId: number, knobs?: GenerateValues): ClipRequest {
  const p = asClips(project);
  const { clip } = clipAt(p, frameId);
  const body = clipRequest(p, clip, 'clip');
  const loras = knobs?.loras[knobs.model];
  return {
    body: { ...body, ...(knobs && !knobs.faces && { faces: [] }), ...(loras && { loras }) },
    frame: clip[0]!.id,
    key: keyOf(p, clip),
  };
}

const flowOf = (p: ClipProject): FilmData => ({
  frames: p.frames,
  scenes: p.scenes,
  joins: p.trans ?? {},
  rendered: (clip) => rendered(p, clip as Clip),
});

/** What names the joined film: every clip's key, and the speeds and effects between them. */
const filmKey = (p: ClipProject): string => clipsOf(p).map((c) => gridKey(p, c)).join() + flowKey(flowOf(p), hash);

export function filmRequest(project: Project): FilmRequest {
  const p = asClips(project);
  const clips = clipsOf(p);
  const [width, height] = formatSize(p.film.format);
  return {
    body: { clips: clipSummaries(flowOf(p)).map((s, i) => ({ file: rendered(p, clips[i]!), ...s })), width, height },
    key: filmKey(p),
  };
}

/** A frame is painted first when its picture is missing or out of date, and it says what to paint. */
const stalePicture = (p: Project, f: ClipFrame): boolean =>
  !!((f.ask as string | undefined) ?? '').trim() && (!f.img || isOutdated(p, f, signatureOf));

const many = (n: number, one: string) => `${n} ${n > 1 ? one + 's' : one}`;

function says(clips: Clip[], todo: Clip[], bad: Clip | undefined, pictures: number, previews: number, join: boolean): string {
  if (!clips.length) return 'Add a frame to begin';
  if (bad) return tooLong(bad) ? 'A clip is longer than 15 seconds. Use a hard cut inside it.' : 'A clip has more than H3 can take. Open the frame marked in red.';
  if (!todo.length) return join ? 'All clips are ready to join' : 'Everything is rendered';
  const before = previews ? `, ${many(previews, 'preview')}${pictures ? '' : ' to make first'}` : '';
  return `${todo.length} of ${clips.length} clips to render${before}${pictures ? `, ${many(pictures, 'picture')} to make first` : ''}`;
}

/** As will() and doRun in app.js: pictures, previews, clips, then the film. */
export const planOf = once((project): Plan => {
  const p = asClips(project);
  const clips = clipsOf(p);
  const todo = clips.filter((c) => !rendered(p, c));
  const bad = todo.find((c) => overLimit(p, c));
  const stale = todo.flat().filter((f) => stalePicture(project, f));
  const previews = todo.flatMap((c) => stalePreviews(p, c));
  const join = !todo.length && !!clips.length && (p.film as { last?: { key?: string } }).last?.key !== filmKey(p);
  const words = says(clips, todo, bad, stale.length, previews.length, join);
  if (bad) return { label: 'Run', says: words, pictures: [], previews: [], clips: [], join: false };
  const knobs = pictureSettings(project);
  return {
    label: todo.length ? `Run ${many(todo.length, 'clip')}` : join ? 'Join film' : 'Run',
    says: words,
    pictures: stale.map((f) => ({ frame: f.id, knobs })),
    previews: previews.map((f) => f.id),
    clips: todo.map((c) => c[0]!.id),
    join,
  };
});
