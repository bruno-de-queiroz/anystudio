/** All reading and changing of links goes through here. The rules are in docs/STRUCTURE.md. */
import { assetById, chain, changeHolder, type Frame, type Holder, type Place, type Project } from './project';
import type { Id, Link, Resolved } from './types';

/**
 * The assets a place uses, its own first. The nearest link wins, a holder's `skip` hides what
 * comes from above it, and only one background is left.
 */
export function resolve(p: Project, at: Place): Resolved[] {
  const levels = chain(p, at);
  const here = levels[0]![1];
  const seen = new Set<Id>();
  const out: Resolved[] = [];
  let background = false;
  for (const [from, holder] of levels) {
    for (const link of holder.links) {
      const asset = assetById(p, link.a);
      if (!asset || seen.has(link.a)) continue;
      seen.add(link.a);
      if (asset.t === 'Background') {
        if (background) continue;
        background = true;
      }
      const state = asset.states.find((s) => s.id === link.s) ?? asset.states[0]!;
      out.push({
        asset,
        state,
        look: state.look || asset.look || '',
        wear: state.wear ?? '',
        how: here.how?.[asset.id] || link.how || asset.how || '',
        views: state.views,
        tall: state.tall ?? asset.tall,
        wide: state.wide ?? asset.wide,
        kg: state.kg ?? asset.kg,
        from,
      });
    }
    for (const id of holder.skip ?? []) seen.add(id);
  }
  return out;
}

function need(p: Project, assetId: Id, stateId?: Id) {
  const asset = assetById(p, assetId);
  if (!asset) throw new Error(`No asset ${assetId}`);
  const state = stateId === undefined ? asset.states[0]! : asset.states.find((s) => s.id === stateId);
  if (!state) throw new Error(`No state ${stateId} of ${asset.n}`);
  return { asset, state };
}

/** The holder with one how-to-use note set or taken away. */
function withHow(h: Holder, assetId: Id, how: string | undefined): Holder {
  const map = { ...h.how };
  if (how) map[assetId] = how;
  else delete map[assetId];
  const out = { ...h, how: map };
  if (!Object.keys(map).length) delete (out as Holder).how;
  return out;
}

/** The place's own link to this state, made or changed. For a background it replaces the other own one. */
export function withLink(p: Project, at: Place, assetId: Id, stateId?: Id): Project {
  const { asset, state } = need(p, assetId, stateId);
  return changeHolder(p, at, (h) => {
    const old = h.links.find((l) => l.a === assetId);
    const note = old?.how ?? h.how?.[assetId];
    const link: Link = { a: assetId, s: state.id, ...(note && { how: note }) };
    let links = old ? h.links.map((l) => (l === old ? link : l)) : [...h.links, link];
    if (asset.t === 'Background')
      links = links.filter((l) => l === link || assetById(p, l.a)?.t !== 'Background');
    const out = withHow({ ...h, links }, assetId, undefined);
    if (out.skip) out.skip = out.skip.filter((id) => id !== assetId);
    return out;
  });
}

/** Puts an asset into the film, a scene or a frame. Without a state: the one it has here, else the default. */
export function link(p: Project, at: Place, assetId: Id, stateId?: Id): Project {
  const now = resolve(p, at).find((r) => r.asset.id === assetId);
  return withLink(p, at, assetId, stateId ?? now?.state.id);
}

/** Takes out the place's own link. An asset that only comes from above is left out with `skip`. */
export function unlink(p: Project, at: Place, assetId: Id): Project {
  const own = chain(p, at)[0]![1].links.find((l) => l.a === assetId);
  if (own)
    return changeHolder(p, at, (h) => {
      const out = { ...h, links: h.links.filter((l) => l.a !== assetId) };
      // the note is kept, for when the asset comes back
      return own.how ? withHow(out, assetId, own.how) : out;
    });
  if (!resolve(p, at).some((r) => r.asset.id === assetId)) return p;
  return changeHolder(p, at, (h) => ({ ...h, skip: [...(h.skip ?? []), assetId] }));
}

/** Another state here. An inherited asset gets its own link, which wins. */
export function setState(p: Project, at: Place, assetId: Id, stateId: Id): Project {
  return withLink(p, at, assetId, stateId);
}

/** How to use an asset here; empty takes the note away. */
export function setHow(p: Project, at: Place, assetId: Id, how: string): Project {
  return changeHolder(p, at, (h) => {
    const own = h.links.find((l) => l.a === assetId);
    if (!own) return withHow(h, assetId, how);
    const link: Link = { a: own.a, s: own.s, ...(how && { how }) };
    return withHow({ ...h, links: h.links.map((l) => (l === own ? link : l)) }, assetId, undefined);
  });
}

/** The frames that show an asset, in one state or in any. */
export function framesUsing(p: Project, assetId: Id, stateId?: Id): Frame[] {
  return p.frames.filter((f) =>
    resolve(p, { level: 'frame', id: f.id }).some(
      (r) => r.asset.id === assetId && (stateId === undefined || r.state.id === stateId),
    ),
  );
}
