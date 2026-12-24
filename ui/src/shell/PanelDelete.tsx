import { useNavigate } from '@tanstack/react-router';
import { memo, useState } from 'react';
import { ConfirmDialog, IconButton } from '../components';
import { removeFrame } from '../model';
import { useFilm, useFilmActions, useFilmStore, useOverlayActions } from '../state';

export const PanelDelete = memo(({ scene, frame }: { scene?: number; frame?: number }) => {
  const navigate = useNavigate();
  const film = useFilmActions();
  const store = useFilmStore();
  const { toast } = useOverlayActions();
  const [asking, setAsking] = useState(false);
  const isFrame = frame !== undefined;
  const number = useFilm((s) =>
    isFrame ? s.project.frames.findIndex((f) => f.id === frame) + 1 : s.project.scenes.findIndex((x) => x.id === scene) + 1,
  );
  const frames = useFilm((s) => s.project.frames.filter((f) => f.sc === scene).length);
  const last = useFilm((s) => !isFrame && s.project.scenes.length < 2);
  if (!isFrame && scene === undefined) return null;

  // the page is left first: the route of what is gone would send it to the film
  const remove = async () => {
    setAsking(false);
    if (!isFrame) {
      await navigate({ to: '/' });
      film.deleteScene(scene!);
      return;
    }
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
        onClick={() => setAsking(true)}
        data-a={isFrame ? 'del' : 'delS'}
      />
      <ConfirmDialog
        open={asking}
        title={`Delete ${what} ${number}?`}
        action={`Delete ${what}`}
        danger
        onCancel={() => setAsking(false)}
        onConfirm={remove}
      >
        {!isFrame && (
          <>
            <p>
              {frames ? `This deletes ${frames} ${frames === 1 ? 'frame' : 'frames'}.` : 'This scene has no frames.'} It can't be undone.
            </p>
            <p className="tw:text-dim">Your assets stay, and so do the frame pictures in the project folder.</p>
          </>
        )}
      </ConfirmDialog>
    </>
  );
});
