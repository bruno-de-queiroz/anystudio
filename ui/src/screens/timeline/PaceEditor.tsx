/**
 * The pacing curve of one scene with its frame edges. Points, handles and edges move by mouse and keyboard.
 * A drag draws the SVG directly and stores the result once, at the end, as one undo step.
 */
import { memo, useLayoutEffect, useMemo, useRef, useState, type KeyboardEvent as ReactKeyboardEvent, type PointerEvent as ReactPointerEvent } from 'react';
import {
  addPoint, addPointBetween, arrowStep, clampAddX, frameWeights, isInnerPoint, movePoint, moveBoundary, moveHandle,
  nudgePoint, pointerToCurve, removePoint, shareLength, steadyCurve, type Curve,
} from '../../lib/flow';
import { shallow, useFilm, useFilmActions, useFilmStore } from '../../state';
import { flowOf, sceneSeconds } from './flow';
import { PACE_H, paceMarkup } from './pace-markup';

const MOVE_PX = 4;

/** Listens to one pointer gesture on the window until it ends. */
function drag(move: (e: PointerEvent) => void, end: () => void) {
  const stop = () => {
    removeEventListener('pointermove', move);
    removeEventListener('pointerup', stop);
    removeEventListener('pointercancel', stop);
    end();
  };
  addEventListener('pointermove', move);
  addEventListener('pointerup', stop);
  addEventListener('pointercancel', stop);
}

