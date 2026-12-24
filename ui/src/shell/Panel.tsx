/** The sheet under the timeline: the film, a scene or a frame. */
import { memo, type PointerEvent } from 'react';
import { cx, IconButton } from '../components';
import { useGo } from '../routes';
import { FilmScreen } from '../screens/film';
import { FrameScreen } from '../screens/frame';
import { SceneScreen } from '../screens/scene';
import { FrameStage } from '../stage/FrameStage';
import { useFilm, useSelection } from '../state';
import { Place } from './Place';

/** "Frame 3", with the frames before and after it. */
const Title = memo(({ scene, frame }: { scene?: number; frame?: number }) => {
  const go = useGo();
  const n = useFilm((s) =>
    frame !== undefined ? s.project.frames.findIndex((f) => f.id === frame) + 1 : s.project.scenes.findIndex((x) => x.id === scene) + 1,
  );
  const before = useFilm((s) => s.project.frames[s.project.frames.findIndex((f) => f.id === frame) - 1]?.id);
  const after = useFilm((s) => (frame === undefined ? undefined : s.project.frames[s.project.frames.findIndex((f) => f.id === frame) + 1]?.id));
  return (
    <>
      <h2 className="tw:m-0 tw:text-lg tw:font-bold tw:whitespace-nowrap" data-title="">
        {frame !== undefined ? `Frame ${n}` : scene !== undefined ? `Scene ${n}` : 'Whole film'}
      </h2>
      <span className="tw:flex-1" />
      {frame !== undefined && (
        <>
          <IconButton icon="left" label="Previous frame" disabled={before === undefined} onClick={() => go.frame(before!)} data-a="prev" />
          <IconButton icon="right" label="Next frame" disabled={after === undefined} onClick={() => go.frame(after!)} data-a="next" />
        </>
      )}
    </>
  );
});

/** Dragging the top edge sets the height. It does not go through React. */
function resize(e: PointerEvent<HTMLDivElement>) {
  const panel = e.currentTarget.parentElement!;
  const bottom = panel.getBoundingClientRect().bottom;
  const handle = e.currentTarget;
  handle.setPointerCapture(e.pointerId);
  const move = (at: globalThis.PointerEvent) => {
    const most = panel.parentElement!.clientHeight - 110;
    panel.style.height = `${Math.max(220, Math.min(most, bottom - at.clientY))}px`;
  };
  handle.addEventListener('pointermove', move);
  handle.addEventListener('lostpointercapture', () => handle.removeEventListener('pointermove', move), { once: true });
}

export const Panel = memo(({ full, onFull }: { full: boolean; onFull: () => void }) => {
  const scene = useSelection((s) => s.scene);
  const frame = useSelection((s) => s.frame);
  return (
    <section
      aria-label="Details"
      className={cx(
        'tw:flex tw:min-h-220 tw:flex-none tw:flex-col tw:overflow-hidden tw:border-t tw:border-line tw:bg-bg',
        full ? 'tw:h-full!' : 'tw:h-[70%] tw:max-h-[calc(100%-110px)] tw:rounded-t-xl tw:shadow-float',
      )}
      data-panel=""
    >
      {!full && <div className="tw:grid tw:h-14 tw:flex-none tw:cursor-ns-resize tw:touch-none tw:place-items-center tw:before:h-4 tw:before:w-44 tw:before:rounded-full tw:before:bg-edge tw:before:content-['']" title="Drag to resize" onPointerDown={resize} />}
      <div className="tw:flex tw:items-center tw:gap-10 tw:border-b tw:border-line tw:px-16 tw:pb-10">
        <Title scene={scene} frame={frame} />
        <IconButton icon={full ? 'min' : 'max'} label={full ? 'Smaller' : 'Full height'} onClick={onFull} data-a="maxi" />
      </div>
      {/* a screen with columns gives each of them its own tw:overflow-auto */}
      <div className="tw:flex tw:min-h-0 tw:flex-1 tw:flex-col tw:overflow-auto" data-column="sheet">
        <Place of={frame !== undefined ? `frame ${frame}` : (scene ?? 'film')}>
          {frame !== undefined ? <FrameScreen id={frame} stage={<FrameStage />} /> : scene !== undefined ? <SceneScreen scene={scene} /> : <FilmScreen />}
        </Place>
      </div>
    </section>
  );
});
