import { sceneClipFiles, transitionLabel, type StoredFile } from '../../lib/flow';
import {
  baseOf, clipOf, DEFAULT_CTX, DRAFT_SIZES, endOf, followsOf, keyOf, previewFileOf, pvCount, rendered, secondsOf,
  seedOf, stalePreviews, type Clip, type ClipFrame, type ClipProject,
} from '../../lib/prompts/clip';
import { flowData } from '../../components';
import { formatSize, type Project } from '../../model';

const views = new WeakMap<Project, ClipProject>();
export function clipView(p: Project): ClipProject {
  let v = views.get(p);
  if (!v) {
    const film = p.film as ClipProject['film'];
    v = { ...p, film: { ...film, format: film.format ?? '16:9', q: film.q ?? 'Draft', takes: film.takes ?? {}, renders: film.renders ?? {} } } as unknown as ClipProject;
    views.set(p, v);
  }
  return v;
}

export interface ClipState {
  preview?: string;
  full?: string;
  stale: boolean;
  pvSeed: number;
  seed: number;
  pvTake: string;
  take: string;
  q: 'Draft' | 'Final';
  draftSize: string;
  finalSize: string;
  start: number;
  first: number;
  count: number;
  seconds: number;
  number: number;
  dur: number;
  follows: string;
  endImg?: string;
  nextStarts: boolean;
  nextPicture: boolean;
  hasEnd: boolean;
  ownEnd: boolean;
  joined: boolean;
  last: boolean;
  goes?: string;
}

export function clipStateOf(p: Project, frame: number): ClipState | undefined {
  const v = clipView(p);
  const at = v.frames.findIndex((x) => x.id === frame);
  const f = v.frames[at];
  if (!f) return undefined;
  const clip: Clip = clipOf(v, f) ?? [f];
  const key = keyOf(v, clip);
  const pvKeyNow = keyOf(v, [f]);
  const next: ClipFrame | undefined = v.frames[at + 1];
  const joined = !!v.trans?.[frame];
  const end = endOf(v, f);
  const q = v.film.q;
  const follows = clip.length < 2 ? [] : followsOf(v, clip, q, DEFAULT_CTX, previewFileOf);
  const format = v.film.format;
  return {
    preview: previewFileOf(v, f),
    full: rendered(v, clip),
    stale: stalePreviews(v, clip).some((x) => x.id === frame),
    seed: seedOf(v, clip, key, key),
    pvSeed: seedOf(v, [f], pvKeyNow, pvCount(v, f)),
    take: baseOf(v, clip),
    pvTake: pvCount(v, f),
    q,
    draftSize: (DRAFT_SIZES[format] ?? DRAFT_SIZES['16:9']!).join(' × '),
    finalSize: formatSize(format).join(' × '),
    start: clip[0]!.id,
    first: v.frames.indexOf(clip[0]!) + 1,
    count: clip.length,
    seconds: secondsOf(clip),
    number: at + 1,
    dur: f.dur,
    follows: follows.map((x) => v.frames.indexOf(x) + 1).join(' and '),
    endImg: end?.i,
    nextStarts: joined && !!next?.img,
    nextPicture: !!next?.img,
    hasEnd: !!f.end,
    ownEnd: !!f.end && f.end.i === end?.i,
    joined,
    last: clip.at(-1) === f,
    goes: next ? transitionLabel(flowData(p), flowData(p).frames.find((x) => x.id === frame)!) : undefined,
  };
}

export function clipSays(s: ClipState, preview: boolean, file: string | undefined): string {
  if (s.count === 1) {
    if (s.q === 'Final') return s.full ? `The Final clip of this frame, ${s.dur} s.` : `A draft of this frame, ${s.dur} s. The film gets a Final clip.`;
    return file ? `The clip of this frame, ${s.dur} s. The film uses this one.` : `Makes the clip of this frame, ${s.dur} s. The film uses it too.`;
  }
  if (preview) return `Only the action of this frame, ${s.dur} s${s.nextPicture ? ', up to the picture of the next frame' : ''}. Always a draft. The film clip follows it.`;
  const follow = s.follows
    ? `It follows the preview of ${s.follows.includes(' ') ? 'frames' : 'frame'} ${s.follows}.`
    : 'Preview the frames first to have it follow them.';
  return `Frames ${s.first} to ${s.first + s.count - 1} are one clip, ${s.seconds} s in the film. ${s.q} quality. ${follow}`;
}

export function sceneFiles(p: Project, scene: number, stored: StoredFile[]): StoredFile[] {
  const v = clipView(p);
  const film = { ...flowData(p), rendered: (c: unknown) => rendered(v, c as Clip) };
  return sceneClipFiles(film, film.frames.filter((f) => f.sc === scene), stored, (f) => previewFileOf(v, f as unknown as ClipFrame));
}