export const PaceEditor = memo(function PaceEditor({ scene }: { scene: number }) {
  const pace = useFilm((s) => s.project.scenes.find((x) => x.id === scene)?.pace as Curve | undefined);
  const lengths = useFilm((s) => sceneSeconds(s.project, scene), shallow);
  const film = useFilmActions();
  const store = useFilmStore();
  const svg = useRef<SVGSVGElement>(null);
  const layer = useRef<SVGGElement>(null);
  const focusAfter = useRef<number | null>(null);
  const [w, setW] = useState(600);
  const [sel, setSel] = useState<number | null>(null);
  const curve = useMemo(() => pace ?? steadyCurve(), [pace]);
  const html = useMemo(() => paceMarkup(curve, w, lengths, sel), [curve, w, lengths, sel]);

  useLayoutEffect(() => {
    const el = svg.current;
    if (!el) return;
    setW(Math.max(60, el.clientWidth || 600));
    const ro = new ResizeObserver(() => setW(Math.max(60, el.clientWidth)));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  // after a key press the point is drawn again: give its focus back
  useLayoutEffect(() => {
    if (focusAfter.current === null) return;
    layer.current?.querySelector<SVGElement>(`[data-p="${focusAfter.current}"][tabindex]`)?.focus();
    focusAfter.current = null;
  }, [html]);

  /** The scene as it is when an edit starts, and what a change of its curve gives. */
  const start = () => {
    const { pace: base, speed, frames } = flowOf(store.get().project, scene);
    const c0 = base ?? steadyCurve();
    const total = frames.reduce((a, f) => a + f.dur, 0);
    const weights = frameWeights(frames, c0);
    const lens0 = frames.map((f) => f.dur);
    return {
      c0, lens0, total, speed,
      lengthsOf: (c: Curve) => shareLength(weights, c, total),
      commit: (c: Curve, lens?: number[]) => film.editFlow(scene, { pace: c, speed }, lens ?? shareLength(weights, c, total)),
    };
  };

  const paint = (c: Curve, lens: number[], s: number | null) => {
    if (layer.current) layer.current.innerHTML = paceMarkup(c, svg.current?.clientWidth || w, lens, s);
  };

  const down = (e: ReactPointerEvent<SVGSVGElement>) => {
    if (e.button || !svg.current) return;
    const t = e.target as Element;
    const box = svg.current.getBoundingClientRect();
    const width = svg.current.clientWidth || w;
    const st = start();
    const { c0, lens0, total } = st;
    const dataOf = (sel: string) => t.closest(sel);
    const edge = dataOf('[data-b]');
    const handle = dataOf('[data-h]');
    const point = dataOf('[data-p]');
    if (edge) {
      e.preventDefault();
      const i = Number(edge.getAttribute('data-b'));
      const x0 = e.clientX;
      let next = lens0;
      drag(
        (v) => {
          const [a, b] = moveBoundary(lens0[i]!, lens0[i + 1]!, v.clientX - x0, width, total);
          next = lens0.map((d, k) => (k === i ? a : k === i + 1 ? b : d));
          paint(c0, next, sel);
        },
        () => next !== lens0 && film.editFlow(scene, { pace: c0, speed: st.speed }, next),
      );
    } else if (handle) {
      e.preventDefault();
      const [, i, k] = /^(\d+)([ab])$/.exec(handle.getAttribute('data-h') ?? '') ?? [];
      if (i === undefined) return;
      const p = Number(i);
      setSel(p);
      let work = c0;
      let moved = false;
      drag(
        (v) => {
          moved = true;
          const [x, y] = pointerToCurve(v.clientX, v.clientY, box);
          work = moveHandle(c0, p, k as 'a' | 'b', x, y, !v.altKey);
          paint(work, st.lengthsOf(work), p);
        },
        () => moved && st.commit(work),
      );
    } else if (point) {
      e.preventDefault();
      const i = Number(point.getAttribute('data-p'));
      setSel(i);
      const inner = isInnerPoint(c0, i);
      const x0 = e.clientX;
      const y0 = e.clientY;
      let far = 0;
      let work = c0;
      drag(
        (v) => {
          far = Math.max(far, Math.hypot(v.clientX - x0, v.clientY - y0));
          if (far < MOVE_PX) return;
          const [x, y] = pointerToCurve(v.clientX, v.clientY, box);
          work = movePoint(c0, i, x, y);
          paint(work, st.lengthsOf(work), i);
        },
        () => {
          // a press that does not move takes an inner point away, as a click did in the old flow
          if (far < MOVE_PX && inner) {
            setSel(null);
            st.commit(removePoint(c0, i));
          } else if (far >= MOVE_PX) st.commit(work);
        },
      );
    } else if (dataOf('[data-line]')) {
      const [x] = pointerToCurve(e.clientX, e.clientY, box);
      const added = addPoint(c0, clampAddX(x));
      if (added) {
        setSel(added.index);
        st.commit(added.curve);
      }
    }
  };

  const key = (e: ReactKeyboardEvent<SVGSVGElement>) => {
    const raw = (e.target as Element).closest('[data-p]')?.getAttribute('data-p');
    if (raw === null || raw === undefined) return;
    const i = Number(raw);
    const { c0, speed, lengthsOf } = start();
    // a run of key presses is one undo step
    const apply = (c: Curve | null, focus: number) => {
      if (!c) return;
      focusAfter.current = focus;
      setSel(focus);
      film.editFlow(scene, { pace: c, speed }, lengthsOf(c), { merge: `pace:${scene}` });
    };
    const step = arrowStep(e.key);
    if (step) {
      e.preventDefault();
      e.stopPropagation();
      apply(nudgePoint(c0, i, step[0], step[1]), i);
    } else if (e.key === 'Delete' || e.key === 'Backspace') {
      e.preventDefault();
      e.stopPropagation();
      if (isInnerPoint(c0, i)) apply(removePoint(c0, i), Math.max(0, i - 1));
    } else if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      const added = addPointBetween(c0, i);
      if (added) apply(added.curve, added.index);
    }
  };

  return (
    <div className="tw:mb-8" data-pace={scene}>
      <svg
        ref={svg}
        width="100%"
        height={PACE_H}
        role="group"
        aria-label="Pacing curve"
        className="tw:block tw:touch-none tw:select-none"
        onPointerDown={down}
        onKeyDown={key}
        onBlur={() => film.endStep()}
      >
        <g ref={layer} dangerouslySetInnerHTML={{ __html: html }} />
      </svg>
    </div>
  );
});
