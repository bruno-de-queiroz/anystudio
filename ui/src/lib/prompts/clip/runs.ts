/* Which clips a run has to make: the ones without a render, the previews they need again, and the ones that are too big. */
import { clipsOf, MAX_SECONDS, tooLong } from './frames';
import { keyOf, rendered, previewFileOf } from './keys';
import { sentOf } from './sources';
import { clipSpec } from './request';
import type { Clip, ClipFrame, ClipProject } from './types';

/** The longest prompt H3 takes, in characters. */
export const PROMPT_MAX = 7000;
/** The most pictures and sounds that one clip takes. */
export const IMAGES_MAX = 9;
export const SOUNDS_MAX = 3;

/** The clips of the film that have no render for their key yet. */
export const clipsToMake = (p: ClipProject): Clip[] => clipsOf(p).filter((c) => !rendered(p, c));

/**
 * The previews a joined clip needs again: its frames that have no preview at the length they need, when the clip is out of
 * date or a frame was continued. inFlight tells whether a job for the key is already running.
 */
export function stalePreviews(p: ClipProject, clip: Clip, inFlight: (key: string) => boolean = () => false): ClipFrame[] {
  if (clip.length < 2 || inFlight(keyOf(p, clip))) return [];
  return clip.filter(
    (f) =>
      f.dur >= 2 &&
      f.dur <= MAX_SECONDS &&
      !previewFileOf(p, f) &&
      (f.end || Object.values(p.film.renders).some((v) => new RegExp(`/preview-${f.id}[-.]`).test(v))),
  );
}

/** What a run makes: the previews first, then the clips. */
export interface RunPlan {
  previews: ClipFrame[];
  clips: Clip[];
}

export function runPlan(p: ClipProject, inFlight: (key: string) => boolean = () => false): RunPlan {
  const clips = clipsToMake(p);
  return { previews: clips.flatMap((c) => stalePreviews(p, c, inFlight)), clips };
}

/** A clip that H3 can not take: too long, a prompt too long, or too many pictures or sounds. */
export function overLimit(p: ClipProject, clip: Clip): boolean {
  const sent = sentOf(p, clip, false);
  return (
    tooLong(clip) ||
    clipSpec(p, clip, { quality: p.film.q }).prompt.length > PROMPT_MAX ||
    sent.img.length > IMAGES_MAX ||
    sent.snd.length > SOUNDS_MAX
  );
}
