/* The keys of a clip and of a preview: what tells whether a finished clip is still good, and the seed of a take.
   The old code kept three switches in globals; here they are the ctx argument. */
import { isSolo } from './frames';
import { sentOf } from './sources';
import { clipSpec } from './request';
import { DEFAULT_CTX, type Clip, type ClipFrame, type ClipProject, type ClipSpec, type Ctx } from './types';

/** The same string hash as the old app, so that the keys are the same. */
export function hash(s: string): number {
  let a = 0xdeadbeef;
  let b = 0x41c6ce57;
  for (const ch of s) {
    const k = ch.codePointAt(0)!;
    a = Math.imul(a ^ k, 2654435761);
    b = Math.imul(b ^ k, 1597334677);
  }
  a = Math.imul(a ^ (a >>> 16), 2246822507) ^ Math.imul(b ^ (b >>> 13), 3266489909);
  b = Math.imul(b ^ (b >>> 16), 2246822507) ^ Math.imul(a ^ (a >>> 13), 3266489909);
  return 4294967296 * (2097151 & b) + (a >>> 0);
}

/** The hash of a request as it is sent, with moved files under their new names. */
export function sigOf(p: ClipProject, r: ClipSpec): number {
  const moved = (file: string) => p.film.moved?.[file] || file;
  return hash(
    JSON.stringify({
      ...r,
      keyframes: r.keyframes.map((k) => [moved(k.image), k.at]),
      refs: r.refs.map((x) => (typeof x === 'string' ? moved(x) : { grid: x.grid.map(moved) })),
      sounds: r.sounds.map(moved),
    }),
  );
}

/** The key of a clip without its take: the same text and pictures, at the size the film has. Sizes are left out. */
export function baseOf(p: ClipProject, clip: Clip, flat = false, ctx: Ctx = DEFAULT_CTX): string {
  return `c${sigOf(p, clipSpec(p, clip, { quality: p.film.q, flat, ctx: { ...ctx, sizes: false } }))}`;
}

/** The key with the take: a clip made again gets a new one. */
export function keyOf(p: ClipProject, clip: Clip, flat = false, ctx: Ctx = DEFAULT_CTX): string {
  const b = baseOf(p, clip, flat, ctx);
  return `${b}-${p.film.takes[b] || 0}`;
}

/** Whether a clip has an asset with more than one picture: such clips were not made with grids before. */
const hasViews = (p: ClipProject, clip: Clip): boolean =>
  sentOf(p, clip, false).img.some((pic) => pic.L.some((x) => x.v.length > 1));

/**
 * A clip made before grids, or with the small draft, is still good: the first key that has a render is used.
 * The steps are tried in the old order; the small draft is only tried after the others.
 */
function older(p: ClipProject, clip: Clip, k: string, key: (flat: boolean, ctx: Ctx) => string, ctx: Ctx): string {
  if (p.film.renders[k]) return k;
  const candidates: (() => string | undefined)[] = [
    () => (hasViews(p, clip) ? undefined : key(true, ctx)),
    () => key(false, { ...ctx, small: true }),
    () => (hasViews(p, clip) ? undefined : key(true, { ...ctx, small: true })),
  ];
  for (const go of candidates) {
    const o = go();
    if (o !== undefined && p.film.renders[o]) return o;
  }
  return k;
}

/** The key of a clip as it is rendered: the grid key, or an older one that is still good. */
export function gridKey(p: ClipProject, clip: Clip, ctx: Ctx = DEFAULT_CTX): string {
  if (p.film.takes[baseOf(p, clip, false, ctx)]) return keyOf(p, clip, false, ctx);
  return older(p, clip, keyOf(p, clip, false, ctx), (flat, cx) => keyOf(p, clip, flat, cx), ctx);
}

/** A clip that a frame makes at the draft quality on its own, when it is shared with the film. */
export const isShared = (p: ClipProject, f: ClipFrame): boolean => p.film.q === 'Draft' && isSolo(p, f);

/** The key of the clip that is kept: a shared clip has the grid key, else the frame's own key. */
export function heldKey(p: ClipProject, clip: Clip, ctx: Ctx = DEFAULT_CTX): string {
  const k = gridKey(p, clip, ctx);
  if (p.film.renders[k] || clip.length > 1 || p.film.q !== 'Draft' || p.film.takes[baseOf(p, clip, false, ctx)]) return k;
  const o = ownHeld(p, clip[0]!, ctx);
  return p.film.renders[o] ? o : k;
}

/** The key of a frame's own preview. */
export function ownKey(p: ClipProject, f: ClipFrame, flat = false, ctx: Ctx = DEFAULT_CTX): string {
  return `p${sigOf(p, clipSpec(p, [f], { quality: 'Draft', flat, ctx }))}-${p.film.takes[`p${f.id}`] || 0}`;
}

/** The key of a frame's own preview, or of a clip it made when it stood alone, whichever has a render. */
export function ownHeld(p: ClipProject, f: ClipFrame, ctx: Ctx = DEFAULT_CTX): string {
  const k = older(p, [f], ownKey(p, f, false, ctx), (flat, cx) => ownKey(p, f, flat, cx), ctx);
  if (p.film.renders[k] || p.film.takes[`p${f.id}`]) return k;
  const alone = (cx: Ctx) => {
    const b = `c${sigOf(p, clipSpec(p, [f], { quality: 'Draft', ctx: cx }))}`;
    return `${b}-${p.film.takes[b] || 0}`;
  };
  return [alone(ctx), alone({ ...ctx, small: true })].find((o) => p.film.renders[o]) || k;
}

/** The key of a frame's preview: a shared clip, or its own key. */
export function pvKey(p: ClipProject, f: ClipFrame, ctx: Ctx = DEFAULT_CTX): string {
  return isShared(p, f) ? heldKey(p, [f], ctx) : ownHeld(p, f, ctx);
}

/** The render of a frame's preview, if it is there. */
export function previewFileOf(p: ClipProject, f: ClipFrame, ctx: Ctx = DEFAULT_CTX): string | undefined {
  return p.film.renders[pvKey(p, f, ctx)];
}

/** What a preview's seed counts from: the clip's key when shared, else the frame. */
export const pvCount = (p: ClipProject, f: ClipFrame): string => (isShared(p, f) ? baseOf(p, [f]) : `p${f.id}`);

/** The render of a clip that is made with its key, if it is there. */
export const rendered = (p: ClipProject, clip: Clip): string | undefined => p.film.renders[heldKey(p, clip)];

/**
 * The seed of a take. The seed of the clip before carries on from its last picture, else it comes from the key.
 * A preview counts its own take back, so its seed follows the picture it follows.
 */
export function seedOf(p: ClipProject, clip: Clip, key: string, k: string): number {
  const e = clip.at(-1)!.end;
  const base = e
    ? Number(e.seed) + (p.film.takes[k] || 0) - (k[0] === 'p' ? Number(e.pt) : 0)
    : hash(key);
  return base % 2 ** 48;
}
