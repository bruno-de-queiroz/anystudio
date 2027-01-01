import { flowData, type GenerateValues } from '../components/organisms';
import { clipSummaries, flowKey, pluralize } from '../lib/flow';
import {
  baseOf,
  clipOf,
  clipRequest,
  clipsOf,
  clipSpec,
  gridKey,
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
import { pictureSignature } from '../lib/prompts/picture/signature';
import { pictureSettings } from '../lib/prompts/settings';
import { hash } from '../lib/stage/hash';
import type { Project } from '../model';
import { resolve } from '../model/links';
import { formatSize } from '../model/formats';
import { isOutdated } from '../state/selectors';
import type { ClipInfo } from '../screens/frame/more';
import type { Changed, Plan, Prompts } from './tools';

export const asClips = (p: Project): ClipProject => {
  const film = p.film as Partial<ClipProject['film']>;
  return { ...p, film: { ...p.film, format: film.format ?? '16:9', q: film.q ?? 'Draft', takes: film.takes ?? {}, renders: film.renders ?? {} } } as ClipProject;
};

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

export const filmKey = (p: ClipProject) => clipsOf(p).map((c) => gridKey(p, c)).join() + flowKey(flowData(p), hash);

function filmRequest(project: Project) {
  const p = asClips(project);
  const summaries = clipSummaries(flowData(project));
  const [width, height] = formatSize(p.film.format);
  const clips = clipsOf(p).map((c, i) => ({ file: rendered(p, c), ...summaries[i]! }));
  return { body: { clips, width, height }, key: filmKey(p) };
}

const signatureOf = (p: Project, frame: { id: number }) => String(pictureSignature(p, frame.id));

function planNow(project: Project): Plan {
  const p = asClips(project);
  const all = clipsOf(p);
  const { clips, previews } = runPlan(p);
  const bad = clips.find((c) => overLimit(p, c));
  const stale = clips.flat().filter((f) => (f.img ? isOutdated(project, f, signatureOf) : resolve(project, { level: 'frame', id: f.id }).some((r) => r.views[0]?.i)));
  const join = !clips.length && !!all.length && (p.film.last as { key?: string } | undefined)?.key !== filmKey(p);
  const says = !all.length
    ? 'Add a frame to begin'
    : bad
      ? tooLong(bad)
        ? 'A clip is longer than 15 seconds. Use a hard cut inside it.'
        : 'A clip has more than H3 can take. Open the frame marked in red.'
      : clips.length
        ? `${clips.length} of ${all.length} clips to render${previews.length ? `, ${pluralize(previews.length, 'preview')}${stale.length ? '' : ' to make first'}` : ''}${stale.length ? `, ${pluralize(stale.length, 'picture')} to make first` : ''}`
        : join
          ? 'All clips are ready to join'
          : 'Everything is rendered';
  return {
    label: clips.length ? `Run ${pluralize(clips.length, 'clip')}` : join ? 'Join film' : 'Run',
    says,
    pictures: bad ? [] : stale.map((f) => ({ frame: f.id, knobs: pictureSettings(project, f.id) })),
    previews: bad ? [] : previews.map((f) => f.id),
    clips: bad ? [] : clips.map((c) => c[0]!.id),
    join,
  };
}

/** What a change made out of date: pictures that are there, and clips and previews that were rendered before it. */
function changedBy(before: Project, after: Project): Changed {
  const [was, now] = [asClips(before), asClips(after)];
  const pictures = planNow(after).pictures.filter(({ frame }) => {
    const f = after.frames.find((x) => x.id === frame)!;
    return f.img && signatureOf(before, f) !== signatureOf(after, f);
  });
  const painted = new Set(pictures.map((x) => x.frame));
  const earlier = clipsOf(was);
  const clips = clipsOf(now).filter((c, i) => rendered(was, earlier[i]!) && (!rendered(now, c) || c.some((f) => painted.has(f.id))));
  const inClips = new Set(clips.filter((c) => c.length === 1).map((c) => c[0]!.id));
  const previews = now.frames.filter(
    (f, i) => !inClips.has(f.id) && previewFileOf(was, was.frames[i]!) && (!previewFileOf(now, f) || painted.has(f.id)),
  );
  return { pictures, previews: previews.map((f) => f.id), clips: clips.map((c) => c[0]!.id) };
}

const planned = new WeakMap<Project, Plan>();

function plan(project: Project): Plan {
  if (!planned.has(project)) planned.set(project, planNow(project));
  return planned.get(project)!;
}

/** A clip that is there is made again with a new take, else the same seed would give the same clip. */
function retake(project: Project, frame: number, kind: 'preview' | 'clip'): Project {
  const p = asClips(project);
  const { f, clip } = frameAndClip(p, frame);
  if (!(kind === 'preview' ? previewFileOf(p, f) : rendered(p, clip))) return project;
  const key = kind === 'preview' ? pvCount(p, f) : baseOf(p, clip);
  return { ...project, film: { ...project.film, takes: { ...p.film.takes, [key]: (p.film.takes[key] ?? 0) + 1 } } };
}

const chosen = <T extends object>(body: T, knobs?: GenerateValues) => {
  const loras = knobs?.loras[knobs.model];
  return { ...body, ...(knobs && !knobs.faces && { faces: [] }), ...(loras && { loras }) };
};

export const clipPrompts: Pick<Prompts, 'preview' | 'clip' | 'film' | 'plan' | 'changedBy' | 'retake'> = {
  preview({ project }, frame, knobs) {
    const p = asClips(project);
    const { f } = frameAndClip(p, frame);
    return { body: chosen(clipRequest(p, [f], 'preview'), knobs), frame, key: pvKey(p, f) };
  },
  clip({ project }, frame, knobs) {
    const p = asClips(project);
    const { clip } = frameAndClip(p, frame);
    return { body: chosen(clipRequest(p, clip, 'clip'), knobs), frame: clip[0]!.id, key: heldKey(p, clip) };
  },
  film: filmRequest,
  plan,
  changedBy,
  retake,
};
