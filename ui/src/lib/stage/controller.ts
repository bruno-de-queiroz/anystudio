/* The view on a canvas. It draws on the next frame, and only when something has changed. Dragging stays in here:
   the owner hears of it when the gesture ends */
import { aimAt, viewSize, zoom } from './camera';
import { drawCameraOutline, drawStage } from './draw';
import { press } from './gestures';
import { drawPoseOver } from './pictures';
import { turnFigure } from './placing';
import { isUndoKey } from './pointer';
import { releaseResources, retainResources, type Resources } from './resources';
import { StageState, type StageEvents } from './state';
import { drawStudioLines, drawTurntable, type TurnMode } from './studio';
import type { Camera, Layers, StageScene } from './types';

export interface StageProps {
  scene: StageScene;
  layers: Layers;
  selected: string;
  /** Something is being made: the view can be looked at, not changed. */
  busy: boolean;
  /** The small picture of all views of a turntable or a grid. */
  turntable?: { canvas: HTMLCanvasElement; mode: TurnMode } | null;
}

export interface StageOptions extends Partial<StageProps>, StageEvents {
  scene: StageScene;
  look?: Camera | null;
  resources?: Resources;
  /** false: there is nothing to take back here, so the key goes on. */
  onUndo?(): void | boolean;
  onError?(error: Error): void;
}

export interface Stage {
  update(props: Partial<StageProps>): void;
  /** New handlers; nothing is drawn. */
  listen(events: Omit<StageOptions, keyof StageProps>): void;
  lookBack(): void;
  putCamera(): void;
  resetCamera(home: Camera): void;
  lookAtSelected(): void;
  turnSelected(degrees: number): void;
  destroy(): void;
}

/* the look ends this long after the last turn of the wheel */
const WHEEL_REST_MS = 400;

export function createStage(canvas: HTMLCanvasElement, options: StageOptions): Stage {
  const res = options.resources ?? retainResources();
  let events = options as Omit<StageOptions, keyof StageProps>;
  const props: StageProps = {
    scene: options.scene,
    layers: options.layers ?? { texture: true, controlNet: false },
    selected: options.selected ?? '',
    busy: options.busy ?? false,
    turntable: options.turntable ?? null,
  };
  const state = new StageState(() => events);
  state.setScene(props.scene);
  state.selected = props.selected;
  state.look = options.look ?? null;
  let frame = 0;
  let wheelTimer: ReturnType<typeof setTimeout> | undefined;
  let release: (() => void) | null = null;

  const draw = () => {
    frame = 0;
    const view = state.view();
    const size = viewSize(view, canvas.width);
    canvas.height = size.height; /* also resets the drawing state */
    const { texture, controlNet } = props.layers;
    try {
      drawStage(canvas, view, res, { texture, marks: { selected: state.selected } });
      if (controlNet && !view.studio && view.place) drawPoseOver(canvas, view, res, texture);
      if (view.studio) drawStudioLines(canvas, view, res);
      if (state.look) drawCameraOutline(canvas, state.scene.camera, state.look);
      if (props.turntable) drawTurntable(props.turntable.canvas, state.scene, props.turntable.mode, res);
    } catch (error) {
      events.onError?.(error as Error);
    }
  };
  const redraw = () => {
    frame ||= requestAnimationFrame(draw);
  };
  const select = (name: string) => {
    if (name === state.selected) return;
    state.selected = name;
    events.onSelect?.(name);
  };

  const onPointerDown = (e: PointerEvent) => {
    if (props.busy) return;
    e.preventDefault();
    if (e.button) return;
    release?.();
    state.held = true;
    release = press({ state, res, canvas, redraw, select, done: () => { state.held = false; release = null; redraw(); } }, e);
  };
  const onWheel = (e: WheelEvent) => {
    if (props.busy) return;
    e.preventDefault();
    state.look = zoom(state.look ?? state.scene.camera, e.deltaY);
    redraw();
    clearTimeout(wheelTimer);
    wheelTimer = setTimeout(() => state.looked(), WHEEL_REST_MS);
  };
  const onKey = (e: KeyboardEvent) => {
    if (!events.onUndo || !isUndoKey(e)) return;
    if (!props.busy && !state.held && events.onUndo() === false) return;
    e.preventDefault();
  };

  canvas.addEventListener('pointerdown', onPointerDown);
  canvas.addEventListener('wheel', onWheel, { passive: false });
  // before the page's own undo, which leaves a key alone that was taken
  document.addEventListener('keydown', onKey, true);
  const unsubscribe = res.subscribe(redraw);
  redraw();

  const moveCamera = (camera: Camera) => {
    state.look = null;
    state.scene = { ...state.scene, camera };
    events.onLook?.(null);
    events.onCamera?.({ ...camera });
    redraw();
  };

  return {
    update(next) {
      const changed = (Object.keys(next) as (keyof StageProps)[]).filter((k) => next[k] !== props[k]);
      if (!changed.length) return;
      Object.assign(props, next);
      if (changed.includes('scene')) state.setScene(props.scene);
      if (changed.includes('selected')) state.selected = props.selected;
      redraw();
    },
    listen(next) {
      events = next;
    },
    lookBack() {
      state.look = null;
      state.looked();
      redraw();
    },
    putCamera() {
      if (state.look && !props.busy) moveCamera({ ...state.look });
    },
    resetCamera(home) {
      if (!props.busy) moveCamera({ ...home, ty: home.ty ?? 0.95 });
    },
    lookAtSelected() {
      const p = state.scene.who[state.selected];
      if (!p || props.busy) return;
      state.look = aimAt(state.look ?? state.scene.camera, p);
      state.looked();
      redraw();
    },
    turnSelected(degrees) {
      if (!state.scene.who[state.selected] || props.busy) return;
      state.commit(turnFigure(state.scene.who, state.selected, degrees));
      redraw();
    },
    destroy() {
      cancelAnimationFrame(frame);
      clearTimeout(wheelTimer);
      release?.();
      canvas.removeEventListener('pointerdown', onPointerDown);
      canvas.removeEventListener('wheel', onWheel);
      document.removeEventListener('keydown', onKey, true);
      unsubscribe();
      if (!options.resources) releaseResources();
    },
  };
}
