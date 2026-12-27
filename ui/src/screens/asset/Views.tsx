import { memo, useState } from 'react';
import { AddTile, Button, cx, Fact, JobProgress, PictureStrip, Tabs, UploadButton, ZoomImage } from '../../components';
import { addView, assetsIn, categoryOf, diskFolder, folderOf, MADE, madeType, MAX_VIEWS, removeView, viewName, type Id } from '../../model';
import { sameShown, saysJob, useAsset, useAssetMore, useFilm, useFilmActions, useJobs, useOverlayActions } from '../../state';
import { roomOf } from '../../stage';
import { useFiles } from '../library/files';
import { AS_TALL } from './editor/stage-size';
import { Place, type Pose } from './editor/Studio';
import { FoundProps } from './FoundProps';
import { Making } from './Making';
import { ScenarioProps } from './ScenarioProps';
import { Versions } from './Versions';

const TABS = [
  { id: 'views', label: 'Views', icon: 'image' as const },
  { id: 'panorama', label: 'Panorama', icon: 'camera' as const },
];

interface Props {
  id: Id;
  state: Id;
  busy?: string;
  at: number;
  onView: (at: number) => void;
  onEdit: (view?: Id) => void;
  onAsset: (asset: Id) => void;
}

export const Views = memo(({ id, state, busy, at, onView, onEdit, onAsset }: Props) => {
  const asset = useAsset(id)!;
  const found = asset.states.find((s) => s.id === state)!;
  const film = useFilmActions();
  const files = useFiles();
  const { toast, fail } = useOverlayActions();
  const more = useAssetMore();
  const shown = at < found.views.length ? at : 0;
  const view = found.views[shown];
  const made = madeType(asset.t);
  const full = found.views.length >= MAX_VIEWS;
  const others = useFilm((s) =>
    assetsIn(s.project, categoryOf(asset), folderOf(asset))
      .filter((a) => a.id !== id && a.t !== 'Sound' && a.states[0]!.views[0] && !s.project.assets.find((x) => x.id === id)!.states.some((st) => st.views.some((v) => v.i === a.states[0]!.views[0]!.i)))
      .map((a) => a.id),
  );
  const assets = useFilm((s) => s.project.assets);
  const [tab, setTab] = useState(roomOf(found) && !shown && !busy ? 'panorama' : 'views');
  const [pose, setPose] = useState<Pose>();
  const scenario = asset.t === 'Background';
  const holds = scenario || asset.t === 'Character';
  const reading = useJobs((jobs) => jobs.find((j) => (j.kind === 'look' || j.kind === 'place') && j.asset === id && j.state === state), sameShown);

  const add = (i: string, n = '') => {
    film.change('Add view', (p) => addView(p, id, state, { n, i }).project);
    onView(found.views.length);
  };
  const takeOut = (n: number) => {
    const done = film.change('Take out view', (p) => removeView(p, id, state, found.views[n]!.id));
    onView(0);
    toast({ text: 'The view is taken out.', undo: () => film.undoStep(done.step) });
  };
  const upload = async (list: File[]) => {
    try {
      add(await files.upload(diskFolder(asset), list[0]!));
    } catch (e) {
      fail(e);
    }
  };

  const words = view && (view.say || (made && MADE[made].views.find(([n]) => n === view.n)?.[1]) || (shown === 0 && made ? MADE[made].shows : ''));
  const seed = (view?.made as { seed?: number } | undefined)?.seed;
  const name = view ? viewName(asset, found, shown) : '';

  const facts = view && made && (
    <section className="tw:flex tw:items-start tw:gap-18 tw:border-t tw:border-line tw:pt-12">
      <div className="tw:grid tw:min-w-0 tw:flex-1 tw:grid-cols-[repeat(auto-fit,minmax(170px,1fr))] tw:gap-13">
        <Fact label="Label" value={name} />
        <Fact label="What the view shows" value={words} />
        {seed !== undefined && <Fact label="Seed" value={String(seed)} />}
      </div>
      {holds && more.extractProps && (
        <Button variant="bare" icon="scan" disabled={!!reading || !!found.found?.busy} title="Find the props in the picture of this view" onClick={() => more.extractProps!(id, state, view.id).catch(fail)} data-a="extractProps">
          Extract props
        </Button>
      )}
      {!busy && (
        <Button variant="bare" icon="pencil" onClick={() => onEdit(view.id)} data-a="editA">
          Edit
        </Button>
      )}
    </section>
  );

  return (
    <div className="tw:flex tw:flex-[1_0_auto]! tw:flex-col tw:gap-12" data-views={state}>
      {scenario && <ScenarioProps id={id} state={state} onOpen={onAsset} />}
      {scenario && view && <Tabs label="Scenario" look="plain" tabs={TABS} value={tab} onChange={setTab} />}
      {scenario && view && tab === 'panorama' ? (
        <Place asset={id} state={state} pose={pose} onPose={setPose} busy={!!busy} fixed />
      ) : (
        <>
          {asset.t === 'Sound' ? (
            <audio controls className="tw:w-full" src={files.src(view?.i)} />
          ) : (
            <ZoomImage
              className={cx('tw:flex-1', scenario && AS_TALL)}
              src={files.src(view?.i)}
              alt={view ? `${asset.n}, ${name}` : asset.n}
              empty="No picture in this state yet."
              busy={busy ? <Making says={busy} asset={id} /> : reading && (reading.kind === 'place' || reading.img === view?.i) && <JobProgress uid={reading.uid} says={saysJob(reading)} />}
            />
          )}
          {asset.t !== 'Sound' && (
            <PictureStrip
              title="Views"
              note={`${found.views.length} of ${MAX_VIEWS}`}
              data-strip=""
              items={found.views.map((v, n) => ({ src: files.src(v.i), label: viewName(asset, found, n) }))}
              current={shown}
              onPick={onView}
              pickName={(n) => `Show view ${n + 1}`}
              remove={(n) => (n ? { icon: 'x', label: `Take out view ${n + 1}`, run: () => takeOut(n) } : undefined)}
            >
              {!full && made && (
                <AddTile label={found.views.length ? 'Add a view' : MADE[made].go} className="tw:h-76 tw:w-132" disabled={!!busy} onClick={() => onEdit()} data-a="vNew" />
              )}
              {!full && <UploadButton look="tile" label="Upload" onFiles={(f) => void upload(f)} data-vadd="" />}
            </PictureStrip>
          )}
          {!full && others.length > 0 && (
            <div className="tw:flex tw:flex-wrap tw:items-center tw:gap-8">
              <small className="tw:text-xs tw:text-dim">Also in this folder</small>
              {others.map((other) => {
                const a = assets.find((x) => x.id === other)!;
                return (
                  <Button key={other} variant="bare" icon="plus" onClick={() => add(a.states[0]!.views[0]!.i, a.n.replace(asset.n, '').replace(/^[\s,.:-]+/, ''))} data-a="vUse">
                    {a.n}
                  </Button>
                );
              })}
            </div>
          )}
          <Versions asset={id} state={state} view={shown} />
          {facts}
          {holds && view && <FoundProps id={id} state={state} img={view.i} />}
        </>
      )}
    </div>
  );
});
