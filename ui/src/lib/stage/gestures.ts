/* One press on the view: a grip of the chosen person, somebody to move over the floor, or the empty view to look
   around. It changes the model while the button is down and reports when it comes up */
import { lensOf } from '../poses';
import { orbit, slide } from './camera';
import { follow } from './pointer';
import { dragOnFloor, pullGrip } from './pulls';
import type { Resources } from './resources';
import { ME } from './studio';
import { gripsIn, spotAt, spotsOf } from './spots';
import type { StageState } from './state';

/* a click with a trembling hand moves nothing */
const TREMBLE = 3;

export interface GestureHost {
  state: StageState;
  res: Resources;
  canvas: HTMLCanvasElement;
  redraw(): void;
  select(name: string): void;
  done(): void;
}

/** Starts a gesture and returns how to break it off. */
export function press(host: GestureHost, e: PointerEvent): () => void {
  const { state, res, canvas, redraw } = host;
  const view = state.view();
  const b = canvas.getBoundingClientRect();
  const W = canvas.width;
  const H = canvas.height;
  const at = (v: PointerEvent): [number, number] => [((v.clientX - b.left) / b.width) * W, ((v.clientY - b.top) / b.height) * H];
  const [x, y] = at(e);
  const hit = spotAt(spotsOf(view, res, W, H), x, y);
  const grip = gripsIn(view, state.selected, W, H)
    .map((q) => ({ ...q, d: Math.hypot(q.x - x, q.y - y) }))
    .sort((a, b) => a.d - b.d)[0];
  canvas.setPointerCapture?.(e.pointerId);

  /* calls go once the pointer has really moved, and tells at the end whether anything did */
  const pull = (go: (v: PointerEvent) => boolean, end: (moved: boolean) => void) => {
    let far = false;
    let moved = false;
    return follow(
      (v) => {
        if (!far) far = Math.hypot(v.clientX - e.clientX, v.clientY - e.clientY) > TREMBLE;
        if (far && go(v)) {
          moved = true;
          redraw();
        }
      },
      () => end(moved),
    );
  };
  const figureDone = (moved: boolean) => {
    if (moved) state.commit();
    host.done();
  };

  if (grip && grip.d < Math.max(W / 90, (9 * W) / b.width)) {
    const name = state.selected;
    const start = { figure: state.scene.who[name]!, grip, lens: lensOf(view.camera, W, H) };
    return pull((v) => {
      const [u, w] = at(v);
      state.setFigure(name, pullGrip(start, u - x, w - y));
      return true;
    }, figureDone);
  }

  const old = state.selected;
  host.select(hit?.a.name || (view.studio ? ME : ''));
  redraw();
  if (hit && !view.studio) {
    const name = hit.a.name;
    const lens = lensOf(view.camera, W, H);
    const [ax, ay] = lens.toScreen([hit.p.x, hit.p.y || 0, hit.p.z]);
    const dx = ax - x;
    const dy = ay - y;
    return pull((v) => {
      const [u, w] = at(v);
      const moved = dragOnFloor(state.scene.who[name]!, lens, u + dx, w + dy);
      if (moved) state.setFigure(name, moved);
      return !!moved;
    }, figureDone);
  }

  let px = e.clientX;
  let py = e.clientY;
  return pull(
    (v) => {
      const c = state.look ?? { ...state.scene.camera };
      state.look = v.shiftKey
        ? slide(c, v.clientX - px, v.clientY - py, b.width, b.height)
        : orbit(c, v.clientX - px, v.clientY - py);
      px = v.clientX;
      py = v.clientY;
      return true;
    },
    (moved) => {
      if (moved) state.looked();
      else if (old !== state.selected) redraw();
      host.done();
    },
  );
}
