import { clipsOf, MAX_SECONDS, tooLong } from './frames';
import { keyOf, rendered, previewFileOf } from './keys';
import { sentOf } from './sources';
import { clipSpec } from './request';
import type { Clip, ClipFrame, ClipProject } from './types';

export const PROMPT_MAX = 7000;
export const IMAGES_MAX = 9;
export const SOUNDS_MAX = 3;

export const clipsToMake = (p: ClipProject): Clip[] => clipsOf(p).filter((c) => !rendered(p, c));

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

export interface RunPlan {
  previews: ClipFrame[];
  clips: Clip[];
}

export function runPlan(p: ClipProject, inFlight: (key: string) => boolean = () => false): RunPlan {
  const clips = clipsToMake(p);
  return { previews: clips.flatMap((c) => stalePreviews(p, c, inFlight)), clips };
}

export function overLimit(p: ClipProject, clip: Clip): boolean {
  const sent = sentOf(p, clip, false);
  return (
    tooLong(clip) ||
    clipSpec(p, clip, { quality: p.film.q }).prompt.length > PROMPT_MAX ||
    sent.img.length > IMAGES_MAX ||
    sent.snd.length > SOUNDS_MAX
  );
}
