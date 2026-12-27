import { useRouter } from '@tanstack/react-router';
import { memo, useState, type ReactNode } from 'react';
import type { DataProps } from '../atoms';
import { holderOf, typeName, type AssetType, type FramePlace, type Place, type Resolved } from '../../model';
import { changedSince, makes, resolvedAt, sameShown, saysJob, shallow, useAssetMore, useFileSrc, useFilm, useFilmActions, useJobs, useResolved, useSelectionActions } from '../../state';
import { AssetPicker } from './AssetPicker';
import { JobProgress } from './JobProgress';
import { ReferenceList } from './ReferenceList';
import type { Reference, TileInfo } from '../molecules';

const KINDS: [AssetType, string][] = [
  ['Character', 'Characters'], ['Background', 'Scenarios'], ['Prop', 'Props'], ['Light', 'Light'],
  ['Style', 'Styles'], ['Sound', 'Sounds'], ['Map', 'Maps'], ['Other', 'Other'],
];
const NOTED: AssetType[] = ['Character', 'Background', 'Prop', 'Light', 'Style'];
const NEW: AssetType[] = ['Character', 'Background', 'Prop'];

/** The props that stand in the scenario of a frame: its own, and the ones that the frame adds. */
export interface PlacedProps {
  cast: Resolved[];
  putIn: (id: string, state?: string) => void;
  takeOut: (id: string) => void;
}

export interface LinkedAssetsProps extends DataProps {
  at: Place;
  placed?: PlacedProps;
  before?: (type: AssetType) => ReactNode;
  className?: string;
}

const tile = (r: Pick<Resolved, 'asset' | 'views'>, src: (i: string | undefined) => string): TileInfo => ({
  id: r.asset.id,
  name: r.asset.n,
  image: r.asset.t === 'Sound' ? undefined : src(r.views[0]?.i),
  sheet: r.asset.t === 'Character' && r.views[0]?.multi === 'body',
  sound: r.asset.t === 'Sound',
});

export const LinkedAssets = memo(function LinkedAssets({ at, placed, before, className, ...rest }: LinkedAssetsProps) {
  return (
    <div className={className} {...rest}>
      {KINDS.map(([type, title]) =>
        before ? (
          <div key={type}>
            {before(type)}
            <Group at={at} type={type} title={title} placed={type === 'Prop' ? placed : undefined} />
          </div>
        ) : (
          <Group key={type} at={at} type={type} title={title} placed={type === 'Prop' ? placed : undefined} />
        ),
      )}
    </div>
  );
});

export function AssetBusy({ asset, state }: { asset: string; state: string }) {
  const job = useJobs((jobs) => jobs.find((j) => makes(j, asset, state)), sameShown);
  return job ? <JobProgress uid={job.uid} says={saysJob(job)} small data-busy={asset} /> : null;
}

const Group = memo(function Group({ at, type, title, placed }: { at: Place; type: AssetType; title: string; placed?: PlacedProps }) {
  const src = useFileSrc();
  const film = useFilmActions();
  const { openAsset } = useSelectionActions();
  const router = useRouter({ warn: false });
  const show = (asset: string, state?: string) => {
    if (!router) return openAsset(asset, state);
    void router.navigate(state ? { to: '/asset/$asset/$state', params: { asset, state } } : { to: '/asset/$asset', params: { asset } });
  };
  const linked = useResolved(at).filter((r) => r.asset.t === type);
  const from = (a: string) => !linked.some((r) => r.asset.id === a); // it is there because the scenario has it
  const stands = (a: string) => !!placed?.cast.some((r) => r.asset.id === a);
  const refs = [...linked, ...(placed?.cast ?? []).filter((r) => from(r.asset.id))];
  const frame = at.level === 'frame' ? at : undefined;
  const own = useFilm((s) => {
    const h = holderOf(s.project, at);
    return Object.fromEntries(refs.map((r) => [r.asset.id, h?.links.find((l) => l.a === r.asset.id)?.how ?? h?.how?.[r.asset.id] ?? '']));
  }, shallow);
  const changed = useFilm((s) => (frame ? refs.filter((r) => changedSince(s.project, frame.id, r)).map((r) => r.asset.id) : []), shallow);
  const [adding, setAdding] = useState(false);
  if ((!frame || type === 'Other') && !refs.length) return null;
  const hows = NOTED.includes(type);

  const items: Reference[] = refs.map((r) => ({
    ...tile(r, src),
    notes: from(r.asset.id) ? ['Scenario'] : r.views.length > 1 ? [`${r.views.length} views`] : [],
    warning: changed.includes(r.asset.id) ? `${r.asset.n} has changed. The picture of this frame still shows the former version. Generate it again to use the new one.` : undefined,
    busy: <AssetBusy asset={r.asset.id} state={r.state.id} />,
    states: r.asset.states,
    stateId: r.state.id,
    bare: from(r.asset.id),
    how: own[r.asset.id],
    hint: own[r.asset.id] ? '' : r.how,
  }));
  return (
    <ReferenceList
      title={title}
      items={items}
      onOpen={(a) => show(a, refs.find((r) => r.asset.id === a)?.state.id)}
      {...(frame && {
        adding,
        onToggleAdd: () => setAdding((a) => !a),
        picker: <Picker at={frame} type={type} placed={placed} done={() => setAdding(false)} />,
        onRemove: (a: string) => (stands(a) ? placed!.takeOut(a) : film.unlink(frame, a)),
        onState: (a: string, s: string) => (stands(a) ? placed!.putIn(a, s) : film.setState(frame, a, s)),
        onHow: hows ? (a: string, how: string) => film.setHow(frame, a, how, { merge: `how:frame:${a}` }) : undefined,
      })}
      small={type === 'Prop'}
      data-type={type}
    />
  );
});

function Picker({ at, type, placed, done }: { at: FramePlace; type: AssetType; placed?: PlacedProps; done: () => void }) {
  const more = useAssetMore();
  const src = useFileSrc();
  const film = useFilmActions();
  const assets = useFilm((s) => {
    const used = new Set([...resolvedAt(s.project, at), ...(placed?.cast ?? [])].map((r) => r.asset.id));
    return s.project.assets.filter((a) => a.t === type && !used.has(a.id));
  }, shallow);
  const [picked, setPicked] = useState<string | null>(null);
  const asset = assets.find((a) => a.id === picked);
  const add = (a: string, state?: string) => {
    if (placed) placed.putIn(a, state);
    else film.link(at, a, state);
    done();
  };
  const extra = [
    ...(NEW.includes(type) && more.newAsset ? [{ label: `New ${typeName(type).toLowerCase()}`, onClick: () => more.newAsset!(type, add) }] : []),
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
      assets={assets.map((a) => tile({ asset: a, views: a.states[0]!.views }, src))}
      onPick={(a) => (assets.find((x) => x.id === a)!.states.length > 1 ? setPicked(a) : add(a))}
      actions={extra}
    />
  );
}
