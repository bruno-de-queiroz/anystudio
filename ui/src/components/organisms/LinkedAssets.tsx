import { useRouter } from '@tanstack/react-router';
import { memo, useState, type ReactNode } from 'react';
import { cx, type DataProps } from '../atoms';
import { holderOf, type AssetType, type Place, type Project, type Resolved } from '../../model';
import { changedSince, resolvedAt, shallow, useAssetMore, useFileSrc, useFilm, useFilmActions, useResolved, useSelectionActions } from '../../state';
import { AssetPicker } from './AssetPicker';
import { ReferenceList } from './ReferenceList';
import type { Reference, TileInfo } from '../molecules';

const KINDS: [AssetType, string][] = [
  ['Character', 'Characters'], ['Background', 'Backgrounds'], ['Prop', 'Props'], ['Light', 'Light'],
  ['Style', 'Styles'], ['Sound', 'Sounds'], ['Map', 'Maps'], ['Other', 'Other'],
];
const NOTED: AssetType[] = ['Character', 'Background', 'Prop', 'Light', 'Style'];
const NEW: AssetType[] = ['Character', 'Background', 'Prop'];
const NAMES: Record<Place['level'], string> = { film: 'Film', scene: 'Scene', frame: 'Frame' };

export interface LinkedAssetsProps extends DataProps {
  at: Place;
  before?: (type: AssetType) => ReactNode;
  className?: string;
}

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

export const LinkedAssets = memo(function LinkedAssets({ at, before, className, ...rest }: LinkedAssetsProps) {
  const tiles = at.level !== 'frame';
  return (
    <div className={cx(tiles && 'tw:grid tw:grid-cols-[repeat(auto-fill,minmax(210px,1fr))] tw:items-start tw:gap-x-20', className)} {...rest}>
      {KINDS.map(([type, title]) =>
        before ? (
          <div key={type}>
            {before(type)}
            <Group at={at} type={type} title={title} />
          </div>
        ) : (
          <Group key={type} at={at} type={type} title={title} />
        ),
      )}
    </div>
  );
});

const Group = memo(function Group({ at, type, title }: { at: Place; type: AssetType; title: string }) {
  const src = useFileSrc();
  const film = useFilmActions();
  const { openAsset } = useSelectionActions();
  const router = useRouter({ warn: false });
  const show = (asset: string, state?: string) => {
    if (!router) return openAsset(asset, state);
    void router.navigate(state ? { to: '/asset/$asset/$state', params: { asset, state } } : { to: '/asset/$asset', params: { asset } });
  };
  const refs = useResolved(at).filter((r) => r.asset.t === type);
  const own = useFilm((s) => {
    const h = holderOf(s.project, at);
    return Object.fromEntries(refs.map((r) => [r.asset.id, h?.links.find((l) => l.a === r.asset.id)?.how ?? h?.how?.[r.asset.id] ?? '']));
  }, shallow);
  const changed = useFilm((s) => (at.level === 'frame' ? refs.filter((r) => changedSince(s.project, at.id, r)).map((r) => r.asset.id) : []), shallow);
  const [adding, setAdding] = useState(false);
  if (type === 'Other' && !refs.length) return null;
  const tiles = at.level !== 'frame';
  const hows = !tiles && NOTED.includes(type);

  const items: Reference[] = refs.map((r) => ({
    ...tile(r, src),
    notes: [...(r.from === at.level ? [] : [`From ${NAMES[r.from].toLowerCase()}`]), ...(!tiles && r.views.length > 1 ? [`${r.views.length} views`] : [])],
    warning: changed.includes(r.asset.id) ? `${r.asset.n} has changed. The picture of this frame still shows the former version. Generate it again to use the new one.` : undefined,
    states: r.asset.states,
    stateId: r.state.id,
    how: own[r.asset.id],
    hint: own[r.asset.id] ? '' : r.how,
    fixed: r.from !== at.level && (tiles || type === 'Background'),
    wide: tiles && type === 'Character',
  }));
  return (
    <ReferenceList
      title={title}
      items={items}
      adding={adding}
      onToggleAdd={() => setAdding((a) => !a)}
      picker={<Picker at={at} type={type} done={() => setAdding(false)} />}
      look={tiles ? 'tiles' : 'list'}
      onOpen={(a) => show(a, refs.find((r) => r.asset.id === a)?.state.id)}
      onRemove={(a) => film.unlink(at, a)}
      onState={(a, s) => film.setState(at, a, s)}
      onHow={hows ? (a, how) => film.setHow(at, a, how, { merge: `how:${at.level}:${a}` }) : undefined}
      data-type={type}
    />
  );
});

function Picker({ at, type, done }: { at: Place; type: AssetType; done: () => void }) {
  const more = useAssetMore();
  const src = useFileSrc();
  const film = useFilmActions();
  const assets = useFilm((s) => {
    const used = new Set(resolvedAt(s.project, at).map((r) => r.asset.id));
    return s.project.assets.filter((a) => a.t === type && !used.has(a.id));
  }, shallow);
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
  const extra = [
    ...(NEW.includes(type) && more.newAsset ? [{ label: `New ${type.toLowerCase()}`, onClick: () => more.newAsset!(type, add) }] : []),
    ...(more.library ? [{ label: 'Library or file', onClick: () => more.library!(type, add) }] : []),
  ];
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
