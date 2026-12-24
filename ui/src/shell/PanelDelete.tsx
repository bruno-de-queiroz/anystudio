import { useNavigate } from '@tanstack/react-router';
import { memo, useState } from 'react';
import { deleteClips, listClips } from '../api';
import { ConfirmDialog, IconButton } from '../components';
import { megabyteText, rendersWithout, totalMegabytes, type StoredFile } from '../lib/flow';
import { removeFrame } from '../model';
import { BUSY } from '../screens/asset/changes';
import { sceneFiles } from '../screens/clip/state';
import { useFilm, useFilmActions, useFilmStore, useJobs, useOverlayActions } from '../state';

export const PanelDelete = memo(({ scene, frame }: { scene?: number; frame?: number }) => {
  const navigate = useNavigate();
  const film = useFilmActions();
  const store = useFilmStore();
  const { toast, fail } = useOverlayActions();
  const [asking, setAsking] = useState(false);
  const [files, setFiles] = useState<StoredFile[]>([]);
  const making = useJobs((jobs) => jobs.some((j) => j.kind !== 'look'));
  const isFrame = frame !== undefined;
  const number = useFilm((s) =>
    isFrame ? s.project.frames.findIndex((f) => f.id === frame) + 1 : s.project.scenes.findIndex((x) => x.id === scene) + 1,
  );
  const frames = useFilm((s) => s.project.frames.filter((f) => f.sc === scene).length);
  const last = useFilm((s) => !isFrame && s.project.scenes.length < 2);
  if (!isFrame && scene === undefined) return null;

  const ask = async () => {
    const { id, project } = store.get();
    try {
      if (!isFrame && id !== null) setFiles(sceneFiles(project, scene!, await listClips(id)));
      setAsking(true);
    } catch (e) {
      fail(e);
    }
  };

  const removeScene = async () => {
    const { id } = store.get();
    const gone = files.map((x) => x.file);
    await navigate({ to: '/' });
    const { step } = film.removeScene(scene!);
    film.result((p) => ({ ...p, film: { ...p.film, renders: rendersWithout((p.film.renders ?? {}) as Record<string, string>, gone) } }));
    toast({ text: `Scene ${number} deleted`, undo: () => film.undoStep(step) });
    if (!gone.length || id === null) return;
    try {
      if (!(await film.saved())) throw new Error('The scene is gone from the storyboard, but it could not be saved yet, so its clips were kept.');
      await deleteClips(id, gone);
    } catch (e) {
      fail(e);
    }
  };

  // the page is left first: the route of what is gone would send it to the film
  const remove = async () => {
    if (!isFrame && making) return;
    setAsking(false);
    if (!isFrame) return removeScene();
    const of = store.get().project.frames.find((f) => f.id === frame)!.sc;
    await navigate({ to: '/scene/$scene', params: { scene: of } });
    const { step } = film.change('Delete frame', (p) => removeFrame(p, frame));
    toast({ text: `Frame ${number} deleted`, undo: () => film.undoStep(step) });
  };

  const what = isFrame ? 'frame' : 'scene';
  return (
    <>
      <IconButton
        icon="trash"
        label={`Delete ${what}`}
        tip={last ? 'A film needs at least one scene' : undefined}
        disabled={last}
        onClick={ask}
        data-a={isFrame ? 'del' : 'delS'}
      />
      <ConfirmDialog
        open={asking}
        title={`Delete ${what} ${number}?`}
        action={`Delete ${what}`}
        danger
        error={!isFrame && making ? BUSY : undefined}
        onCancel={() => setAsking(false)}
        onConfirm={remove}
      >
        {!isFrame && (
          <>
            <p>
              {frames ? `This deletes ${frames} ${frames === 1 ? 'frame' : 'frames'}.` : 'This scene has no frames.'}
              {files.length > 0 && ` Its clips and previews (${files.length} ${files.length === 1 ? 'file' : 'files'}, ${megabyteText(totalMegabytes(files))} MB) are deleted from this computer and can't be brought back.`}
            </p>
            <p className="tw:text-dim">Your assets stay, and so do the frame pictures in the project folder.</p>
          </>
        )}
      </ConfirmDialog>
    </>
  );
});
