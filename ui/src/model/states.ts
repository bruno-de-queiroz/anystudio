/** Changing assets, their states, views and versions. Every function returns a new project. */
import { assetById, changeHolders, newId, type Holder, type Project } from './project';
import type { Asset, AssetType, Id, State, Version, View } from './types';

function needAsset(p: Project, assetId: Id): Asset {
  const asset = assetById(p, assetId);
  if (!asset) throw new Error(`No asset ${assetId}`);
  return asset;
}

function needState(p: Project, assetId: Id, stateId: Id): State {
  const state = needAsset(p, assetId).states.find((s) => s.id === stateId);
  if (!state) throw new Error(`No state ${stateId}`);
  return state;
}

function changeAsset(p: Project, assetId: Id, change: (a: Asset) => Asset): Project {
  needAsset(p, assetId);
  return { ...p, assets: p.assets.map((a) => (a.id === assetId ? change(a) : a)) };
}

function changeState(p: Project, assetId: Id, stateId: Id, change: (s: State) => State): Project {
  needState(p, assetId, stateId);
  return changeAsset(p, assetId, (a) => ({
    ...a,
    states: a.states.map((s) => (s.id === stateId ? change(s) : s)),
  }));
}

/** Drops keys that were set to undefined, so that "take away" leaves no trace. */
const tidy = <T extends object>(o: T): T =>
  Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined)) as T;

/** Moves one item of a list to a new place. */
function move<T>(list: T[], from: number, to: number): T[] {
  const out = [...list];
  const [item] = out.splice(from, 1);
  out.splice(Math.max(0, Math.min(out.length, to)), 0, item!);
  return out;
}

/* ---------- states ---------- */

export type StateFields = Partial<Pick<State, 'n' | 'wear' | 'note' | 'look' | 'tall' | 'wide' | 'kg' | 'room'>>;

function freeName(asset: Asset, name: string): string {
  const taken = new Set(asset.states.map((s) => s.n));
  if (!taken.has(name)) return name;
  let k = 2;
  while (taken.has(`${name} ${k}`)) k++;
  return `${name} ${k}`;
}

export function addState(p: Project, assetId: Id, fields: StateFields & { n: string }): { project: Project; id: Id } {
  const asset = needAsset(p, assetId);
  const [id, counted] = newId(p, 's');
  const state = tidy({ ...fields, id, n: freeName(asset, fields.n), views: [] }) as State;
  return { project: changeAsset(counted, assetId, (a) => ({ ...a, states: [...a.states, state] })), id };
}

/** A copy with the same words and pictures, after the one it was made from. Versions are not copied. */
export function duplicateState(p: Project, assetId: Id, stateId: Id, name?: string): { project: Project; id: Id } {
  const asset = needAsset(p, assetId);
  const from = needState(p, assetId, stateId);
  let [id, out] = newId(p, 's');
  const views = from.views.map((v) => {
    const [vid, next] = newId(out, 'v');
    out = next;
    return { ...v, id: vid };
  });
  const { vers: _vers, ...rest } = from;
  const copy: State = { ...rest, id, n: freeName(asset, name ?? from.n), views };
  const at = asset.states.findIndex((s) => s.id === stateId) + 1;
  const project = changeAsset(out, assetId, (a) => ({
    ...a,
    states: [...a.states.slice(0, at), copy, ...a.states.slice(at)],
  }));
  return { project, id };
}

/** Name, wardrobe, note, look, size. A field given as undefined is taken away. */
export function updateState(p: Project, assetId: Id, stateId: Id, fields: StateFields): Project {
  return changeState(p, assetId, stateId, (s) => tidy({ ...s, ...fields }));
}

export const renameState = (p: Project, assetId: Id, stateId: Id, n: string): Project =>
  updateState(p, assetId, stateId, { n });

/** Every link to the removed state moves to the replacement. The last state stays. */
export function removeState(p: Project, assetId: Id, stateId: Id, replacement?: Id): Project {
  const asset = needAsset(p, assetId);
  needState(p, assetId, stateId);
  if (asset.states.length < 2) throw new Error('An asset keeps at least one state');
  const to = replacement ?? asset.states.find((s) => s.id !== stateId)!.id;
  if (to === stateId) throw new Error('The replacement must be another state');
  needState(p, assetId, to);
  const without = changeAsset(p, assetId, (a) => ({ ...a, states: a.states.filter((s) => s.id !== stateId) }));
  return changeHolders(without, (h) => ({
    ...h,
    links: h.links.map((l) => (l.a === assetId && l.s === stateId ? { ...l, s: to } : l)),
  }));
}

/** The first state is the default, so place 0 makes a state the default. Links keep their state. */
export function moveState(p: Project, assetId: Id, stateId: Id, to: number): Project {
  needState(p, assetId, stateId);
  return changeAsset(p, assetId, (a) => ({
    ...a,
    states: move(a.states, a.states.findIndex((s) => s.id === stateId), to),
  }));
}

export const makeDefault = (p: Project, assetId: Id, stateId: Id): Project => moveState(p, assetId, stateId, 0);

/* ---------- views ---------- */

export function addView(p: Project, assetId: Id, stateId: Id, view: Omit<View, 'id'>): { project: Project; id: Id } {
  const [id, counted] = newId(p, 'v');
  const project = changeState(counted, assetId, stateId, (s) => ({ ...s, views: [...s.views, { ...view, id }] }));
  return { project, id };
}

export function updateView(p: Project, assetId: Id, stateId: Id, viewId: Id, fields: Partial<Omit<View, 'id'>>): Project {
  return changeState(p, assetId, stateId, (s) => ({
    ...s,
    views: s.views.map((v) => (v.id === viewId ? tidy({ ...v, ...fields }) : v)),
  }));
}

