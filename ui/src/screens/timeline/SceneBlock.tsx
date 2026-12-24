/** One scene: its name and length, its pacing curve, and its frames in order with the transitions between them. */
import { useNavigate } from '@tanstack/react-router';
import { Fragment, memo, type DragEvent } from 'react';
import { AddTile, IconButton, NumberField } from '../../components';
import { frameWeights, lengthFromInput, shareLength } from '../../lib/flow';
import { shallow, useFilm, useFilmActions, useFilmStore } from '../../state';
import { endOfScene, flowOf, framesIn, landing, sceneSeconds, sceneSummary } from './flow';
import { FrameCard } from './FrameCard';
import { Gap } from './Gap';
import { PaceEditor } from './PaceEditor';
import { carry, carrying, useAsk } from './shared';

const sameSummary = (a: { n: number; text: string }, b: { n: number; text: string }) => a.n === b.n && a.text === b.text;

export const SceneBlock = memo(function SceneBlock({ id }: { id: number }) {
  const number = useFilm((s) => s.project.scenes.findIndex((x) => x.id === id) + 1);
  const summary = useFilm((s) => sceneSummary(s.project, id), sameSummary);
  const ids = useFilm((s) => framesIn(s.project, id), shallow);
  const len = useFilm((s) => sceneSeconds(s.project, id).reduce((a, b) => a + b, 0));
  const scenes = useFilm((s) => s.project.scenes.length);
  const film = useFilmActions();
  const store = useFilmStore();
  const ask = useAsk();
  const go = useNavigate();

  // a typed length scales the frames as the pacing curve shares it out
  const setLength = (v: number | '') => {
    const { pace, speed, frames } = flowOf(store.get().project, id);
    const seconds = lengthFromInput(v === '' ? len : v, len, frames.length);
    const lengths = shareLength(frameWeights(frames, pace), pace, seconds);
    film.editFlow(id, { pace, speed }, lengths, { merge: `length:${id}` });
  };

  const addFrame = () => {
    const made = film.addFrame(id, endOfScene(store.get().project, id));
    go({ to: '/frame/$frame', params: { frame: made } });
  };

  // a frame dropped on the scene joins it at its end; a scene dropped here goes in front of it
  const drop = (e: DragEvent) => {
    const c = carrying();
    if (!c) return;
    e.preventDefault();
    const p = store.get().project;
    if (c.kind === 'scene') {
      const from = p.scenes.findIndex((x) => x.id === c.id);
      film.moveScene(c.id, landing(from, p.scenes.findIndex((x) => x.id === id)));
    } else {
      const from = p.frames.findIndex((f) => f.id === c.id);
      film.moveFrame(c.id, landing(from, endOfScene(p, id)), id);
    }
  };

  return (
    <section
      data-scene={id}
      aria-label={`Scene ${number}`}
      onDragOver={(e) => carrying() && e.preventDefault()}
      onDrop={drop}
      className="tw:mb-16 tw:rounded-md tw:bg-panel tw:p-8"
    >
      <div className="tw:flex tw:flex-wrap tw:items-end tw:gap-12">
        <button
          type="button"
          draggable
          data-pk="scene"
          data-id={id}
          onDragStart={(e) => {
            e.dataTransfer.effectAllowed = 'move';
            carry({ kind: 'scene', id });
          }}
          onDragEnd={() => carry(null)}
          onClick={() => go({ to: '/scene/$scene', params: { scene: id } })}
          className="tw:cursor-pointer tw:border-0 tw:bg-transparent tw:p-0 tw:text-left tw:text-ink"
        >
          <b>Scene {number}</b> <span className="tw:text-sm tw:text-dim">{summary.text}</span>
        </button>
        <NumberField label="Length" unit="s" value={len} onChange={setLength} inline min={ids.length * 0.5} max={600} step={0.5} />
        <span className="tw:flex-1" />
        {scenes > 1 && <IconButton icon="trash" label="Delete scene" onClick={() => ask({ kind: 'scene', id })} />}
      </div>
      <PaceEditor scene={id} />
      <div className="tw:flex tw:items-start tw:gap-0 tw:overflow-x-auto tw:pb-8">
        {ids.map((f) => (
          <Fragment key={f}>
            <FrameCard id={f} />
            <Gap id={f} />
          </Fragment>
        ))}
        <AddTile label="Add frame" onClick={addFrame} />
      </div>
    </section>
  );
});
