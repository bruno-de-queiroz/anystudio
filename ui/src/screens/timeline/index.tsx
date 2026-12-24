import { useState, type KeyboardEvent } from 'react';
import { Button, ConfirmDialog, TransitionDialog } from '../../components';
import { useGo } from '../../routes';
import { shallow, useFilm, useFilmActions, useFilmStore, useOverlayActions, useSelection } from '../../state';
import { FilmBlock } from './FilmBlock';
import { SceneBlock } from './SceneBlock';
import { AskContext, type Asking } from './shared';

export function TimelineScreen() {
  const ids = useFilm((s) => s.project.scenes.map((x) => x.id), shallow);
  const role = useSelection((s) => s.role ?? 'director');
  const selected = useSelection((s) => s.frame);
  const film = useFilmActions();
  const store = useFilmStore();
  const go = useGo();
  const { toast } = useOverlayActions();
  const [asking, setAsking] = useState<Asking>(null);

  const keys = (e: KeyboardEvent<HTMLDivElement>) => {
    if ((e.target as HTMLElement).closest('input,textarea,select,[contenteditable]')) return;
    const frames = store.get().project.frames.map((f) => f.id);
    const i = selected === undefined ? -1 : frames.indexOf(selected);
    if (e.key === 'ArrowLeft' && i > 0) go.frame(frames[i - 1]!);
    else if (e.key === 'ArrowRight' && i >= 0 && i < frames.length - 1) go.frame(frames[i + 1]!);
    else if (e.key === 'Delete' && selected !== undefined) setAsking({ kind: 'frame', id: selected });
  };

  const number = (id: number) => store.get().project.frames.findIndex((f) => f.id === id) + 1;
  const confirmFrame = (id: number) => {
    const p = store.get().project;
    const i = p.frames.findIndex((f) => f.id === id);
    const next = p.frames[i + 1] ?? p.frames[i - 1];
    const { step } = film.removeFrame(id);
    setAsking(null);
    if (next) go.frame(next.id);
    else go.film();
    toast({ text: `Frame ${i + 1} deleted`, undo: () => film.undoStep(step) });
  };

  return (
    <AskContext value={setAsking}>
      <div data-timeline="" onKeyDown={keys}>
        <FilmBlock role={role} />
        {ids.map((id) => (
          <SceneBlock key={id} id={id} role={role} />
        ))}
        <div className="tw:-mx-14 tw:border-t tw:border-line tw:px-14 tw:pt-16 tw:pb-14">
          <Button
            icon="plus"
            className="tw:w-full tw:justify-center tw:border-dashed! tw:p-14! tw:text-dim!"
            onClick={() => go.scene(film.addScene(store.get().project.scenes.length))}
            data-a="addscene"
          >
            Add scene
          </Button>
        </div>
      </div>
      {asking?.kind === 'frame' && (
        <ConfirmDialog open title={`Delete frame ${number(asking.id)}?`} action="Delete frame" danger onConfirm={() => confirmFrame(asking.id)} onCancel={() => setAsking(null)}>
          The frame leaves the film. Its picture stays in the project folder.
        </ConfirmDialog>
      )}
      {asking?.kind === 'transition' && <TransitionDialog key={asking.id} frame={asking.id} onClose={() => setAsking(null)} />}
    </AskContext>
  );
}
