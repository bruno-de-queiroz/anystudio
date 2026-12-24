/* Which frames make a clip, how long it is, and what its last picture is. Clips are runs of joined frames. */
import { resolve, type Resolved } from '../../../model';
import type { Clip, ClipFrame, ClipProject, Ctx, Quality } from './types';

/** One H3 run is 15 seconds at most. Longer clips are cut in two. */
export const MAX_SECONDS = 15;

/** The assets of a frame as the links give them, its own first. See model/links.ts. */
export const linksOf = (p: ClipProject, f: ClipFrame): Resolved[] => resolve(p, { level: 'frame', id: f.id });

/** A frame joined to the next one by a transition is in the same clip. */
export const isJoined = (p: ClipProject, f: ClipFrame): boolean => Boolean(p.trans?.[f.id]);

/** The clips of the film, in order. The last frame always ends one. */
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

/** The clip that holds a frame. */
export const clipOf = (p: ClipProject, f: ClipFrame): Clip | undefined => clipsOf(p).find((c) => c.includes(f));

/** A clip alone, the frame with a hard cut on both sides. */
export const isSolo = (p: ClipProject, f: ClipFrame): boolean => clipOf(p, f)?.length === 1;

/** The length of a clip in seconds, rounded to milliseconds the way the old code rounded it. */
export const secondsOf = (clip: Clip): number => Math.round(clip.reduce((a, f) => a + f.dur, 0) * 1000) / 1000;

export const tooLong = (clip: Clip): boolean => secondsOf(clip) > MAX_SECONDS;

/** Previews are laid in the clip as pictures and sound at the Preview and Draft quality, else H3 gets them as videos. */
export const pinsPreviews = (q: Quality): boolean => q !== 'Final';

/** The picture that a clip's last frame ends on: the next frame's first picture when they are joined, else the frame's own end. */
export interface Tail {
  i: string;
  /** The next frame, when the clip goes on into it. */
  g?: ClipFrame;
}

export function endOf(p: ClipProject, f: ClipFrame): Tail | undefined {
  const next = isJoined(p, f) ? p.frames[p.frames.indexOf(f) + 1] : undefined;
  if (next) return next.img ? { i: next.img, g: next } : undefined;
  return f.end ? { i: f.end.i } : undefined;
}

/** The transition that leaves a frame, when it is joined to the next. */
export const transitionOf = (p: ClipProject, f: ClipFrame) => p.trans?.[f.id];

/**
 * The previews of a clip's frames that the clip follows. With pins they are laid in, from one second;
 * without, H3 gets at most three as reference videos, from two seconds.
 */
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
