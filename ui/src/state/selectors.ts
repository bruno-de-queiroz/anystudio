/** Values worked out from a project, kept per project object: the same input gives the same result. */
import { framesUsing, resolve, type Frame, type Id, type Place, type Project, type Resolved } from '../model';

function perProject<T>(make: (p: Project, key: string) => T) {
  const cache = new WeakMap<Project, Map<string, T>>();
  return (p: Project, key: string): T => {
    let map = cache.get(p);
    if (!map) cache.set(p, (map = new Map()));
    if (!map.has(key)) map.set(key, make(p, key));
    return map.get(key)!;
  };
}

const placeKey = (at: Place) => (at.level === 'film' ? 'film' : `${at.level}:${at.id}`);
const placeOf = (key: string): Place => {
  const [level, id] = key.split(':');
  return level === 'film' ? { level } : { level: level as 'scene' | 'frame', id: Number(id) };
};

const resolved = perProject((p, key) => {
  const at = placeOf(key);
  // a frame or scene that was just deleted can still be asked for
  const there = at.level === 'film' || (at.level === 'frame' ? p.frames : p.scenes).some((h) => h.id === at.id);
  return there ? resolve(p, at) : [];
});
export const resolvedAt = (p: Project, at: Place): Resolved[] => resolved(p, placeKey(at));

/**
 * A new project gives new Resolved objects; this tells whether they say the same. The asset counts by
 * name and type only, so that another state of it changing draws nothing. Read the rest with useAsset.
 */
export function sameResolved(a: Resolved[], b: Resolved[]): boolean {
  return (
    a === b ||
    (a.length === b.length &&
      a.every((x, i) => {
        const y = b[i]!;
        return (
          x.asset.id === y.asset.id && x.asset.n === y.asset.n && x.asset.t === y.asset.t && x.state === y.state &&
          x.look === y.look && x.how === y.how && x.from === y.from &&
          x.tall === y.tall && x.wide === y.wide && x.kg === y.kg
        );
      }))
  );
}

const ofScene = perProject((p, id) => p.frames.filter((f) => f.sc === Number(id)));
export const framesOfScene = (p: Project, scene: number): Frame[] => ofScene(p, String(scene));

const using = perProject((p, key) => {
  const [asset, state] = key.split(' ') as [Id, Id?];
  return framesUsing(p, asset, state || undefined);
});
export const framesUsingState = (p: Project, asset: Id, state?: Id): Frame[] => using(p, `${asset} ${state ?? ''}`);

/** What a frame's picture was made from, when the ported prompt code can say it. */
export type Signature = (p: Project, frame: Frame) => string;

/** As isOld in engine.js: a made picture is compared by signature, any other one by its mark. */
export function isOutdated(p: Project, frame: Frame, signature?: Signature): boolean {
  const img = frame.img as string | undefined;
  if (!img) return false;
  const made = (frame.made as Record<string, string> | undefined)?.[img];
  // the old app kept the signature as a number
  return made && signature ? String(made) !== signature(p, frame) : !!frame.old;
}

const marks = new WeakMap<Signature, ReturnType<typeof perProject<ReadonlySet<number>>>>();
const byMark: Signature = () => '';
export function outdatedFrames(p: Project, signature?: Signature): ReadonlySet<number> {
  const key = signature ?? byMark;
  let cached = marks.get(key);
  if (!cached)
    marks.set(key, (cached = perProject((q) => new Set(q.frames.filter((f) => isOutdated(q, f, signature)).map((f) => f.id)))));
  return cached(p, '');
}
