import { memo, useState } from 'react';
import { AddTile, Button, cx, Fact, JobProgress, PictureStrip, UploadButton, ZoomImage } from '../../components';
import { addView, assetsIn, categoryOf, diskFolder, folderOf, MADE, madeType, MAX_VIEWS, removeView, viewName, type Id } from '../../model';
import { sameShown, saysJob, useAsset, useFilm, useFilmActions, useJobs, useOverlayActions } from '../../state';
import { useFiles } from '../library/files';
import { Place, type Pose } from './editor/Studio';
import { Making } from './Making';
import { ScenarioProps } from './ScenarioProps';
import { usePanorama } from './usePanorama';
import { Versions } from './Versions';

interface Props {
  id: Id;
  state: Id;
  busy?: string;
  at: number;
  onView: (at: number) => void;
  onEdit: (view?: Id) => void;
  onAsset: (asset: Id) => void;
}

const OVER = 'tw:text-sm tw:leading-[18px]!';

export const Views = memo(({ id, state, busy, at, onView, onEdit, onAsset }: Props) => {
  const asset = useAsset(id)!;
  const found = asset.states.find((s) => s.id === state)!;
  const film = useFilmActions();
  const files = useFiles();
  const { toast, fail } = useOverlayActions();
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
  const room = usePanorama(id, state);
  const [look, setLook] = useState<'picture' | 'panorama' | 'camera'>('picture');
  const [pose, setPose] = useState<Pose>();
  const scenario = asset.t === 'Background';
  const around = look === 'panorama';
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

  return (
    <div className="tw:flex tw:flex-[1_0_auto]! tw:flex-col tw:gap-12" data-views={state}>
      {view && made && (
        <section className="tw:flex tw:items-start tw:gap-18 tw:border-t tw:border-line tw:pt-12">
          <div className="tw:grid tw:min-w-0 tw:flex-1 tw:grid-cols-[repeat(auto-fit,minmax(170px,1fr))] tw:gap-13">
            <Fact label="Label" value={name} />
            <Fact label="What the view shows" value={words} />
            {seed !== undefined && <Fact label="Seed" value={String(seed)} />}
          </div>
          {!busy && (
            <Button variant="bare" icon="pencil" onClick={() => onEdit(view.id)} data-a="editA">
              Edit
            </Button>
          )}
        </section>
      )}
      {asset.t === 'Sound' ? (
        <audio controls className="tw:w-full" src={files.src(view?.i)} />
      ) : scenario && view && look === 'camera' ? (
        <Place
          asset={id}
          state={state}
          pose={pose}
          onPose={setPose}
          busy={!!busy}
          corner={
            <Button variant="over" className={OVER} onClick={() => setLook('picture')} data-a="seePicture">
              See picture
            </Button>
          }
        />
      ) : (
        <ZoomImage
          className="tw:flex-1"
          src={files.src(room && around ? room.file : view?.i)}
          alt={room && around ? `${asset.n}, the whole room` : view ? `${asset.n}, ${name}` : asset.n}
          empty={room && around ? 'Not painted yet. This happens when a frame first looks at the room from another camera.' : 'No picture in this state yet.'}
          busy={busy ? <Making says={busy} asset={id} /> : reading ? <JobProgress uid={reading.uid} says={saysJob(reading)} /> : room?.job && around && <JobProgress uid={room.job.uid} says={saysJob(room.job)} />}
          corner={
            room && around && (
              <Button variant="over" className={OVER} onClick={room.paint} data-a="paintRoom">
                {room.file ? 'Paint again' : 'Paint now'}
              </Button>
            )
          }
          tools={
            room && (
              <Button variant="over" className={cx(OVER, 'tw:w-120 tw:justify-center')} onClick={() => setLook(around ? 'picture' : 'panorama')} data-a="around">
                {around ? 'See picture' : 'See panorama'}
              </Button>
            )
          }
        />
      )}
      {asset.t !== 'Sound' && (
        <PictureStrip
          title="Views"
          note={`${found.views.length} of ${MAX_VIEWS}`}
          data-strip=""
          items={found.views.map((v, n) => ({ src: files.src(v.i), label: viewName(asset, found, n) }))}
          current={shown}
          onPick={(n) => (setLook('picture'), onView(n))}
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
      {scenario && <ScenarioProps id={id} state={state} onOpen={onAsset} onCamera={look === 'camera' ? undefined : () => setLook('camera')} />}
      <Versions asset={id} state={state} view={shown} />
    </div>
  );
});
