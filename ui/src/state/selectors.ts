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

const firstFile = (p: Project, file: string) => (p.film.moved as Record<string, string> | undefined)?.[file] || file;
export const mainPicture = (p: Project, r: Resolved): string | undefined => {
  const file = r.views[0]?.i;
  return file && firstFile(p, file);
};

/** True when the picture of the frame was made with another picture of this asset. */
export function changedSince(p: Project, frame: number, r: Resolved): boolean {
  const f = p.frames.find((x) => x.id === frame);
  const was = (f?.with as Record<string, Record<string, string>> | undefined)?.[f?.img as string]?.[r.asset.id];
  const now = mainPicture(p, r);
  return !!was && !!now && firstFile(p, was) !== now;
}

const ofScene = perProject((p, id) => p.frames.filter((f) => f.sc === Number(id)));
export const framesOfScene = (p: Project, scene: number): Frame[] => ofScene(p, String(scene));

const using = perProject((p, key) => {
  const [asset, state] = key.split(' ') as [Id, Id?];
  return framesUsing(p, asset, state || undefined);
});
export const framesUsingState = (p: Project, asset: Id, state?: Id): Frame[] => using(p, `${asset} ${state ?? ''}`);

export type Signature = (p: Project, frame: Frame) => string;

export function isOutdated(p: Project, frame: Frame, signature?: Signature): boolean {
  const img = frame.img as string | undefined;
  if (!img) return false;
  const made = (frame.made as Record<string, string> | undefined)?.[img];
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
