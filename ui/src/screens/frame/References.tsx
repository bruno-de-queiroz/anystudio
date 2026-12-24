/* What the frame uses, by type. Each entry is a state of an asset; the frame's own link wins over the scene's and the film's. */
import { useRouter } from '@tanstack/react-router';
import { memo, useState } from 'react';
import { AssetPicker, ReferenceList, type Reference, type TileInfo } from '../../components';
import type { AssetType, Level, Resolved } from '../../model';
import { resolvedAt, shallow, useFileSrc, useFilm, useFilmActions, useResolved, useSelectionActions } from '../../state';
import { frameOf } from './data';
import { LikeFrames } from './LikeFrames';
import { useMore } from './more';

const KINDS: [AssetType, string][] = [
  ['Character', 'Characters'], ['Background', 'Backgrounds'], ['Prop', 'Props'], ['Light', 'Light'],
  ['Style', 'Styles'], ['Sound', 'Sound'], ['Map', 'Maps'], ['Other', 'Other'],
];
/* what the picture model takes, so only these have a note about how to use them */
const NOTED: AssetType[] = ['Character', 'Background', 'Prop', 'Light', 'Style'];
const NAMES: Record<Level, string> = { film: 'Film', scene: 'Scene', frame: 'Frame' };

const tile = (r: Pick<Resolved, 'asset' | 'views'>, src: (i: string | undefined) => string): TileInfo => ({
  id: r.asset.id,
  name: r.asset.n,
  image: r.asset.t === 'Sound' ? undefined : src(r.views[0]?.i),
  sheet: r.asset.t === 'Character' && r.views[0]?.multi === 'body',
  sound: r.asset.t === 'Sound',
});

export const References = memo(function References({ id }: { id: number }) {
  return (
    <>
      {KINDS.map(([type, title]) => (
        <div key={type}>
          {type === 'Sound' && <LikeFrames id={id} />}
          <Group id={id} type={type} title={title} />
        </div>
      ))}
    </>
  );
});

const Group = memo(function Group({ id, type, title }: { id: number; type: AssetType; title: string }) {
  const src = useFileSrc();
  const film = useFilmActions();
  const { openAsset } = useSelectionActions();
  // through the address where there is one, so that Back and Close agree with what is on screen
  const router = useRouter({ warn: false });
  const show = (asset: string, state?: string) => {
    if (!router) return openAsset(asset, state);
    void router.navigate(state ? { to: '/asset/$asset/$state', params: { asset, state } } : { to: '/asset/$asset', params: { asset } });
  };
  const refs = useResolved({ level: 'frame', id }).filter((r) => r.asset.t === type);
  // the note as the field shows it: the frame's own. What comes from above stands behind it, dim
  const own = useFilm((s) => {
    const f = frameOf(s.project, id);
    return Object.fromEntries(refs.map((r) => [r.asset.id, f?.links.find((l) => l.a === r.asset.id)?.how ?? f?.how?.[r.asset.id] ?? '']));
  }, shallow);
  const [adding, setAdding] = useState(false);
  const at = { level: 'frame', id } as const;
  if (type === 'Other' && !refs.length) return null;

  const items: Reference[] = refs.map((r) => ({
    ...tile(r, src),
    notes: [...(r.from === 'frame' ? [] : [`From ${NAMES[r.from].toLowerCase()}`]), ...(r.views.length > 1 ? [`${r.views.length} views`] : [])],
    states: r.asset.states,
    stateId: r.state.id,
    how: own[r.asset.id],
    hint: own[r.asset.id] ? '' : r.how,
    // the place behind an inherited background would be empty
    fixed: type === 'Background' && r.from !== 'frame',
  }));
  return (
    <ReferenceList
      title={title}
      items={items}
      adding={adding}
      onToggleAdd={() => setAdding((a) => !a)}
      picker={<Picker id={id} type={type} done={() => setAdding(false)} />}
      onOpen={(a) => show(a, refs.find((r) => r.asset.id === a)?.state.id)}
      onRemove={(a) => film.unlink(at, a)}
      onState={(a, s) => film.setState(at, a, s)}
      onHow={NOTED.includes(type) ? (a, how) => film.setHow(at, a, how, { merge: `how:${id}:${a}` }) : undefined}
      data-type={type}
    />
  );
});

/** First the asset, then its state when it has more than one. */
function Picker({ id, type, done }: { id: number; type: AssetType; done: () => void }) {
  const src = useFileSrc();
  const film = useFilmActions();
  const more = useMore();
  const assets = useFilm((s) => {
    const used = new Set(resolvedAt(s.project, { level: 'frame', id }).map((r) => r.asset.id));
    return s.project.assets.filter((a) => a.t === type && !used.has(a.id));
  }, shallow);
  // which of them the film or the scene would give
  const above = useFilm((s) => {
    const scene = frameOf(s.project, id)?.sc;
    if (scene === undefined) return {};
    return Object.fromEntries(resolvedAt(s.project, { level: 'scene', id: scene }).map((r) => [r.asset.id, NAMES[r.from].toLowerCase()]));
  }, shallow);
  const [picked, setPicked] = useState<string | null>(null);
  const asset = assets.find((a) => a.id === picked);

  const add = (a: string, state?: string) => {
    film.link({ level: 'frame', id }, a, state);
    done();
  };
  if (asset) {
    return (
      <AssetPicker
        data-states={asset.id}
        assets={asset.states.map((s) => ({ ...tile({ asset, views: s.views }, src), id: s.id, name: s.n, notes: [asset.n] }))}
        onPick={(s) => add(asset.id, s)}
      />
    );
  }
  const New = ['Character', 'Prop', 'Background'].includes(type) ? `New ${type.toLowerCase()}` : undefined;
  const actions = [
    ...(New && more.newAsset ? [{ label: New, onClick: () => more.newAsset!(type, add) }] : []),
    ...(more.library ? [{ label: 'Library or file', onClick: () => more.library!(type, add) }] : []),
  ];
  return (
    <AssetPicker
      assets={assets.map((a) => ({ ...tile({ asset: a, views: a.states[0]!.views }, src), ...(above[a.id] && { notes: [`From ${above[a.id]}`] }) }))}
      onPick={(a) => (assets.find((x) => x.id === a)!.states.length > 1 ? setPicked(a) : add(a))}
      actions={actions}
    />
  );
}
