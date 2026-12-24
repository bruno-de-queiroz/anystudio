/** The pictures of one state: the chosen one large, its facts above, the views and versions below. */
import { memo, useState } from 'react';
import { Button, Fact, PictureStrip, UploadButton, ZoomPicture } from '../../components';
import { addView, assetsIn, categoryOf, diskFolder, folderOf, MADE, madeType, MAX_VIEWS, removeView, viewName, type Id } from '../../model';
import { useAsset, useFilm, useFilmActions, useOverlayActions } from '../../state';
import { useFiles } from '../library/files';
import { Making } from './Making';
import { Versions } from './Versions';

interface Props {
  id: Id;
  state: Id;
  busy?: string;
  /** The editor: of a view, or for a new one. */
  onEdit: (view?: Id) => void;
}

export const Views = memo(({ id, state, busy, onEdit }: Props) => {
  const asset = useAsset(id)!;
  const found = asset.states.find((s) => s.id === state)!;
  const film = useFilmActions();
  const files = useFiles();
  const { toast, fail } = useOverlayActions();
  const [at, setAt] = useState(0);
  const shown = at < found.views.length ? at : 0;
  const view = found.views[shown];
  const made = madeType(asset.t);
  const full = found.views.length >= MAX_VIEWS;
  // pictures of the same folder that are not yet a view of this state
  const others = useFilm((s) =>
    assetsIn(s.project, categoryOf(asset), folderOf(asset))
      .filter((a) => a.id !== id && a.t !== 'Sound' && a.states[0]!.views[0] && !s.project.assets.find((x) => x.id === id)!.states.some((st) => st.views.some((v) => v.i === a.states[0]!.views[0]!.i)))
      .map((a) => a.id),
  );
  const assets = useFilm((s) => s.project.assets);

  const add = (i: string, n = '') => {
    film.change('Add view', (p) => addView(p, id, state, { n, i }).project);
    setAt(found.views.length);
  };
  const takeOut = (n: number) => {
    const done = film.change('Take out view', (p) => removeView(p, id, state, found.views[n]!.id));
    setAt(0);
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
    <div className="tw:flex tw:min-h-full tw:flex-col tw:gap-12" data-views={state}>
      {view && made && (
        <section className="tw:flex tw:items-start tw:gap-18 tw:rounded-lg tw:bg-bg tw:px-14 tw:pt-12 tw:pb-14">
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
      ) : (
        <ZoomPicture className="tw:flex-1" src={files.src(view?.i)} alt={view ? `${asset.n}, ${name}` : asset.n} empty="No picture in this state yet." busy={busy && <Making says={busy} />} />
      )}
      {asset.t !== 'Sound' && (
        <PictureStrip
          title="Views"
          note={`${found.views.length} of ${MAX_VIEWS}`}
          data-strip=""
          items={found.views.map((v, n) => ({ src: files.src(v.i), label: viewName(asset, found, n) }))}
          current={shown}
          onPick={setAt}
          pickName={(n) => `Show view ${n + 1}`}
          remove={(n) => (n ? { icon: 'x', label: `Take out view ${n + 1}`, run: () => takeOut(n) } : undefined)}
        >
          {!full && made && (
            <Button icon="plus" className="tw:h-76 tw:w-132 tw:justify-center tw:border-dashed!" disabled={!!busy} onClick={() => onEdit()} data-a="vNew">
              {found.views.length ? 'Add a view' : MADE[made].go}
            </Button>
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
      <Versions asset={id} state={state} />
    </div>
  );
});
