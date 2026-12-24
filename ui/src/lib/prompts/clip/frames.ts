import { resolve, type Resolved } from '../../../model';
import type { Clip, ClipFrame, ClipProject, Ctx, Quality } from './types';

export const MAX_SECONDS = 15;

export const linksOf = (p: ClipProject, f: ClipFrame): Resolved[] => resolve(p, { level: 'frame', id: f.id });

export const isJoined = (p: ClipProject, f: ClipFrame): boolean => Boolean(p.trans?.[f.id]);

export function clipsOf(p: ClipProject): Clip[] {
  const clips: Clip[] = [];
  let current: Clip = [];
  p.frames.forEach((f, i) => {
    current.push(f);
    if (!isJoined(p, f) || i === p.frames.length - 1) {
      clips.push(current);
      current = [];
    }
  });
  return clips;
}

export const clipOf = (p: ClipProject, f: ClipFrame): Clip | undefined => clipsOf(p).find((c) => c.includes(f));

export const isSolo = (p: ClipProject, f: ClipFrame): boolean => clipOf(p, f)?.length === 1;

export const secondsOf = (clip: Clip): number => Math.round(clip.reduce((a, f) => a + f.dur, 0) * 1000) / 1000;

export const tooLong = (clip: Clip): boolean => secondsOf(clip) > MAX_SECONDS;

export const pinsPreviews = (q: Quality): boolean => q !== 'Final';

export interface Tail {
  i: string;
  g?: ClipFrame;
}

export function endOf(p: ClipProject, f: ClipFrame): Tail | undefined {
  const next = isJoined(p, f) ? p.frames[p.frames.indexOf(f) + 1] : undefined;
  if (next) return next.img ? { i: next.img, g: next } : undefined;
  return f.end ? { i: f.end.i } : undefined;
}

export const transitionOf = (p: ClipProject, f: ClipFrame) => p.trans?.[f.id];

export function followsOf(
  p: ClipProject,
  clip: Clip,
  q: Quality,
  ctx: Ctx,
  previewFile: (p: ClipProject, f: ClipFrame, ctx: Ctx) => string | undefined,
): ClipFrame[] {
  if (clip.length < 2) return [];
  if (pinsPreviews(q)) return clip.filter((f) => f.dur >= 1 && previewFile(p, f, ctx));
  return clip.filter((f) => f.dur >= 2 && previewFile(p, f, ctx)).slice(0, 3);
}
