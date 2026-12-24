/* Using and deleting the versions of a frame's picture. Deleted files can't come back, so no undo holds them. */
import { useCallback, useState } from 'react';
import { deleteFiles } from '../../api/files';
import { ConfirmDialog } from '../../components';
import { removeFrameVersions, unusedFiles, versionsOf } from '../../model';
import { useFileSrc, useFilmActions, useFilmStore, useJobs, useOverlayActions } from '../../state';
import { frameOf, useEditFrame } from './data';

const BUSY = 'Something is still being made. Wait or stop it, then delete.';

export function useVersions(id: number) {
  const film = useFilmActions();
  const store = useFilmStore();
  const src = useFileSrc();
  const edit = useEditFrame(id);
  const { toast, fail } = useOverlayActions();
  const making = useJobs((jobs) => jobs.some((j) => j.kind !== 'look'));
  /** The files that wait for the answer. */
  const [doomed, setDoomed] = useState<string[] | null>(null);

  const use = useCallback((i: string) => edit((f) => ({ img: i, v: versionsOf(f).indexOf(i), old: false })), [edit]);

  const remove = async () => {
    if (!doomed) return;
    setDoomed(null);
    film.result((p) => removeFrameVersions(p, id, doomed));
    const open = store.get().id;
    const text = doomed.length > 1 ? `${doomed.length} versions are deleted.` : 'The version is deleted.';
    try {
      const files = unusedFiles(store.get().project, doomed);
      // the film is saved without them before they go
      await film.flush();
      if (open !== null && files.length) await deleteFiles(open, files);
      toast({ text });
    } catch (e) {
      fail(e);
    }
  };

  const f = doomed && frameOf(store.get().project, id);
  const all = f ? versionsOf(f) : [];
  const one = doomed?.length === 1 ? all.indexOf(doomed[0]!) : -1;
  const number = store.get().project.frames.findIndex((x) => x.id === id) + 1;
  const dialog = (
    <ConfirmDialog
      open={!!doomed}
      title={one >= 0 ? `Delete version ${one + 1} of frame ${number}?` : `Delete all previous versions of frame ${number}?`}
      action={one >= 0 ? `Delete version ${one + 1}` : `Delete ${doomed?.length === 1 ? '1 version' : `${doomed?.length} versions`}`}
      danger
      error={making ? BUSY : undefined}
      onConfirm={() => !making && void remove()}
      onCancel={() => setDoomed(null)}
    >
      {doomed && f && (
        <>
          <img className="tw:block tw:max-h-260 tw:max-w-full tw:rounded-md" src={src(one >= 0 ? doomed[0] : f.img)} alt="" />
          <p>The picture is deleted from this computer. It can&apos;t be undone.</p>
          {one >= 0 && doomed[0] === f.img && <p>This version is in use. Version {one ? one : 2} takes its place.</p>}
        </>
      )}
    </ConfirmDialog>
  );
  return { use, ask: setDoomed, dialog };
}
