import { seedOfFilm } from '../../../model/seed';
import { hash } from '../../stage/hash';
import { isSolo } from './frames';
import { sentOf } from './sources';
import { clipSpec } from './request';
import { DEFAULT_CTX, type Clip, type ClipFrame, type ClipProject, type ClipSpec, type Ctx } from './types';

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

export function baseOf(p: ClipProject, clip: Clip, flat = false, ctx: Ctx = DEFAULT_CTX): string {
  return `c${sigOf(p, clipSpec(p, clip, { quality: p.film.q, flat, ctx: { ...ctx, sizes: false } }))}`;
}

export function keyOf(p: ClipProject, clip: Clip, flat = false, ctx: Ctx = DEFAULT_CTX): string {
  const b = baseOf(p, clip, flat, ctx);
  return `${b}-${p.film.takes[b] || 0}`;
}

const hasViews = (p: ClipProject, clip: Clip): boolean =>
  sentOf(p, clip, false).img.some((pic) => pic.L.some((x) => x.v.length > 1));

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

export function gridKey(p: ClipProject, clip: Clip, ctx: Ctx = DEFAULT_CTX): string {
  if (p.film.takes[baseOf(p, clip, false, ctx)]) return keyOf(p, clip, false, ctx);
  return older(p, clip, keyOf(p, clip, false, ctx), (flat, cx) => keyOf(p, clip, flat, cx), ctx);
}

export const isShared = (p: ClipProject, f: ClipFrame): boolean => p.film.q === 'Draft' && isSolo(p, f);

export function heldKey(p: ClipProject, clip: Clip, ctx: Ctx = DEFAULT_CTX): string {
  const k = gridKey(p, clip, ctx);
  if (p.film.renders[k] || clip.length > 1 || p.film.q !== 'Draft' || p.film.takes[baseOf(p, clip, false, ctx)]) return k;
  const o = ownHeld(p, clip[0]!, ctx);
  return p.film.renders[o] ? o : k;
}

export function ownKey(p: ClipProject, f: ClipFrame, flat = false, ctx: Ctx = DEFAULT_CTX): string {
  return `p${sigOf(p, clipSpec(p, [f], { quality: 'Draft', flat, ctx }))}-${p.film.takes[`p${f.id}`] || 0}`;
}

export function ownHeld(p: ClipProject, f: ClipFrame, ctx: Ctx = DEFAULT_CTX): string {
  const k = older(p, [f], ownKey(p, f, false, ctx), (flat, cx) => ownKey(p, f, flat, cx), ctx);
  if (p.film.renders[k] || p.film.takes[`p${f.id}`]) return k;
  const alone = (cx: Ctx) => {
    const b = `c${sigOf(p, clipSpec(p, [f], { quality: 'Draft', ctx: cx }))}`;
    return `${b}-${p.film.takes[b] || 0}`;
  };
  return [alone(ctx), alone({ ...ctx, small: true })].find((o) => p.film.renders[o]) || k;
}

export function pvKey(p: ClipProject, f: ClipFrame, ctx: Ctx = DEFAULT_CTX): string {
  return isShared(p, f) ? heldKey(p, [f], ctx) : ownHeld(p, f, ctx);
}

export function previewFileOf(p: ClipProject, f: ClipFrame, ctx: Ctx = DEFAULT_CTX): string | undefined {
  return p.film.renders[pvKey(p, f, ctx)];
}

export const pvCount = (p: ClipProject, f: ClipFrame): string => (isShared(p, f) ? baseOf(p, [f]) : `p${f.id}`);

export const rendered = (p: ClipProject, clip: Clip): string | undefined => p.film.renders[heldKey(p, clip)];

export function seedOf(p: ClipProject, clip: Clip, key: string, k: string): number {
  const e = clip.at(-1)!.end;
  if (e) return (Number(e.seed) + (p.film.takes[k] || 0) - (k[0] === 'p' ? Number(e.pt) : 0)) % 2 ** 48;
  const seeds = p.film.seeds ?? {};
  if (seeds[key] !== undefined) return seeds[key];
  if (p.film.renders[key]) return hash(key) % 2 ** 48; // rendered before the film had one number
  // the same clip again: the next number that it did not have yet
  const same = key.slice(0, key.lastIndexOf('-') + 1);
  const had = Object.keys(seeds).filter((x) => x.startsWith(same)).map((x) => seeds[x]);
  let seed = seedOfFilm(p.film);
  while (had.includes(seed)) seed += 1;
  return seed;
}
