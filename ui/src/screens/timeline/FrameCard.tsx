/** One frame in the timeline. A row: it gets only its id and reads its own frame, so one change draws one card. */
import { useNavigate } from '@tanstack/react-router';
import { memo, useRef, type DragEvent } from 'react';
import { Badge, Button, cx, IconButton, ProgressBar, Thumb } from '../../components';
import { fileUrl } from '../../api';
import { outdatedFrames, resolvedAt, saysJob, shallow, useFilm, useFilmActions, useFilmStore, useFrame, useFrameJob, useProgress, useSelection } from '../../state';
import { carry, carrying, useAsk } from './shared';
import { landing } from './flow';

export const FrameCard = memo(function FrameCard({ id }: { id: number }) {
  const frame = useFrame(id);
  const number = useFilm((s) => s.project.frames.findIndex((f) => f.id === id) + 1);
  const film = useFilm((s) => s.id);
  const stale = useFilm((s) => outdatedFrames(s.project).has(id));
  const names = useFilm((s) => resolvedAt(s.project, { level: 'frame', id }).map((r) => r.asset.n), shallow);
  const job = useFrameJob(id);
  const selected = useSelection((s) => s.frame === id);
  const actions = useFilmActions();
  const store = useFilmStore();
  const ask = useAsk();
  const go = useNavigate();
  const bar = useRef<HTMLSpanElement>(null);
  useProgress(job?.uid, bar);
  if (!frame) return null;

  const dur = Number(frame.dur) || 0;
  const picture = film && frame.img ? fileUrl(film, String(frame.img)) : undefined;
  const open = (to: number) => go({ to: '/frame/$frame', params: { frame: to } });

  // a frame dropped on another goes in front of it, in its scene
  const drop = (e: DragEvent) => {
    const c = carrying();
    if (!c || c.kind !== 'frame') return;
    e.preventDefault();
    e.stopPropagation();
    const frames = store.get().project.frames;
    const from = frames.findIndex((f) => f.id === c.id);
    const to = frames.findIndex((f) => f.id === id);
    actions.moveFrame(c.id, landing(from, to), frame.sc);
  };

  const copy = () => open(actions.addFrame(frame.sc, store.get().project.frames.findIndex((f) => f.id === id) + 1, frame));

  return (
    <div
      data-frame={id}
      data-selected={selected || undefined}
      draggable
      onDragStart={(e) => {
        e.dataTransfer.effectAllowed = 'move';
        e.dataTransfer.setData('text/plain', String(id));
        carry({ kind: 'frame', id });
      }}
      onDragEnd={() => carry(null)}
      onDragOver={(e) => carrying()?.kind === 'frame' && e.preventDefault()}
      onDrop={drop}
      style={{ width: `calc(var(--zoom, 1) * ${Math.max(110, dur * 36)}px)` }}
      className="tw:relative tw:flex-none tw:rounded-md tw:border-2 tw:border-transparent"
    >
      <button
        type="button"
        data-a="frame"
        data-id={id}
        aria-label={`Frame ${number}, ${dur} seconds`}
        aria-current={selected || undefined}
        onClick={() => open(id)}
        className={cx('tw:block tw:w-full tw:cursor-pointer tw:rounded-md tw:border-0 tw:bg-field tw:p-6 tw:text-left tw:text-ink', selected && 'tw:bg-acc tw:text-on')}
      >
        <span className="tw:flex tw:items-center tw:justify-between tw:gap-6 tw:text-sm">
          <b>{number}</b>
          {stale && <Badge tone="old" data-stale="">Out of date</Badge>}
          <span className="tw:font-mono tw:text-xs">{dur} s</span>
        </span>
        <span className="tw:relative tw:mt-6 tw:block tw:aspect-video tw:overflow-hidden tw:rounded-sm">
          <Thumb image={picture} className="tw:size-full" />
          <span ref={bar}>{job && <ProgressBar says={saysJob(job)} progress={0} />}</span>
        </span>
        <span className="tw:mt-6 tw:block tw:truncate tw:text-xs">{names.join(', ')}</span>
        <span className="tw:mt-2 tw:block tw:truncate tw:text-xs tw:opacity-80">{String(frame.ask ?? '')}</span>
      </button>
      {selected && (
        <div className="tw:mt-4 tw:flex tw:justify-end tw:gap-4">
          <Button small variant="bare" data-a="copy" onClick={copy}>Copy</Button>
          <IconButton icon="trash" label="Delete frame" data-a="del" onClick={() => ask({ kind: 'frame', id })} />
        </div>
      )}
    </div>
  );
});
