import { useEffect, useState } from 'react';
import { Button, Dialog, IconButton } from '../../components';
import { dot } from '../../lib/prompts/clip';
import { drawnWords } from '../../model';
import { useFilm } from '../../state';
import type { FrameData } from '../frame/data';
import { filmOf, gapLabel, spansOf } from '../timeline/flow';
import { FramePicture } from '../timeline/Picture';
import { momentAt, rangeOf } from './moment';

type Spoken = FrameData & { script?: string; action?: string; says?: string };

export function Player({ scene, onClose }: { scene?: number; onClose: () => void }) {
  const project = useFilm((s) => s.project);
  const spans = spansOf(project);
  const [range, setRange] = useState(() => rangeOf(spans, scene));
  const [t, setT] = useState(range.begin);
  const [running, setRunning] = useState(true);

  const ended = t >= range.end;
  const playing = running && !ended;

  useEffect(() => {
    if (!playing) return;
    let last = performance.now();
    let id = requestAnimationFrame(function step(now) {
      const passed = Math.max(0, now - last) / 1000;
      last = now;
      setT((was) => Math.min(range.end, was + passed));
      id = requestAnimationFrame(step);
    });
    return () => cancelAnimationFrame(id);
  }, [playing, range]);

  if (!spans.length) return null;
  const now = momentAt(spans, filmOf(project).joins, t);
  const f = project.frames[now.index] as unknown as Spoken;
  const next = project.frames[now.index + 1];
  const sound = [f.d?.sound?.ambience, f.d?.sound?.fx].filter((x): x is string => typeof x === 'string' && !!x);
  const goes = gapLabel(project, f.id);
  const says = drawnWords(f);
  const seek = (i: number) => {
    const at = spans[i]!.a;
    if (at < range.begin || at >= range.end) setRange(rangeOf(spans));
    setT(at);
  };
  const toggle = () => {
    if (ended) setT(range.begin);
    setRunning(!playing);
  };

  return (
    <Dialog open onClose={onClose} label="Playing the pictures" size="big" data-play="">
      <div className="tw:mx-auto tw:w-[min(100%,960px,calc(62vh*var(--ar,1.75)))]">
        <span className="tw:relative tw:block tw:aspect-(--ar,1.75) tw:overflow-hidden tw:rounded-md tw:bg-picture" data-showing={f.id}>
          <FramePicture key={f.id} id={f.id} />
          {now.over !== null && next && (
            <span className="tw:absolute tw:inset-0" style={now.wipe ? { clipPath: `inset(0 ${100 - now.over * 100}% 0 0)` } : { opacity: now.over }}>
              <FramePicture key={next.id} id={next.id} />
            </span>
          )}
          <span className="tw:pointer-events-none tw:absolute tw:inset-0" style={{ opacity: now.dark, background: now.white ? '#fff' : '#000' }} />
        </span>
      </div>
      <div className="tw:mt-12 tw:flex tw:gap-3">
        {spans.map((x, i) => (
          <Button
            key={x.f.id}
            variant="bare"
            className="tw:h-8 tw:min-w-0 tw:overflow-hidden tw:rounded-sm tw:bg-line! tw:p-0!"
            style={{ flex: x.b - x.a }}
            aria-label={`Go to frame ${i + 1}`}
            onClick={() => seek(i)}
          >
            <i className="tw:block tw:h-full tw:bg-acc" style={{ width: `${Math.max(0, Math.min(1, (t - x.a) / (x.b - x.a))) * 100}%` }} />
          </Button>
        ))}
      </div>
      <div className="tw:mt-12 tw:min-h-112">
        <div className="tw:font-mono tw:text-[15px]">{f.script}</div>
        <div>{f.action}</div>
        {says && <div className="tw:text-acc2">{says}</div>}
        <div className="tw:text-dim">Sound: {sound.map(dot).join(' ')}</div>
        <div className="tw:text-dim">{goes && `Then: ${goes.toLowerCase()}`}</div>
      </div>
      <div className="tw:flex tw:justify-end tw:gap-8">
        <IconButton icon={ended ? 'again' : playing ? 'pause' : 'play'} label={ended ? 'Play again' : playing ? 'Pause' : 'Play'} onClick={toggle} data-a="pause" />
        <IconButton icon="x" label="Close" onClick={onClose} data-a="endplay" />
      </div>
    </Dialog>
  );
}
