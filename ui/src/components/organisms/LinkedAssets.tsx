/* What a film, a scene or a frame uses, by type. Each entry is a state of an asset; the nearest link wins. One section for all three. */
import { memo, useState, type ReactNode } from 'react';
import type { DataProps } from '../atoms';
import { holderOf, type AssetType, type Id, type Place, type Project, type Resolved } from '../../model';
import { resolvedAt, shallow, useFileSrc, useFilm, useFilmActions, useResolved, useSelectionActions } from '../../state';
import { AssetPicker } from './AssetPicker';
import { ReferenceList } from './ReferenceList';
import type { Reference, TileInfo } from '../molecules';

const KINDS: [AssetType, string][] = [
  ['Character', 'Characters'], ['Background', 'Backgrounds'], ['Prop', 'Props'], ['Light', 'Light'],
  ['Style', 'Styles'], ['Sound', 'Sound'], ['Map', 'Maps'], ['Other', 'Other'],
];
/* what the picture model takes, so only these have a note about how to use them */
const NOTED: AssetType[] = ['Character', 'Background', 'Prop', 'Light', 'Style'];
const NAMES: Record<Place['level'], string> = { film: 'Film', scene: 'Scene', frame: 'Frame' };

export interface LinkedAction {
  label: string;
  onClick: () => void;
}

export interface LinkedAssetsProps extends DataProps {
  at: Place;
  /** Shown above a kind, e.g. the like-frames of a frame. */
  before?: (type: AssetType) => ReactNode;
  /** More ways to add an asset of a kind, e.g. a new one or the library; `added` gets the one that is chosen. */
  actions?: (type: AssetType, added: (asset: Id, state?: Id) => void) => LinkedAction[];
  className?: string;
}

/** The place that the one given inherits from: a scene the film, a frame its scene. */
function parentOf(p: Project, at: Place): Place | undefined {
  if (at.level === 'film') return undefined;
  if (at.level === 'scene') return { level: 'film' };
  const sc = p.frames.find((f) => f.id === at.id)?.sc;
  return sc === undefined ? undefined : { level: 'scene', id: sc };
}

const tile = (r: Pick<Resolved, 'asset' | 'views'>, src: (i: string | undefined) => string): TileInfo => ({
  id: r.asset.id,
  name: r.asset.n,
  image: r.asset.t === 'Sound' ? undefined : src(r.views[0]?.i),
  sheet: r.asset.t === 'Character' && r.views[0]?.multi === 'body',
  sound: r.asset.t === 'Sound',
});

export const LinkedAssets = memo(function LinkedAssets({ at, before, actions, className, ...rest }: LinkedAssetsProps) {
  return (
    <div className={className} {...rest}>
      {KINDS.map(([type, title]) => (
        <div key={type}>
          {before?.(type)}
          <Group at={at} type={type} title={at.level === 'scene' && type === 'Background' ? 'Set' : title} actions={actions} />
        </div>
      ))}
    </div>
  );
});

const Group = memo(function Group({ at, type, title, actions }: { at: Place; type: AssetType; title: string; actions?: LinkedAssetsProps['actions'] }) {
  const src = useFileSrc();
  const film = useFilmActions();
  const { openAsset } = useSelectionActions();
  const refs = useResolved(at).filter((r) => r.asset.t === type);
  // a frame gives each link its own note; what comes from above stands behind it, dim
  const own = useFilm((s) => {
    const h = holderOf(s.project, at);
    return Object.fromEntries(refs.map((r) => [r.asset.id, h?.links.find((l) => l.a === r.asset.id)?.how ?? h?.how?.[r.asset.id] ?? '']));
  }, shallow);
  const [adding, setAdding] = useState(false);
  if (type === 'Other' && !refs.length) return null;
  const hows = at.level === 'frame' && NOTED.includes(type);

  const items: Reference[] = refs.map((r) => ({
    ...tile(r, src),
    notes: [...(r.from === at.level ? [] : [`From ${NAMES[r.from].toLowerCase()}`]), ...(r.views.length > 1 ? [`${r.views.length} views`] : [])],
    states: r.asset.states,
    stateId: r.state.id,
    how: own[r.asset.id],
    hint: own[r.asset.id] ? '' : r.how,
    // the place behind an inherited background would be empty
    fixed: type === 'Background' && r.from !== at.level,
  }));
  return (
    <ReferenceList
      title={title}
      items={items}
      adding={adding}
      onToggleAdd={() => setAdding((a) => !a)}
      picker={<Picker at={at} type={type} done={() => setAdding(false)} extra={actions?.(type, (a, s) => { film.link(at, a, s); setAdding(false); })} />}
      onOpen={(a) => openAsset(a, refs.find((r) => r.asset.id === a)?.state.id)}
      onRemove={(a) => film.unlink(at, a)}
      onState={(a, s) => film.setState(at, a, s)}
      onHow={hows ? (a, how) => film.setHow(at, a, how, { merge: `how:${at.level}:${a}` }) : undefined}
      data-type={type}
    />
  );
});

/** First the asset, then its state when it has more than one. */
function Picker({ at, type, done, extra }: { at: Place; type: AssetType; done: () => void; extra?: { label: string; onClick: () => void }[] }) {
  const src = useFileSrc();
  const film = useFilmActions();
  const assets = useFilm((s) => {
    const used = new Set(resolvedAt(s.project, at).map((r) => r.asset.id));
    return s.project.assets.filter((a) => a.t === type && !used.has(a.id));
  }, shallow);
  // which of them the place above would give, and from where
  const above = useFilm((s) => {
    const parent = parentOf(s.project, at);
    if (!parent) return {};
    return Object.fromEntries(resolvedAt(s.project, parent).map((r) => [r.asset.id, NAMES[r.from].toLowerCase()]));
  }, shallow);
  const [picked, setPicked] = useState<string | null>(null);
  const asset = assets.find((a) => a.id === picked);
  const add = (a: string, state?: string) => {
    film.link(at, a, state);
    done();
  };
  if (asset)
    return (
      <AssetPicker
        data-states={asset.id}
        assets={asset.states.map((s) => ({ ...tile({ asset, views: s.views }, src), id: s.id, name: s.n, notes: [asset.n] }))}
        onPick={(s) => add(asset.id, s)}
      />
    );
  return (
    <AssetPicker
      assets={assets.map((a) => ({ ...tile({ asset: a, views: a.states[0]!.views }, src), ...(above[a.id] && { notes: [`From ${above[a.id]}`] }) }))}
      onPick={(a) => (assets.find((x) => x.id === a)!.states.length > 1 ? setPicked(a) : add(a))}
      actions={extra}
    />
  );
}
