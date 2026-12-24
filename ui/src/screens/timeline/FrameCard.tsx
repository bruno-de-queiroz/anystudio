import { memo, useEffect, useRef, type DragEvent } from 'react';
import { Button, cx, IconButton } from '../../components';
import { useGo } from '../../routes';
import { DEFAULT_FORMAT, type RoleId } from '../../model';
import { saysJob, useFilm, useFilmActions, useFilmStore, useFrame, useFrameJob, useProgress, useSelection, type Job } from '../../state';
import { landing } from './flow';
import { FramePicture } from './Picture';
import { carry, carrying, useAsk } from './shared';
import { statusOf } from './status';
import { Mini } from './Tags';
import { frameLane, type Noted } from './text';

const DOT = "tw:min-w-0 tw:truncate tw:before:mr-6 tw:before:inline-block tw:before:size-8 tw:before:rounded-full tw:before:border-[1.5px] tw:before:content-['']";
const TONES: Record<string, string> = { ok: 'tw:before:border-ok tw:before:bg-ok', old: 'tw:before:border-old tw:before:bg-old' };

function Busy({ job }: { job: Job }) {
  const ref = useRef<HTMLSpanElement>(null);
  useProgress(job.uid, ref);
  return (
    <span ref={ref} className={cx(DOT, TONES.old, 'tw:relative tw:pb-3 tw:after:absolute tw:after:bottom-0 tw:after:left-0 tw:after:h-2 tw:after:w-[calc(var(--p,0)*100%)] tw:after:bg-acc')}>
      {saysJob(job)}
    </span>
  );
}

export const FrameCard = memo(function FrameCard({ id, role }: { id: number; role: RoleId }) {
  const frame = useFrame(id);
  const number = useFilm((s) => s.project.frames.findIndex((f) => f.id === id) + 1);
  const status = useFilm((s) => statusOf(s.project, id));
  const format = useFilm((s) => String(s.project.film.format ?? DEFAULT_FORMAT));
  const job = useFrameJob(id);
  const selected = useSelection((s) => s.frame === id);
  const actions = useFilmActions();
  const store = useFilmStore();
  const ask = useAsk();
  const go = useGo();
  const card = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!selected) return;
    // the sheet may only now be opening and taking height from the timeline
    const t = setTimeout(() => card.current?.scrollIntoView?.({ block: 'nearest', inline: 'nearest' }));
    return () => clearTimeout(t);
  }, [selected]);

  if (!frame) return null;
  const dur = Number(frame.dur) || 0;
  const [tone, word] = status.split('|') as [string, string];
  const lane = frameLane(frame as unknown as Noted, role, format);

  const drop = (e: DragEvent) => {
    const c = carrying();
    if (!c || c.kind !== 'frame') return;
    e.preventDefault();
    e.stopPropagation();
    const frames = store.get().project.frames;
    const from = frames.findIndex((f) => f.id === c.id);
    actions.moveFrame(c.id, landing(from, frames.findIndex((f) => f.id === id)), frame.sc);
  };
  const copy = () => go.frame(actions.addFrame(frame.sc, store.get().project.frames.findIndex((f) => f.id === id) + 1, frame));

  return (
    <div
      ref={card}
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
      className="tw:group/card tw:flex tw:w-(--cw,224px) tw:flex-none tw:flex-col"
    >
      <Button
        variant="bare"
        data-a="frame"
        data-pk="frame"
        data-id={id}
        aria-label={`Frame ${number}, ${word}, ${dur} seconds`}
        aria-current={selected || undefined}
        onClick={() => go.frame(id)}
        className={cx('tw:group/open tw:block tw:w-full tw:p-0! tw:text-left tw:text-ink! tw:hover:bg-transparent!', selected && 'tw:outline-2 tw:outline-offset-1 tw:outline-acc')}
      >
        <span className="tw:flex tw:h-26 tw:items-center tw:gap-8 tw:rounded-t-md tw:bg-line tw:px-9 tw:text-xs tw:group-hover/open:bg-edge">
          <b className="tw:font-mono tw:text-sm">{number}</b>
          {job ? <Busy job={job} /> : <span className={cx(DOT, 'tw:before:border-dim', TONES[tone])} data-status={tone}>{word}</span>}
          <span className="tw:ml-auto tw:flex-none tw:font-mono tw:whitespace-nowrap">{dur} s</span>
        </span>
        <span className="tw:relative tw:block tw:aspect-(--ar,1.75) tw:overflow-hidden tw:rounded-b-md tw:bg-picture tw:group-hover/open:brightness-110">
          <FramePicture id={id} />
        </span>
      </Button>
      <div className="tw:mt-6 tw:flex tw:h-30 tw:items-start tw:gap-4">
        <Mini id={id} role={role} />
        {selected && (
          <span className="tw:ml-auto tw:flex tw:items-center tw:opacity-0 tw:group-focus-within/card:opacity-100 tw:group-hover/card:opacity-100">
            <Button small variant="bare" data-a="copy" onClick={copy}>Copy</Button>
            <IconButton icon="trash" label="Delete frame" data-a="del" onClick={() => ask({ kind: 'frame', id })} />
          </span>
        )}
      </div>
      <Button
        variant="bare"
        tabIndex={-1}
        onClick={() => go.frame(id)}
        data-pk="frame"
        data-id={id}
        data-lane=""
        className="tw:mt-6 tw:flex tw:min-h-54 tw:w-full tw:flex-1 tw:flex-col tw:items-start tw:justify-start tw:bg-bg! tw:px-11! tw:py-9! tw:text-left tw:hover:bg-[#343638]!"
      >
        <span className={cx('tw:line-clamp-3', role === 'director' && 'tw:font-mono tw:text-sm tw:leading-normal', lane.empty ? 'tw:text-dim' : 'tw:text-ink')}>{lane.text}</span>
      </Button>
    </div>
  );
});
