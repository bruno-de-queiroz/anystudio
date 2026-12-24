/* One drawing, large: draw with a drag, click a line to write what it means, drag a picked one to move it. */
import { useEffect, useRef, useState, type PointerEvent } from 'react';
import { Button, IconButton, TextArea } from '../../components';
import { useFileSrc, useFilmActions } from '../../state';
import { useEditFrame, useF, type Drawing, type Mark } from './data';
import { box, guess, hit, INK, says } from './ink';
import { Marks } from './Marks';

type Point = [number, number];
/* strokes that follow each other this closely are one drawing */
const JOIN_MS = 900;
const ASK_MS = 800;

interface Props {
  id: number;
  drawing: string;
  number: number;
  aspect: number;
  onDone: () => void;
}

export function DrawBoard({ id, drawing, number, aspect, onDone }: Props) {
  const src = useFileSrc();
  const d = useF(id, (f) => f.dws?.find((x) => x.id === drawing));
  const edit = useEditFrame(id);
  const film = useFilmActions();
  const [ink, setInk] = useState('red');
  const [picked, setPicked] = useState('');
  const [hidden, setHidden] = useState(false);
  /** The drawings while the pointer is down; the film gets them when it is let go. */
  const [live, setLive] = useState<Mark[] | null>(null);
  const last = useRef({ id: '', t: 0, timer: 0 });
  useEffect(() => () => clearTimeout(last.current.timer), []);
  if (!d) return null;
  const marks = live ?? d.marks;
  const sel = marks.find((m) => m.id === picked);

  const save = (next: Mark[], merge?: string) =>
    edit((f) => {
      const dws: Drawing[] = f.dws!.map((x) => (x.id === drawing ? { ...x, marks: next } : x));
      return { dws, says: says(dws), ...(f.img && { old: true }) };
    }, merge);

  const down = (e: PointerEvent<HTMLDivElement>) => {
    if (hidden || e.button || (e.target as Element).closest('[data-note],button')) return;
    e.preventDefault();
    const el = e.currentTarget;
    if (e.pointerId) el.setPointerCapture(e.pointerId);
    const B = el.getBoundingClientRect();
    const at = (v: { clientX: number; clientY: number }): Point =>
      [(v.clientX - B.left) / B.width, (v.clientY - B.top) / B.height].map((n) => +Math.max(0, Math.min(1, n)).toFixed(4)) as Point;
    const a = at(e);
    const under = hit(d.marks, a, aspect);
    const moving = !!under && under.id === picked;
    clearTimeout(last.current.timer);
    let next: Mark[] | null = null;
    let own = '';
    const move = (v: globalThis.PointerEvent) => {
      const b = at(v);
      if (!next && Math.hypot(b[0] - a[0], b[1] - a[1]) < 0.008) return;
      if (moving) {
        const [dx, dy] = [b[0] - a[0], b[1] - a[1]];
        own = under.id;
        next = d.marks.map((m) => (m.id === own ? { ...m, s: m.s.map((q) => q.map(([x, y]) => [x + dx, y + dy] as Point)) } : m));
      } else if (!next) {
        const near = (m: Mark) => {
          const [x0, y0, x1, y1] = box(m);
          return a[0] > x0 - 0.08 && a[0] < x1 + 0.08 && a[1] > y0 - 0.12 && a[1] < y1 + 0.12;
        };
        const quick = Date.now() - last.current.t < JOIN_MS ? d.marks.find((m) => m.id === last.current.id && m.c === ink) : undefined;
        const join = quick ?? (sel && !sel.note && sel.c === ink && near(sel) ? sel : undefined);
        own = join?.id ?? `d${Date.now()}`;
        next = join ? d.marks.map((m) => (m === join ? { ...m, s: [...m.s, [a, b]] } : m)) : [...d.marks, { id: own, c: ink, s: [[a, b]], note: '' }];
        setPicked('');
      } else {
        next = next.map((m) => (m.id === own ? { ...m, s: [...m.s.slice(0, -1), [...m.s.at(-1)!, b]] } : m));
      }
      setLive(next);
    };
    const up = () => {
      el.removeEventListener('pointermove', move);
      el.removeEventListener('pointerup', up);
      el.removeEventListener('pointercancel', up);
      setLive(null);
      if (!next) return setPicked(under?.id ?? '');
      film.endStep();
      save(next);
      if (moving) return;
      // a pause after a stroke asks what it means
      last.current = { id: own, t: Date.now(), timer: window.setTimeout(() => setPicked(own), ASK_MS) };
    };
    el.addEventListener('pointermove', move);
    el.addEventListener('pointerup', up);
    el.addEventListener('pointercancel', up);
  };

  const undo = () => {
    const m = d.marks.at(-1);
    if (!m) return;
    last.current.t = 0;
    setPicked('');
    save(m.s.length > 1 ? [...d.marks.slice(0, -1), { ...m, s: m.s.slice(0, -1) }] : d.marks.slice(0, -1));
  };
  const remove = () => {
    save(d.marks.filter((m) => m.id !== picked));
    setPicked('');
  };
  const done = () => {
    if (!d.marks.length) edit((f) => ({ dws: f.dws!.filter((x) => x.id !== drawing) }));
    onDone();
  };
  const set = (fields: Partial<Mark>, merge?: string) => save(d.marks.map((m) => (m.id === picked ? { ...m, ...fields } : m)), merge);
  const colours = (current: string, choose: (c: string) => void) =>
    Object.entries(INK).map(([name, colour]) => (
      <button key={name} type="button" className="tw:size-18 tw:flex-none tw:cursor-pointer tw:p-0 tw:rounded-full tw:border-2 tw:border-transparent tw:aria-pressed:border-ink" style={{ background: colour }} aria-label={`${name} pencil`} title={name} aria-pressed={current === name} onClick={() => choose(name)} />
    ));

  return (
    <div
      data-board=""
      onKeyDown={(e) => {
        const typing = /INPUT|TEXTAREA/.test((e.target as Element).tagName);
        const use = (run: () => void) => (e.preventDefault(), e.stopPropagation(), run());
        if (e.key === 'Escape') use(() => (picked ? setPicked('') : done()));
        else if (typing && e.key === 'Enter' && !e.shiftKey) use(() => setPicked(''));
        else if (!typing && picked && (e.key === 'Delete' || e.key === 'Backspace')) use(remove);
        else if (!typing && (e.ctrlKey || e.metaKey) && e.key === 'z') use(undo);
      }}
    >
      <div className="tw:mb-6 tw:flex tw:items-baseline tw:justify-between tw:text-sm tw:text-dim">
        <span>Drawing {number}</span>
        <small className="tw:text-xs">H3 gets the notes, not the lines</small>
      </div>
      <div className="tw:mb-8 tw:flex tw:flex-wrap tw:items-center tw:gap-8">
        {colours(ink, setInk)}
        <span className="tw:flex-1" />
        {d.marks.length > 0 && (
          <>
            <IconButton icon="undo" label="Undo last stroke" onClick={undo} data-a="undo" />
            <IconButton icon={hidden ? 'eyeoff' : 'eye'} label={hidden ? 'Show drawings' : 'Hide drawings'} onClick={() => (setHidden(!hidden), setPicked(''))} data-a="hideInk" />
          </>
        )}
        <Button small icon="ok" onClick={done} data-a="drawDone">
          Done
        </Button>
      </div>
      <div className="tw:relative tw:aspect-(--ar,1.75) tw:cursor-crosshair tw:touch-none tw:overflow-hidden tw:rounded-md tw:bg-picture" style={{ aspectRatio: aspect }} tabIndex={0} onPointerDown={down} data-pic="">
        <img className="tw:absolute tw:inset-0 tw:size-full tw:object-cover" src={src(d.img)} alt="Copy of the frame picture" draggable={false} />
        {!hidden && <Marks marks={marks} on={picked} aspect={aspect} />}
        {!hidden &&
          marks.map((m) => {
            const [x0, , x1, y1] = box(m);
            const x = Math.max(0.17, Math.min(0.83, (x0 + x1) / 2));
            return m.id === picked ? null : (
              <button key={m.id} type="button" className="tw:absolute tw:max-w-180 tw:-translate-x-1/2 tw:cursor-pointer tw:truncate tw:rounded-full tw:border-2 tw:bg-shade-strong tw:px-8 tw:py-2 tw:text-xs" style={{ borderColor: INK[m.c], left: `${x * 100}%`, top: `${Math.min(0.92, y1) * 100}%` }} title={m.note} onClick={() => setPicked(m.id)} data-a="selm">
                {m.note || 'Add a note'}
              </button>
            );
          })}
      </div>
      {sel && !hidden && (
        <div className="tw:mt-8 tw:grid tw:gap-8" data-note="">
          <TextArea autoFocus maxLength={120} aria-label="Note for this drawing" placeholder={`${guess(sel)}? Say what it means`} value={sel.note} onChange={(e) => set({ note: e.target.value }, `note:${sel.id}`)} onBlur={film.endStep} />
          <div className="tw:flex tw:items-center tw:gap-8">
            {colours(sel.c, (c) => (setInk(c), set({ c })))}
            <span className="tw:flex-1" />
            <IconButton icon="trash" label="Delete this drawing" onClick={remove} data-a="delm" />
            <IconButton icon="ok" label="Done" onClick={() => setPicked('')} data-a="okm" />
          </div>
        </div>
      )}
    </div>
  );
}
