import { assetById, chain, changeHolder, type Frame, type FramePlace, type Holder, type Place, type Project } from './project';
import type { Id, Link, Resolved } from './types';

function resolved(p: Project, holder: Holder, link: Link): Resolved | undefined {
  const asset = assetById(p, link.a);
  if (!asset) return undefined;
  const state = asset.states.find((s) => s.id === link.s) ?? asset.states[0]!;
  return {
    asset,
    state,
    look: state.look || asset.look || '',
    wear: state.wear ?? '',
    how: holder.how?.[asset.id] || link.how || asset.how || '',
    views: state.views,
    tall: state.tall ?? asset.tall,
    wide: state.wide ?? asset.wide,
    kg: state.kg ?? asset.kg,
  };
}

/** What a frame shows. A scene or the film shows what its frames do, every asset once. */
export function resolve(p: Project, at: Place): Resolved[] {
  const here = chain(p, at)[0]![1];
  const frames = at.level === 'frame' ? [here] : p.frames.filter((f) => at.level === 'film' || f.sc === at.id);
  const out = new Map<Id, Resolved>();
  for (const frame of frames)
    for (const link of frame.links) {
      const r = out.has(link.a) ? undefined : resolved(p, frame, link);
      if (r) out.set(link.a, r);
    }
  return [...out.values()];
}

function need(p: Project, assetId: Id, stateId?: Id) {
  const asset = assetById(p, assetId);
  if (!asset) throw new Error(`No asset ${assetId}`);
  const state = stateId === undefined ? asset.states[0]! : asset.states.find((s) => s.id === stateId);
  if (!state) throw new Error(`No state ${stateId} of ${asset.n}`);
  return { asset, state };
}

function withHow(h: Holder, assetId: Id, how: string | undefined): Holder {
  const map = { ...h.how };
  if (how) map[assetId] = how;
  else delete map[assetId];
  const out = { ...h, how: map };
  if (!Object.keys(map).length) delete (out as Holder).how;
  return out;
}

export function withLink(p: Project, at: FramePlace, assetId: Id, stateId?: Id): Project {
  const { asset, state } = need(p, assetId, stateId);
  return changeHolder(p, at, (h) => {
    const old = h.links.find((l) => l.a === assetId);
    const note = old?.how ?? h.how?.[assetId];
    const link: Link = { a: assetId, s: state.id, ...(note && { how: note }) };
    let links = old ? h.links.map((l) => (l === old ? link : l)) : [...h.links, link];
    if (asset.t === 'Background')
      links = links.filter((l) => l === link || assetById(p, l.a)?.t !== 'Background');
    return withHow({ ...h, links }, assetId, undefined);
  });
}

export function link(p: Project, at: FramePlace, assetId: Id, stateId?: Id): Project {
  const now = resolve(p, at).find((r) => r.asset.id === assetId);
  return withLink(p, at, assetId, stateId ?? now?.state.id);
}

export function unlink(p: Project, at: FramePlace, assetId: Id): Project {
  const own = chain(p, at)[0]![1].links.find((l) => l.a === assetId);
  if (!own) return p;
  return changeHolder(p, at, (h) => {
    const out = { ...h, links: h.links.filter((l) => l.a !== assetId) };
    return own.how ? withHow(out, assetId, own.how) : out;
  });
}

export function setState(p: Project, at: FramePlace, assetId: Id, stateId: Id): Project {
  return withLink(p, at, assetId, stateId);
}

export function setHow(p: Project, at: FramePlace, assetId: Id, how: string): Project {
  return changeHolder(p, at, (h) => {
    const own = h.links.find((l) => l.a === assetId);
    if (!own) return withHow(h, assetId, how);
    const link: Link = { a: own.a, s: own.s, ...(how && { how }) };
    return withHow({ ...h, links: h.links.map((l) => (l === own ? link : l)) }, assetId, undefined);
  });
}

export function framesUsing(p: Project, assetId: Id, stateId?: Id): Frame[] {
  return p.frames.filter((f) =>
    resolve(p, { level: 'frame', id: f.id }).some(
      (r) => r.asset.id === assetId && (stateId === undefined || r.state.id === stateId),
    ),
  );
}
