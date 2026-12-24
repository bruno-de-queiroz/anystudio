/** One scene: its notes, what it is set in and uses, its floor plan with the cameras, and taking it out. */
import { useState } from 'react';
import { Button } from '../../components/atoms';
import { ConfirmDialog } from '../../components/molecules';
import { LinkedAssets, NotesPanel } from '../../components/organisms';
import { noteOf } from '../../model';
import { useFilm, useFilmActions, useSelectionActions } from '../../state';
import { ScenePlan } from './ScenePlan';

export function SceneScreen({ id }: { id: number }) {
  const film = useFilmActions();
  const select = useSelectionActions();
  const filmId = useFilm((s) => s.id ?? '');
  const index = useFilm((s) => s.project.scenes.findIndex((x) => x.id === id));
  const head = useFilm((s) => noteOf(s.project.scenes.find((x) => x.id === id), 'director', 'head'));
  const frames = useFilm((s) => s.project.frames.filter((f) => f.sc === id).length);
  const scenes = useFilm((s) => s.project.scenes.length);
  const [asking, setAsking] = useState(false);
  if (index < 0) return null;
  const at = { level: 'scene', id } as const;

  return (
    <div className="tw:mx-auto tw:max-w-520 tw:p-16">
      <h2 className="tw:m-0 tw:text-lg tw:font-bold">Scene {index + 1}</h2>
      <p className="tw:mt-2 tw:mb-16 tw:text-dim">{head || 'Untitled scene'}</p>
      <NotesPanel at={at} className="tw:mb-16" />
      <LinkedAssets at={at} onOpen={(asset) => select.openAsset(asset)} className="tw:mb-16" />
      <ScenePlan sceneId={id} />
      <Button variant="danger" icon="trash" disabled={scenes < 2} onClick={() => setAsking(true)}>
        Delete scene
      </Button>
      <ConfirmDialog
        open={asking}
        title={`Delete scene ${index + 1}?`}
        action="Delete scene"
        danger
        onCancel={() => setAsking(false)}
        onConfirm={() => {
          setAsking(false);
          film.deleteScene(id);
          select.show({ film: filmId });
        }}
      >
        <p>
          {frames ? `This deletes ${frames} ${frames === 1 ? 'frame' : 'frames'}.` : 'This scene has no frames.'} It can't be undone.
        </p>
        <p className="tw:text-dim">Your assets stay, and so do the frame pictures in the project folder.</p>
      </ConfirmDialog>
    </div>
  );
}
