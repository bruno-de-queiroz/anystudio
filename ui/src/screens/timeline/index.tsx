/** The timeline of the film: every scene with its frames, pacing and transitions. It takes no props: what is open comes from the state. */
import { useNavigate } from '@tanstack/react-router';
import { useState, type CSSProperties, type KeyboardEvent } from 'react';
import { AddTile, Button, ConfirmDialog, IconButton, toaster } from '../../components';
import { shallow, useFilm, useFilmActions, useFilmStore, useSelection } from '../../state';
import { filmText } from './flow';
import { SceneBlock } from './SceneBlock';
import { AskContext, type Asking } from './shared';
import { TransitionDialog } from './TransitionDialog';

const ZOOM_STEP = 1.25;
const ZOOM_MIN = 0.5;
const ZOOM_MAX = 3;

export function Timeline() {
  const ids = useFilm((s) => s.project.scenes.map((x) => x.id), shallow);
  const counts = useFilm((s) => `${s.project.scenes.length} scenes, ${s.project.frames.length} frames, ${filmText(s.project)}`);
  const selected = useSelection((s) => s.frame);
  const film = useFilmActions();
  const store = useFilmStore();
  const go = useNavigate();
  const [zoom, setZoom] = useState(1);
  const [asking, setAsking] = useState<Asking>(null);

  // arrows move through the frames; Delete asks about the open one
  const keys = (e: KeyboardEvent<HTMLDivElement>) => {
    if ((e.target as HTMLElement).closest('input,textarea,select,[contenteditable]')) return;
    const frames = store.get().project.frames.map((f) => f.id);
    const i = selected === undefined ? -1 : frames.indexOf(selected);
    if (e.key === 'ArrowLeft' && i > 0) go({ to: '/frame/$frame', params: { frame: frames[i - 1]! } });
    else if (e.key === 'ArrowRight' && i >= 0 && i < frames.length - 1) go({ to: '/frame/$frame', params: { frame: frames[i + 1]! } });
    else if (e.key === 'Delete' && selected !== undefined) setAsking({ kind: 'frame', id: selected });
  };

  const confirmFrame = (id: number) => {
    const p = store.get().project;
    const i = p.frames.findIndex((f) => f.id === id);
    const next = p.frames[i + 1] ?? p.frames[i - 1];
    film.removeFrame(id);
    setAsking(null);
    if (next) go({ to: '/frame/$frame', params: { frame: next.id } });
    else go({ to: '/' });
    toaster('Frame deleted', { action: { label: 'Undo', onAction: () => film.undo() } });
  };

  const confirmScene = (id: number) => {
    film.removeScene(id);
    setAsking(null);
    go({ to: '/' });
    toaster('Scene deleted', { action: { label: 'Undo', onAction: () => film.undo() } });
  };

  const addScene = () => {
    const made = film.addScene(store.get().project.scenes.length);
    go({ to: '/scene/$scene', params: { scene: made } });
  };

  const number = (id: number) => store.get().project.frames.findIndex((f) => f.id === id) + 1;
  const sceneNo = asking?.kind === 'scene' ? store.get().project.scenes.findIndex((x) => x.id === asking.id) + 1 : 0;

  return (
    <AskContext value={setAsking}>
      <div className="tw:flex tw:items-center tw:gap-12 tw:py-8">
        <span className="tw:text-sm">{counts}</span>
        <span className="tw:flex-1" />
        <IconButton icon="minus" label="Zoom out" onClick={() => setZoom((z) => Math.max(ZOOM_MIN, z / ZOOM_STEP))} />
        <Button small variant="bare" onClick={() => setZoom(1)}>Fit</Button>
        <IconButton icon="plus" label="Zoom in" onClick={() => setZoom((z) => Math.min(ZOOM_MAX, z * ZOOM_STEP))} />
      </div>
      <div data-timeline="" style={{ '--zoom': zoom } as CSSProperties} onKeyDown={keys}>
        {ids.map((id) => (
          <SceneBlock key={id} id={id} />
        ))}
        <AddTile label="Add scene" onClick={addScene} />
      </div>
      {asking?.kind === 'frame' && (
        <ConfirmDialog
          open
          title={`Delete frame ${number(asking.id)}?`}
          action="Delete frame"
          danger
          onConfirm={() => confirmFrame(asking.id)}
          onCancel={() => setAsking(null)}
        >
          The frame leaves the film. Its picture stays in the project folder.
        </ConfirmDialog>
      )}
      {asking?.kind === 'scene' && (
        <ConfirmDialog
          open
          title={`Delete scene ${sceneNo}?`}
          action="Delete scene"
          danger
          onConfirm={() => confirmScene(asking.id)}
          onCancel={() => setAsking(null)}
        >
          Its frames leave the film. Your assets stay, and so do the frame pictures in the project folder.
        </ConfirmDialog>
      )}
      {asking?.kind === 'transition' && <TransitionDialog key={asking.id} frame={asking.id} onClose={() => setAsking(null)} />}
    </AskContext>
  );
}
