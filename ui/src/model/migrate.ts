import type { OldAsset, OldView, OldWords } from './old';
import { assetById, chain, type Frame, type Holder, type Project, type Scene } from './project';
import { withLink } from './links';
import type { Asset, Id, Link, State, Version, View } from './types';
import { wearOf, words } from './words';

type Loose = Record<string, any>;
type Ids = (prefix: 'a' | 's' | 'v') => Id;

const PICKS_VIEW = ['Character', 'Prop'];

const defined = <T extends object>(o: T): T =>
  Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined)) as T;

export const migrate = (input: unknown): Project => assetsOnFrames(toFormat2(input));

function toFormat2(input: unknown): Project {
  const data = input as Loose;
  if (data.v === 2) return data as Project;
  const d = structuredClone(data);
  let next = 1 + Math.max(0, ...[...(d.frames ?? []), ...(d.scenes ?? [])].map((x: Loose) => Number(x.id) || 0));
  const ids: Ids = (prefix) => `${prefix}${next++}`;

  const oldAssets: OldAsset[] = d.assets ?? [];
  const made = oldAssets.map((a) => toAsset(a, ids));
  const byName = new Map<string, Asset>();
  oldAssets.forEach((a, k) => byName.has(a.n) || byName.set(a.n, made[k]!));

  const film = toHolder(d.film ?? {}, byName);
  const scenes = (d.scenes ?? []).map((s: Loose) => toHolder(s, byName, true) as Scene);
  const frames = (d.frames ?? []).map((f: Loose) => toHolder(rekeyFrame(f, byName), byName) as Frame);
  let project: Project = {
    ...d,
    v: 2,
    film,
    scenes,
    frames,
    assets: made,
    nextId: next,
  };
  for (const frame of project.frames) project = pickStates(project, frame.id, byName);
  return project;
}

function toView(id: Id, v: OldView, multi: View['multi']): View {
  const { wear: _wear, ...rest } = v;
  return defined({ ...rest, id, n: v.n ?? '', multi }) as View;
}

function mainView(t: string, a: OldWords, id: Id): View[] {
  if (a.i === undefined) return [];
  const multi = t === 'Character' ? (a.one ? '' : 'body') : undefined;
  return [defined({ id, n: a.vn ?? '', i: a.i, multi, say: a.say, made: a.made }) as View];
}

const otherWear = (v: OldView, base: string) => {
  const w = (v.wear ?? '').trim();
  return w === base ? '' : w;
};

function toAsset(old: OldAsset, ids: Ids): Asset {
  const { i, vn, say, made, vs = [], vers, look, wear, room, one, ...rest } = old;
  const t = old.t;
  const base = wearOf(t, old);
  const own = words(t, old);
  const id = ids('a');

  const stateId = ids('s');
  const views = mainView(t, old, ids('v'));
  const others = new Map<string, OldView[]>();
  for (const v of vs) {
    const w = otherWear(v, base);
    if (!w) views.push(toView(ids('v'), v, v.multi));
    else others.set(w, [...(others.get(w) ?? []), v]);
  }
  const first = defined({ id: stateId, n: 'Default', wear: own.wear, views, room }) as State;

  const states = [first];
  const names = new Set([first.n]);
  for (const [w, list] of others) {
    let name = list[0]!.n || `State ${states.length + 1}`;
    for (let k = 2; names.has(name); k++) name = `${list[0]!.n || 'State'} ${k}`;
    names.add(name);
    const sid = ids('s');
    const mine = list.map((v, k) =>
      // a single picture of a character must say so, or it would count as a sheet
      toView(ids('v'), v, k === 0 && t === 'Character' ? (v.multi ?? '') : v.multi),
    );
    states.push({ id: sid, n: name, wear: w, views: mine });
  }

  if (vers) addVersions(t, states, vers, ids);

  return defined({
    ...rest,
    one: t === 'Character' ? undefined : one,
    id,
    look: own.look,
    oldLook: own.oldLook,
    states,
  }) as unknown as Asset;
}

function addVersions(t: string, states: State[], vers: OldWords[], ids: Ids) {
  const [first, ...others] = states as [State, ...State[]];
  const wears = new Set(others.map((s) => s.wear));
  const perState: Version[][] = states.map(() => []);

  for (const old of vers) {
    const base = wearOf(t, old);
    const moved = (v: OldView) => {
      const w = otherWear(v, base);
      return w && wears.has(w) ? w : '';
    };
    const list = old.vs ?? [];
    const rest = list
      .filter((v) => !moved(v))
      .map((v) => defined({ ...v, id: ids('v'), n: v.n ?? '' }) as View);
    perState[0]!.push(defined({ ...words(t, old), views: [...mainView(t, old, ids('v')), ...rest] }) as Version);
    others.forEach((s, k) => {
      const views = list.filter((v) => moved(v) === s.wear).map((v) => toView(ids('v'), v, v.multi));
      if (views.length) perState[k + 1]!.push(defined({ look: old.look, wear: s.wear, views }) as Version);
    });
  }

  first.vers = perState[0];
  others.forEach((s, k) => {
    const files = (v: View[]) => v.map((x) => x.i).join('|');
    const seen = new Map(perState[k + 1]!.map((v) => [files(v.views), v]));
    if ([...seen.keys()].some((key) => key !== files(s.views))) s.vers = [...seen.values()];
  });
}

