import { memo, useLayoutEffect, useRef, useState, type KeyboardEvent, type MouseEvent, type PointerEvent } from 'react';
import {
  addPoint, addPointBetween, arrowStep, clampAddX, frameSpeed, frameStarts, frameWeights, isAddLocked, isClickPress, isInnerPoint,
  movePoint, moveBoundary, moveHandle, nudgePoint, playedSeconds, pointerToCurve, removePoint, shareLength,
  shouldRemoveOnClick, steadyCurve, type Curve, type FlowMode, type FilmData,
} from '../../lib/flow';
import { shallow, useFileSrc, useFilm, useFilmActions, useFilmStore } from '../../state';
import { flowOf, sceneSeconds } from '../timeline/flow';
import type { FrameData } from '../frame/data';
import { drag } from './drag';
import { Plot } from './Plot';
import { Strip } from './Strip';
import { useFlowEdit } from './use-flow-edit';

const MOVE_PX = 4;

interface Draft {
  curve: Curve;
  lengths: number[];
}

export const SceneGraph = memo(function SceneGraph({ scene, mode, ends = true }: { scene: number; mode: FlowMode; ends?: boolean }) {
  const stored = useFilm((s) => s.project.scenes.find((x) => x.id === scene)?.[mode] as Curve | undefined);
  const speed = useFilm((s) => s.project.scenes.find((x) => x.id === scene)?.speed as Curve | undefined);
  const lengths = useFilm((s) => sceneSeconds(s.project, scene), shallow);
  const ids = useFilm((s) => s.project.frames.filter((f) => f.sc === scene).map((f) => f.id), shallow);
  const first = useFilm((s) => s.project.frames.findIndex((f) => f.sc === scene) + 1);
  const images = useFilm((s) => s.project.frames.filter((f) => f.sc === scene).map((f) => (f as FrameData).img ?? ''), shallow);
  const src = useFileSrc();
  const store = useFilmStore();
  const film = useFilmActions();
  const edit = useFlowEdit();
  const box = useRef<HTMLDivElement>(null);
  const plot = useRef<HTMLDivElement>(null);
  const svg = useRef<SVGSVGElement>(null);
  const focusAfter = useRef<number | null>(null);
  const times = useRef({ added: -1e9, removed: -1e9 });
  const [size, setSize] = useState({ w: 600, h: 120 });
  const [selected, setSelected] = useState<number | null>(null);
  const [draft, setDraft] = useState<Draft | null>(null);

  useLayoutEffect(() => {
    const el = plot.current;
    if (!el) return;
    const measure = () => setSize({ w: Math.max(60, el.clientWidth || 600), h: el.clientHeight || 120 });
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  useLayoutEffect(() => {
    if (focusAfter.current === null) return;
    svg.current?.querySelector<SVGElement>(`[data-p="${focusAfter.current}"][tabindex]`)?.focus({ preventScroll: true });
    focusAfter.current = null;
  });

  const curve = draft?.curve ?? stored ?? steadyCurve();
  const shown = draft?.lengths ?? lengths;
  const frames = ids.map((id, i) => ({ id, sc: scene, dur: shown[i]! }));
  const drafted: FilmData = { frames, scenes: [{ id: scene, speed: mode === 'speed' ? curve : speed }], joins: {}, rendered: () => undefined };

  const start = () => {
    const flow = flowOf(store.get().project, scene);
    const curve0 = flow[mode] ?? steadyCurve();
    const lengths0 = flow.frames.map((f) => f.dur);
    const total = lengths0.reduce((a, d) => a + d, 0);
    const weights = frameWeights(flow.frames, flow.pace);
    const lengthsOf = (c: Curve) => (mode === 'pace' ? shareLength(weights, c, total) : lengths0);
    return {
      curve0, lengths0, total, lengthsOf,
      commit: (c: Curve, merge?: boolean) =>
        edit(scene, { pace: flow.pace, speed: flow.speed, [mode]: c }, mode === 'pace' ? lengthsOf(c) : undefined, merge),
    };
  };

  const share = (e: PointerEvent, i: number) => {
    if (e.button) return;
    e.preventDefault();
    const { curve0, lengths0, total } = start();
    const width = box.current?.clientWidth || size.w;
    const x0 = e.clientX;
    let next = lengths0;
    drag(
      (v) => {
        const [a, b] = moveBoundary(lengths0[i]!, lengths0[i + 1]!, v.clientX - x0, width, total);
        next = lengths0.map((d, k) => (k === i ? a : k === i + 1 ? b : d));
        setDraft({ curve: curve0, lengths: next });
      },
      () => {
        setDraft(null);
        if (next === lengths0) return;
        const flow = flowOf(store.get().project, scene);
        edit(scene, { pace: flow.pace, speed: flow.speed }, next);
      },
    );
  };

  const down = (e: PointerEvent<SVGSVGElement>) => {
    if (e.button || !svg.current) return;
    const target = e.target as Element;
    const handle = target.closest('[data-h]')?.getAttribute('data-h');
    const point = target.closest('[data-p]')?.getAttribute('data-p');
    const onLine = !!target.closest('[data-line]');
    if (!handle && point == null && !onLine) return;
    e.preventDefault();
    const rect = svg.current.getBoundingClientRect();
    const at = (v: { clientX: number; clientY: number }) => pointerToCurve(v.clientX, v.clientY, rect);
    const { curve0, lengthsOf, commit } = start();
    let work = curve0;
    const show = (c: Curve) => {
      work = c;
      setDraft({ curve: c, lengths: lengthsOf(c) });
    };
    const done = () => {
      setDraft(null);
      if (work !== curve0) commit(work);
    };

    if (handle) {
      const i = Number(handle.slice(0, -1));
      const k = handle.slice(-1) as 'a' | 'b';
      drag((v) => show(moveHandle(curve0, i, k, ...at(v), !v.altKey)), done);
      return;
    }
    const t0 = performance.now();
    let base = curve0;
    let i = Number(point);
    const adding = onLine && point == null;
    if (adding) {
      const added = !isAddLocked(t0 - times.current.removed) && addPoint(curve0, clampAddX(at(e)[0]));
      if (!added) return;
      base = added.curve;
      i = added.index;
      times.current.added = t0;
      show(base);
    }
    setSelected(i);
    focusAfter.current = i;
    const inner = isInnerPoint(base, i);
    const x0 = e.clientX;
    const y0 = e.clientY;
    let far = 0;
    drag(
      (v) => {
        far = Math.max(far, Math.hypot(v.clientX - x0, v.clientY - y0));
        if (far >= MOVE_PX) show(movePoint(base, i, ...at(v)));
      },
      () => {
        const t = performance.now();
        const click = isClickPress(far, t - t0);
        if (click && far >= MOVE_PX) work = base;
        if (shouldRemoveOnClick(click, adding, inner, t - times.current.added)) {
          work = removePoint(base, i);
          times.current.removed = t;
          setSelected(null);
          focusAfter.current = null;
        }
        done();
      },
    );
  };

  const key = (e: KeyboardEvent<SVGSVGElement>) => {
    const raw = (e.target as Element).closest('[data-p]')?.getAttribute('data-p');
    if (raw == null) return;
    const i = Number(raw);
    const { curve0, commit } = start();
    const apply = (c: Curve, focus: number) => {
      focusAfter.current = focus;
      setSelected(focus);
      commit(c, true);
    };
    const step = arrowStep(e.key);
    if (step) {
      e.preventDefault();
      e.stopPropagation();
      apply(nudgePoint(curve0, i, step[0], step[1]), i);
    } else if (e.key === 'Delete' || e.key === 'Backspace') {
      e.preventDefault();
      e.stopPropagation();
      if (isInnerPoint(curve0, i)) apply(removePoint(curve0, i), Math.max(0, i - 1));
    } else if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      const added = addPointBetween(curve0, i);
      if (added) apply(added.curve, added.index);
    }
  };

  const select = (target: EventTarget) => {
    const raw = (target as Element).getAttribute('data-p');
    if (raw != null) setSelected(Number(raw));
  };
  const rightClick = (e: MouseEvent) => {
    const raw = (e.target as Element).getAttribute('data-p');
    if (raw == null) return;
    e.preventDefault();
    const { curve0, commit } = start();
    if (!isInnerPoint(curve0, Number(raw))) return;
    setSelected(null);
    commit(removePoint(curve0, Number(raw)));
  };

  return (
    <div ref={box} className="tw:flex tw:min-h-0 tw:min-w-0 tw:flex-1 tw:flex-col" data-graph={scene}>
      <div ref={plot} className="tw:relative tw:min-h-140 tw:flex-1">
      <svg
        ref={svg}
        role="group"
        aria-label={mode === 'pace' ? 'Pacing curve' : 'Speed curve'}
        className="tw:absolute tw:inset-0 tw:size-full tw:touch-none tw:select-none"
        onPointerDown={down}
        onPointerOver={(e) => !e.buttons && select(e.target)}
        onFocus={(e) => select(e.target)}
        onContextMenu={rightClick}
        onKeyDown={key}
        onBlur={() => film.endStep()}
      >
        <Plot curve={curve} mode={mode} width={size.w} height={size.h} edges={frameStarts(frames).slice(1)} selected={selected} ends={ends} />
      </svg>
      </div>
      <Strip
        frames={frames.map((f, i) => ({
          ...f,
          number: first + i,
          img: images[i] ? src(images[i]) : undefined,
          played: Math.round(playedSeconds(frameSpeed(drafted, f), f.dur) * 10) / 10,
        }))}
        onShare={share}
      />
    </div>
  );
});
