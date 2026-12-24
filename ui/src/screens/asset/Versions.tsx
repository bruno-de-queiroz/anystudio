import { memo, useState } from 'react';
import { ConfirmDialog, VersionStrip } from '../../components';
import { deleteVersion, filesIn, keepVersion, restoreVersion, unusedFiles, versionAt, viewIn, type Id, type State } from '../../model';
import { markOutdated, useAsset, useFilmActions, useFilmStore, useJobs, useOverlayActions } from '../../state';
import { useFiles } from '../library/files';
import { BUSY, forgetFile } from './changes';

function listOf(state: State, view: number) {
  const shown = state.views[view];
  if (!shown) return { images: [], current: -1 };
  const images = (state.vers ?? []).map((v) => viewIn(v, shown, view)?.i);
  const now = shown.i;
  const at = versionAt(state);
  return at < 0 ? { images: [...images, now], current: images.length } : { images, current: at };
}

export const Versions = memo(({ asset, state, view }: { asset: Id; state: Id; view: number }) => {
  const found = useAsset(asset)?.states.find((s) => s.id === state);
  const busy = useJobs((jobs) => jobs.some((j) => j.kind !== 'look'));
  const film = useFilmActions();
  const store = useFilmStore();
  const files = useFiles();
  const { toast } = useOverlayActions();
  const [asked, ask] = useState<number>();
  if (!found) return null;
  const { images, current } = listOf(found, view);

  const use = (n: number) => {
    const done = film.change('Use version', (p) => restoreVersion(keepVersion(p, asset, state), asset, state, n));
    toast({ text: `Version ${n + 1} is used.`, undo: () => film.undoStep(done.step) });
  };
  async function remove(n: number) {
    const version = found!.vers?.[n];
    const gone = version ? filesIn(version) : filesIn(found!.views);
    ask(undefined);
    film.result((p) => {
      const next = deleteVersion(keepVersion(p, asset, state), asset, state, n);
      return forgetFile(markOutdated(p, next).project, asset, gone);
    });
    await film.flush();
    const wrong = await files.remove(unusedFiles(store.get().project, gone));
    toast({ text: `The version is deleted.${wrong}`, bad: !!wrong });
  }

  const to = asked === 0 ? 2 : asked;
  return (
    <>
      <VersionStrip images={images.map((i) => files.src(i))} current={current} onUse={use} onDelete={ask} data-versions="" />
      {asked !== undefined && (
        <ConfirmDialog open title={`Delete version ${asked + 1}?`} action={`Delete version ${asked + 1}`} danger error={busy ? BUSY : undefined} onCancel={() => ask(undefined)} onConfirm={() => !busy && void remove(asked)} data-dialog="delete-version">
          <img className="tw:my-12 tw:block tw:max-h-[38vh] tw:max-w-full tw:rounded-md" src={files.src(images[asked])} alt={`Version ${asked + 1}`} />
          <p>The picture is deleted from this computer. It can't be undone.</p>
          {asked === current && <p>This version is in use. Version {to} takes its place, and the frames with it have to be made again.</p>}
        </ConfirmDialog>
      )}
    </>
  );
});