function rekey<T>(o: Record<string, T>, byName: Map<string, Asset>): Record<string, T> {
  return Object.fromEntries(Object.entries(o).map(([k, v]) => [byName.get(k)?.id ?? k, v]));
}

function rekeyFrame(f: Loose, byName: Map<string, Asset>): Loose {
  const id = (name: string) => byName.get(name)?.id ?? name;
  if (f.with) for (const pic of Object.keys(f.with)) f.with[pic] = rekey(f.with[pic], byName);
  for (const fig of f.figs ?? []) fig.n = id(fig.n);
  const stage = f.stage;
  if (stage) {
    if (stage.who) stage.who = rekey(stage.who, byName);
    if (stage.out) stage.out = rekey(stage.out, byName);
    if (stage.spots?.w) stage.spots.w = rekey(stage.spots.w, byName);
    if (stage.sel) stage.sel = id(stage.sel);
    if (stage.n) stage.n = id(stage.n);
  }
  return f;
}

/** setFirst: a scene names its set before everything else, a frame after its own people and things. */
function toHolder(h: Loose, byName: Map<string, Asset>, setFirst = false): Holder {
  const linked: Link[] = [];
  const add = (asset: Asset) => {
    if (!linked.some((l) => l.a === asset.id)) linked.push({ a: asset.id, s: asset.states[0]!.id });
  };
  for (const key of ['chars', 'refs']) {
    if (!h[key]) continue;
    const unknown = h[key].filter((name: string) => {
      const asset = byName.get(name);
      if (asset) add(asset);
      return !asset;
    });
    if (unknown.length) h[key] = unknown;
    else delete h[key];
  }

  const set = byName.get(h.d?.art?.set);
  if (set) {
    const at = linked.findIndex((l) => l.a === set.id);
    if (at >= 0) linked.splice(at, 1);
    const firstBg = linked.findIndex((l) =>
      [...byName.values()].some((a) => a.id === l.a && a.t === 'Background'),
    );
    linked.splice(setFirst ? 0 : firstBg < 0 ? linked.length : firstBg, 0, { a: set.id, s: set.states[0]!.id });
    delete h.d.art.set;
  }

  if (h.skip) h.skip = h.skip.map((name: string) => byName.get(name)?.id ?? name);
  if (h.how) {
    h.how = rekey(h.how, byName);
    for (const link of linked) {
      if (h.how[link.a] === undefined) continue;
      link.how = h.how[link.a];
      delete h.how[link.a];
    }
    if (!Object.keys(h.how).length) delete h.how;
  }
  return { ...h, links: linked };
}

/** Earlier films linked assets to a scene or the whole film too, and a frame could skip them. */
function shownIn(p: Project, frame: number): Link[] {
  const levels = chain(p, { level: 'frame', id: frame });
  const how = levels[0]![1].how;
  const seen = new Set<Id>();
  const out: Link[] = [];
  let background = false;
  for (const [, holder] of levels) {
    for (const link of holder.links) {
      const asset = assetById(p, link.a);
      if (!asset || seen.has(link.a)) continue;
      seen.add(link.a);
      if (asset.t === 'Background') {
        if (background) continue;
        background = true;
      }
      const note = how?.[link.a] || link.how;
      out.push({ ...link, ...(note && { how: note }) });
    }
    for (const id of (holder.skip as Id[] | undefined) ?? []) seen.add(id);
  }
  return out;
}

const emptied = <T extends Holder>(h: T): T => (h.links.length ? { ...h, links: [] } : h);

function assetsOnFrames(p: Project): Project {
  if (![p.film, ...p.scenes].some((h) => h.links.length) && !p.frames.some((f) => f.skip)) return p;
  const frames = p.frames.map((f) => {
    const { skip: _skip, how, ...rest } = f;
    const links = shownIn(p, f.id);
    const notes = Object.entries(how ?? {}).filter(([id]) => !links.some((l) => l.a === id));
    return { ...rest, links, ...(notes.length && { how: Object.fromEntries(notes) }) } as Frame;
  });
  return { ...p, film: emptied(p.film), scenes: p.scenes.map(emptied), frames };
}

function pickStates(p: Project, frameId: number, byName: Map<string, Asset>): Project {
  const frame = p.frames.find((f) => f.id === frameId)!;
  const vw = frame.vw as Record<string, string> | undefined;
  if (vw === undefined) return p;
  let out: Project = { ...p, frames: p.frames.map((f) => (f.id === frameId ? without(f, 'vw') : f)) };
  for (const [name, file] of Object.entries(vw)) {
    const asset = byName.get(name);
    if (!asset || !PICKS_VIEW.includes(asset.t)) continue;
    const state = asset.states.slice(1).find((s) => s.views.some((v) => v.i === file));
    const at = { level: 'frame', id: frameId } as const;
    // only for what the frame shows: a leftover choice must not put somebody into it
    if (state && shownIn(out, frameId).some((l) => l.a === asset.id))
      out = withLink(out, at, asset.id, state.id);
  }
  return out;
}

function without(f: Frame, key: string): Frame {
  const copy = { ...f };
  delete copy[key];
  return copy;
}
