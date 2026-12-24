/** What lib/prompts/clip and lib/flow say about a film's clips, for Make, the header and the frame screen. */
import { flowData } from '../components/organisms';
import { clipSummaries, flowKey, pluralize } from '../lib/flow';
import {
  baseOf,
  clipOf,
  clipRequest,
  clipsOf,
  clipSpec,
  FORMATS,
  gridKey,
  hash,
  heldKey,
  overLimit,
  previewFileOf,
  pvCount,
  pvKey,
  rendered,
  runPlan,
  sentOf,
  tooLong,
  type Clip,
  type ClipFrame,
  type ClipProject,
} from '../lib/prompts/clip';
import type { Project } from '../model';
import type { ClipInfo } from '../screens/frame/more';
import type { Plan, Prompts } from './tools';

export const asClips = (p: Project) => p as unknown as ClipProject;

export function frameAndClip(p: ClipProject, frame: number): { f: ClipFrame; clip: Clip } {
  const f = p.frames.find((x) => x.id === frame);
  if (!f) throw new Error('This frame is not there any more');
  return { f, clip: clipOf(p, f)! };
}

export function clipInfo(project: Project, frame: number): ClipInfo {
  const p = asClips(project);
  if (!p.frames.some((f) => f.id === frame)) return {};
  const { f, clip } = frameAndClip(p, frame);
  const sent = sentOf(p, clip, false);
  return {
    preview: previewFileOf(p, f),
    full: rendered(p, clip),
    words: clipSpec(p, clip, { quality: p.film.q }).prompt,
    images: sent.img.length,
    sounds: sent.snd.length,
  };
}

/** What tells whether the joined film is still the film. */
export const filmKey = (p: ClipProject) => clipsOf(p).map((c) => gridKey(p, c)).join() + flowKey(flowData(p), hash);

function filmRequest(project: Project) {
  const p = asClips(project);
  const summaries = clipSummaries(flowData(project));
  const [width, height] = FORMATS[p.film.format]!;
  const clips = clipsOf(p).map((c, i) => ({ file: rendered(p, c), ...summaries[i]! }));
  return { body: { clips, width, height }, key: filmKey(p) };
}

/** As will() in app.js. */
function plan(project: Project): Plan {
  const p = asClips(project);
  const all = clipsOf(p);
  const { clips, previews } = runPlan(p);
  const bad = clips.find((c) => overLimit(p, c));
  const join = !clips.length && !!all.length && (p.film.last as { key?: string } | undefined)?.key !== filmKey(p);
  const says = !all.length
    ? 'Add a frame to begin'
    : bad
      ? tooLong(bad)
        ? 'A clip is longer than 15 seconds. Use a hard cut inside it.'
        : 'A clip has more than H3 can take. Open the frame marked in red.'
      : clips.length
        ? `${clips.length} of ${all.length} clips to render${previews.length ? `, ${pluralize(previews.length, 'preview')} to make first` : ''}`
        : join
          ? 'All clips are ready to join'
          : 'Everything is rendered';
  return {
    label: clips.length ? `Run ${pluralize(clips.length, 'clip')}` : join ? 'Join film' : 'Run',
    says,
    pictures: [],
    previews: bad ? [] : previews.map((f) => f.id),
    clips: bad ? [] : clips.map((c) => c[0]!.id),
    join,
  };
}

/** A clip that is there is made again with a new take, else the same seed would give the same clip. */
function retake(project: Project, frame: number, kind: 'preview' | 'clip'): Project {
  const p = asClips(project);
  const { f, clip } = frameAndClip(p, frame);
  if (!(kind === 'preview' ? previewFileOf(p, f) : rendered(p, clip))) return project;
  const key = kind === 'preview' ? pvCount(p, f) : baseOf(p, clip);
  return { ...project, film: { ...project.film, takes: { ...p.film.takes, [key]: (p.film.takes[key] ?? 0) + 1 } } };
}

export const clipPrompts: Pick<Prompts, 'preview' | 'clip' | 'film' | 'plan' | 'retake'> = {
  preview({ project }, frame) {
    const p = asClips(project);
    const { f } = frameAndClip(p, frame);
    return { body: clipRequest(p, [f], 'preview'), frame, key: pvKey(p, f) };
  },
  clip({ project }, frame) {
    const p = asClips(project);
    const { clip } = frameAndClip(p, frame);
    return { body: clipRequest(p, clip, 'clip'), frame: clip[0]!.id, key: heldKey(p, clip) };
  },
  film: filmRequest,
  plan,
  retake,
};