export function removeView(p: Project, assetId: Id, stateId: Id, viewId: Id): Project {
  return changeState(p, assetId, stateId, (s) => ({ ...s, views: s.views.filter((v) => v.id !== viewId) }));
}

/** Place 0 makes a view the main one. */
export function moveView(p: Project, assetId: Id, stateId: Id, viewId: Id, to: number): Project {
  return changeState(p, assetId, stateId, (s) => {
    const from = s.views.findIndex((v) => v.id === viewId);
    return from < 0 ? s : { ...s, views: move(s.views, from, to) };
  });
}

/* ---------- versions: former views and words of one state ---------- */

/** The state as it is now, as a version. */
function versionOf(asset: Asset, s: State): Version {
  return tidy({ look: s.look ?? asset.look, wear: s.wear, views: structuredClone(s.views) });
}

/** The main file tells which version is in use. */
const sameAs = (s: State) => (v: Version) => v.views[0]?.i === s.views[0]?.i;

/** The state's versions with its current form written into them. */
function kept(asset: Asset, s: State): Version[] {
  const list = [...(s.vers ?? [])];
  const at = list.findIndex(sameAs(s));
  if (at < 0) list.push(versionOf(asset, s));
  else list[at] = versionOf(asset, s);
  return list;
}

export function keepVersion(p: Project, assetId: Id, stateId: Id): Project {
  const asset = needAsset(p, assetId);
  return changeState(p, assetId, stateId, (s) => ({ ...s, vers: kept(asset, s) }));
}

/** The state takes the look, clothes and views of a version; what it had is kept as a version. */
export function restoreVersion(p: Project, assetId: Id, stateId: Id, index: number): Project {
  const asset = needAsset(p, assetId);
  const v = needState(p, assetId, stateId).vers?.[index];
  if (!v) throw new Error(`No version ${index}`);
  return changeState(p, assetId, stateId, (s) =>
    tidy({
      ...s,
      vers: kept(asset, s),
      look: v.look && v.look !== asset.look ? v.look : undefined,
      wear: v.wear,
      views: structuredClone(v.views),
    }),
  );
}

/** Deleting the version in use puts the one next to it in its place. */
export function deleteVersion(p: Project, assetId: Id, stateId: Id, index: number): Project {
  const s = needState(p, assetId, stateId);
  const v = s.vers?.[index];
  if (!v || s.vers!.length < 2) throw new Error(`Version ${index} can't be deleted`);
  const used = sameAs(s)(v);
  const out = used ? restoreVersion(p, assetId, stateId, index ? index - 1 : 1) : p;
  return changeState(out, assetId, stateId, (now) => {
    const vers = now.vers!.filter((x) => x.views[0]?.i !== v.views[0]?.i);
    return tidy({ ...now, vers: vers.length ? vers : undefined });
  });
}

/* ---------- assets ---------- */

function freeAssetName(p: Project, name: string, self?: Id): string {
  const n = name.trim();
  if (!n) throw new Error('An asset needs a name.');
  if (p.assets.some((a) => a.n === n && a.id !== self)) throw new Error('That name is already used. Choose another.');
  return n;
}

export function addAsset(
  p: Project,
  fields: Omit<Asset, 'id' | 'states'>,
  views: Omit<View, 'id'>[] = [],
  state: StateFields = {},
): { project: Project; id: Id } {
  const n = freeAssetName(p, fields.n);
  let [id, out] = newId(p, 'a');
  const [stateId, counted] = newId(out, 's');
  out = counted;
  const list = views.map((v) => {
    const [vid, next] = newId(out, 'v');
    out = next;
    return { ...v, id: vid };
  });
  const asset: Asset = { ...fields, n, id, states: [tidy({ n: 'Default', ...state, id: stateId, views: list }) as State] };
  return { project: { ...out, assets: [...out.assets, asset] }, id };
}

export type AssetFields = Partial<Pick<Asset, 'look' | 'how' | 'tall' | 'wide' | 'kg'>> & { t?: AssetType };

export function updateAsset(p: Project, assetId: Id, fields: AssetFields): Project {
  return changeAsset(p, assetId, (a) => tidy({ ...a, ...fields }));
}

/** Links use ids, so only the name changes, and the library folder that is named after it. */
export function renameAsset(p: Project, assetId: Id, name: string): Project {
  const old = needAsset(p, assetId).n;
  const n = freeAssetName(p, name, assetId);
  return {
    ...p,
    assets: p.assets.map((a) => ({
      ...a,
      ...(a.id === assetId && { n }),
      ...((a as { dir?: string }).dir === old && { dir: n }),
    })),
  };
}

type Loose = Record<string, any>;

/** Everything about one asset leaves a holder: links, skips, notes and what the 3D stage kept. */
function forget(h: Holder, id: Id): Holder {
  const out: Loose = structuredClone(h);
  out.links = out.links.filter((l: { a: Id }) => l.a !== id);
  if (out.skip) out.skip = out.skip.filter((x: Id) => x !== id);
  for (const map of [out.how, out.stage?.who, out.stage?.out, out.stage?.spots?.w, ...Object.values(out.with ?? {})])
    if (map) delete (map as Loose)[id];
  if (out.figs) out.figs = out.figs.filter((g: { n: string }) => g.n !== id);
  if (out.stage?.sel === id) out.stage.sel = '';
  if (out.stage?.n === id) delete out.stage;
  return out as Holder;
}

export function removeAsset(p: Project, assetId: Id): Project {
  needAsset(p, assetId);
  return changeHolders({ ...p, assets: p.assets.filter((a) => a.id !== assetId) }, (h) => forget(h, assetId));
}
