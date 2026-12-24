/** What the clip panel shows about one frame, read with the clip texts of lib/prompts/clip. Pure: no React. */
import { transitionLabel } from '../../lib/flow';
import { clipOf, keyOf, previewFileOf, rendered, seedOf, stalePreviews, type ClipProject } from '../../lib/prompts/clip';
import { flowData } from '../../components';
import type { Project } from '../../model';

/** The project as the clip code reads it: a film without a format, renders or takes yet gets the new film's. */
const views = new WeakMap<Project, ClipProject>();
export function clipView(p: Project): ClipProject {
  let v = views.get(p);
  if (!v) {
    const film = p.film as ClipProject['film'];
    // the defaults are the ones a new film has: 16:9 and a draft
    v = { ...p, film: { ...film, format: film.format ?? '16:9', q: film.q ?? 'Draft', takes: film.takes ?? {}, renders: film.renders ?? {} } } as unknown as ClipProject;
    views.set(p, v);
  }
  return v;
}

export interface ClipState {
  /** The preview of this frame and the file of its clip, when they are rendered. */
  preview?: string;
  full?: string;
  /** The clip is made again: a preview of it is out of date. */
  stale: boolean;
  /** The seed the next take starts from. */
  seed: number;
  /** How many takes the clip has had. */
  takes: number;
  /** The first frame of the clip, and how many frames it has. */
  start: number;
  count: number;
  /** The clip's first frame's number in the film. */
  first: number;
  dur: number;
  /** What follows this frame, when a frame follows it: the transition's words. */
  goes?: string;
}

/** Undefined for a frame that is not in the film. Values are primitives, so the panel compares them with shallow. */
export function clipStateOf(p: Project, frame: number): ClipState | undefined {
  const v = clipView(p);
  const f = v.frames.find((x) => x.id === frame);
  if (!f) return undefined;
  const clip = clipOf(v, f) ?? [f];
  const key = keyOf(v, clip);
  return {
    preview: previewFileOf(v, f),
    full: rendered(v, clip),
    stale: stalePreviews(v, clip).some((x) => x.id === frame),
    seed: seedOf(v, clip, key, key),
    takes: v.film.takes[key] ?? 0,
    start: clip[0]!.id,
    count: clip.length,
    first: v.frames.indexOf(clip[0]!) + 1,
    dur: f.dur,
    goes: v.frames.indexOf(f) < v.frames.length - 1 ? transitionLabel(flowData(p), flowData(p).frames.find((x) => x.id === frame)!) : undefined,
  };
}
