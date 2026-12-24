/* The new flow functions must give what the old app/flow.js gave. old-results.json is written by scripts/record-flow.mjs */
import { readFileSync } from 'node:fs';
import { describe, expect, test } from 'vitest';
import * as flow from './index';
import type { Curve, Frame, FilmData, FlowMode, JoinTo, Scene } from './index';

type Input = Record<string, unknown>;
interface RecordedCase {
  fn: string;
  input: Input;
  output: unknown;
}
interface FilmJson {
  frames: Frame[];
  scenes: Scene[];
  joins: Record<number, JoinTo>;
  renderedIds: number[];
}

const recorded = JSON.parse(
  readFileSync(new URL('./old-results.json', import.meta.url), 'utf8'),
) as { count: number; cases: RecordedCase[] };

/* the box the plot is drawn in, the same as the recorder's */
const BOX = { left: 100, top: 50, width: 400, height: 120 };
const SAMPLE_XS = [0, 0.13, 0.37, 0.5, 0.81, 1];

/* the JSON the old code gives: undefined is left out and -0 becomes 0 */
const canon = (x: unknown): unknown => JSON.parse(JSON.stringify(x ?? null));

function filmOf(j: FilmJson): FilmData {
  const rendered = new Set(j.renderedIds);
  return {
    frames: j.frames.map((f) => ({ ...f })),
    scenes: j.scenes,
    joins: j.joins,
    rendered: (c) => (rendered.has(c[0].id) ? `clips/clip-${c[0].id}.mp4` : undefined),
  };
}

const filmIn = (i: Input): FilmData => filmOf(i.film as FilmJson);
const frameIn = (film: FilmData, id: number): Frame => {
  const f = film.frames.find((x) => x.id === id);
  if (!f) throw new Error(`no frame ${id}`);
  return f;
};
const sceneIn = (film: FilmData, id: number): Scene => {
  const s = flow.sceneOf(film, id);
  if (!s) throw new Error(`no scene ${id}`);
  return s;
};
const stepIn = (key: string): [number, number] => {
  const s = flow.arrowStep(key);
  if (!s) throw new Error(`no step for ${key}`);
  return s;
};

/* the scene and the toast as the old code left them after an edit */
function outputOf(film: FilmData, sceneId: number, message: string | null): unknown {
  const s = sceneIn(film, sceneId);
  return canon({ pace: s.pace, speed: s.speed, durs: film.frames.map((f) => f.dur), toast: message });
}

/* one edit of a scene's curve, the way the handlers do it: the weights come from the curve before the change */
function editScene(
  film: FilmData,
  sceneId: number,
  flK: FlowMode,
  mutate: (c: Curve) => Curve,
  paced: boolean,
): unknown {
  const before = flow.sceneFlowOf(film, sceneIn(film, sceneId));
  const weights = flow.frameWeights(before.frames, before.pace);
  const len = flow.sumSeconds(before.frames);
  let after = flow.withCurve(before, flK, mutate(before[flK] ?? flow.steadyCurve()));
  if (paced && flK === 'pace') after = flow.paceFrames(after, weights, len);
  const done = flow.finishEdit(film, sceneId, before, after);
  return outputOf(done.film, sceneId, done.message);
}

/* a point of the plot from the pixels the pointer reports, as the handlers read it */
const pointAt = (clientX: number, clientY: number): [number, number] => flow.pointerToCurve(clientX, clientY, BOX);

/* the functions for each recorded group. Each takes the recorded input and returns what the new code gives */
const impl: Record<string, (i: Input) => unknown> = {
  curve: (i) => {
    const v = flow.curveFn((i.p as Curve | null) ?? undefined);
    return SAMPLE_XS.map((x) => v(x));
  },
  weights: (i) => flow.frameWeights(i.frames as Frame[], (i.p as Curve | null) ?? undefined),
  share: (i) => flow.shareLength(i.w as number[], (i.p as Curve | null) ?? undefined, i.len as number),
  timeline: (i) =>
    flow.frameSpans(filmIn(i)).map((s) => ({ id: s.f.id, a: s.a, b: s.b, x: s.x, n: s.n })),
  filmLen: (i) => flow.filmLength(filmIn(i)),
  filmSays: (i) => flow.filmSaysText(filmIn(i)),
  flowKey: (i) => {
    const film = filmIn(i);
    const hashed: string[] = [];
    const key = flow.flowKey(film, (text) => {
      hashed.push(text);
      return 'H';
    });
    return { key, payload: hashed[0] ?? null };
  },
  filmDur: (i) => {
    const film = filmIn(i);
    return flow.filmDuration(film, frameIn(film, i.frameId as number));
  },
  lastIn: (i) => {
    const film = filmIn(i);
    return flow.isLastOfScene(film, frameIn(film, i.frameId as number));
  },
  fxOf: (i) => {
    const film = filmIn(i);
    return canon(flow.filmEffectAfter(film, frameIn(film, i.frameId as number)));
  },
  goes: (i) => {
    const film = filmIn(i);
    return flow.transitionLabel(film, frameIn(film, i.frameId as number));
  },
  fxLen: (i) => {
    const film = filmIn(i);
    return flow.filmEffectSeconds(film, frameIn(film, i.frameId as number));
  },
  speedOf: (i) => {
    const film = filmIn(i);
    const f = frameIn(film, i.frameId as number);
    const sp = flow.frameSpeed(film, f);
    if (!sp) return null;
    return [0, 0.1, 0.5, 1].map((t) => sp(t * f.dur));
  },
  flowSays: (i) => {
    const film = filmIn(i);
    const frames = flow.sceneFrames(film, sceneIn(film, i.sceneId as number));
    return flow.flowSaysText(film, frames, i.flK as FlowMode, i.lv as flow.ViewLevel);
  },
  clipDur: (i) => {
    const film = filmIn(i);
    const clip = (i.frameIds as number[]).map((id) => frameIn(film, id));
    return flow.clipFilmSeconds(film, clip);
  },
  speeds: (i) => {
    const film = filmIn(i);
    const clip = (i.frameIds as number[]).map((id) => frameIn(film, id));
    return flow.clipSpeedSamples(film, clip);
  },
  flowAdd: (i) => {
    const film = filmIn(i);
    const flK = i.flK as FlowMode;
    const curve = sceneIn(film, 1)[flK] ?? flow.steadyCurve();
    const r = flow.addPoint(curve, i.x as number);
    return { ok: r !== null, curve: canon(r ? r.curve : curve) };
  },
  flowDel: (i) =>
    editScene(filmIn(i), 1, i.flK as FlowMode, (c) => flow.removePoint(c, i.i as number), true),
  presetApply: (i) =>
    editScene(filmIn(i), 1, i.flK as FlowMode, () => flow.presetCurve(i.preset as flow.FlowPresetName), true),
  chooseTransition: (i) => {
    const film = filmIn(i);
    const choice: flow.TransitionChoice =
      i.mode === 'fx'
        ? { mode: 'fx', kind: (i.kind as string) ?? '', len: i.len as string }
        : { mode: 'h3', text: i.text as string, len: i.len as string };
    const next = flow.applyTransition(film, i.frameId as number, choice);
    return canon({
      scenes: next.scenes.map((s) => ({ id: s.id, out: s.out ?? null })),
      joins: next.joins,
    });
  },
  'edit.keydown': (i) => {
    const [dx, dy] = stepIn(i.key as string);
    return editScene(filmIn(i), 1, i.flK as FlowMode, (c) => flow.nudgePoint(c, i.i as number, dx, dy), true);
  },
  'edit.length': (i) => {
    const film = filmIn(i);
    const before = flow.sceneFlowOf(film, sceneIn(film, 1));
    const weights = flow.frameWeights(before.frames, before.pace);
    const len = flow.sumSeconds(before.frames);
    const n = flow.lengthFromInput(i.value as string, len, before.frames.length);
    const done = flow.finishEdit(film, 1, before, flow.paceFrames(before, weights, n));
    return outputOf(done.film, 1, done.message);
  },
  'edit.addOnLine': (i) => {
    const film = filmIn(i);
    const flK = i.flK as FlowMode;
    const before = flow.sceneFlowOf(film, sceneIn(film, 1));
    const curve = before[flK] ?? flow.steadyCurve();
    const [x] = pointAt(BOX.left + 400 * (i.x as number), BOX.top + 60);
    const added = flow.addPoint(curve, flow.clampAddX(x));
    /* a point that cannot get handles is not added, and the handler returns before it says anything */
    if (!added) return outputOf(film, 1, null);
    const done = flow.finishEdit(film, 1, before, flow.withCurve(before, flK, added.curve));
    return outputOf(done.film, 1, done.message);
  },
  'edit.dragPoint': (i) => {
    const [to, yPx] = i.to as [number, number];
    const [x, y] = pointAt(BOX.left + 400 * to, BOX.top + yPx);
    return editScene(filmIn(i), 1, i.flK as FlowMode, (c) => flow.movePoint(c, i.i as number, x, y), true);
  },
  'edit.clickRemovesPoint': (i) =>
    editScene(filmIn(i), 1, i.flK as FlowMode, (c) => flow.removePoint(c, i.i as number), true),
  'edit.contextRemovesPoint': (i) =>
    editScene(filmIn(i), 1, i.flK as FlowMode, (c) => flow.removePoint(c, i.i as number), true),
  'edit.dragHandle': (i) => {
    const [to, yPx] = i.to as [number, number];
    const [x, y] = pointAt(BOX.left + 400 * to, BOX.top + yPx);
    return editScene(
      filmIn(i),
      1,
      i.flK as FlowMode,
      (c) => flow.moveHandle(c, i.i as number, i.k as 'a' | 'b', x, y, i.mirror as boolean),
      true,
    );
  },
  'edit.dragBoundary': (i) => {
    const film = filmIn(i);
    const before = flow.sceneFlowOf(film, sceneIn(film, 1));
    const idx = i.i as number;
    const a = before.frames[idx];
    const b = before.frames[idx + 1];
    const len = flow.sumSeconds(before.frames);
    const [na, nb] = flow.moveBoundary(a.dur, b.dur, i.dx as number, i.width as number, len);
    const frames = before.frames.map((f, k) => (k === idx ? { ...f, dur: na } : k === idx + 1 ? { ...f, dur: nb } : f));
    const done = flow.finishEdit(film, 1, before, { ...before, frames });
    return outputOf(done.film, 1, done.message);
  },
};

describe('the flow ported from app/flow.js', () => {
  test('the recording has at least 30 varied cases', () => {
    expect(recorded.cases.length).toBeGreaterThanOrEqual(30);
    expect(recorded.count).toBe(recorded.cases.length);
  });

  test.each(recorded.cases.map((c, n) => [n, c.fn, c] as const))('case %i: %s', (_n, fn, c) => {
    const run = impl[fn];
    if (!run) throw new Error(`no port for ${fn}`);
    expect(canon(run(c.input))).toEqual(c.output);
  });
});

describe('pure helpers', () => {
  test('rounding and clamping keep the old values', () => {
    expect(flow.roundTenth(1.25)).toBe(1.3);
    expect(flow.roundMilli(0.0004)).toBe(0);
    expect(flow.clamp(3, 0, 2)).toBe(2);
    expect(flow.pluralize(1, 'frame')).toBe('1 frame');
    expect(flow.pluralize(0, 'frame')).toBe('0 frames');
  });

  test('a flat curve changes nothing and a steady one is not flat', () => {
    expect(flow.isFlat(undefined)).toBe(true);
    expect(flow.isFlat(flow.steadyCurve())).toBe(true);
    expect(flow.isFlat(flow.presetCurve('Peak'))).toBe(false);
  });

  test('edits never change their input', () => {
    const curve = flow.presetCurve('Peak');
    const before = JSON.stringify(curve);
    flow.movePoint(curve, 1, 0.6, 0.5);
    flow.removePoint(curve, 1);
    flow.addPoint(curve, 0.25);
    flow.moveHandle(curve, 1, 'a', 0.3, 0.2, true);
    expect(JSON.stringify(curve)).toBe(before);
  });

  test('the length field stays within the limits of the frames', () => {
    expect(flow.lengthFromInput('abc', 4, 3)).toBe(4);
    expect(flow.lengthFromInput('0.1', 4, 3)).toBe(1.5);
    expect(flow.lengthFromInput('9000', 4, 3)).toBe(600);
  });

  test('the change message says what changed', () => {
    expect(flow.changeMessage(0, 0)).toBe('The flow of this scene changed');
    expect(flow.changeMessage(1, 1)).toBe('1 frame changed length, 1 clip needs rendering again');
    expect(flow.changeMessage(2, 3)).toBe('2 frames changed length, 3 clips need rendering again');
  });
});

/* helpers whose old code was inline in the handlers and drawing, so no recorded call covers them. Expectations follow the old lines */
describe('helpers moved out of the handlers and the drawing', () => {
  const film: FilmData = {
    frames: [
      { id: 1, sc: 1, dur: 2 },
      { id: 2, sc: 1, dur: 2 },
      { id: 3, sc: 2, dur: 1 },
    ],
    scenes: [{ id: 1, d: { art: { set: 'hall' } }, plan: 'p' }, { id: 2 }],
    joins: {},
    rendered: () => undefined,
  };

  test('gestures: clicks, locks and removal on click', () => {
    expect(flow.isClickPress(3, 900)).toBe(true);
    expect(flow.isClickPress(8, 300)).toBe(true);
    expect(flow.isClickPress(8, 400)).toBe(false);
    expect(flow.isClickPress(20, 100)).toBe(false);
    expect(flow.isAddLocked(449)).toBe(true);
    expect(flow.isAddLocked(450)).toBe(false);
    expect(flow.shouldRemoveOnClick(true, false, true, 500)).toBe(true);
    expect(flow.shouldRemoveOnClick(true, true, true, 500)).toBe(false);
    expect(flow.shouldRemoveOnClick(true, false, true, 400)).toBe(false);
  });

  test('keys, add limits and pointer positions', () => {
    expect(flow.arrowStep('ArrowUp')).toEqual([0, 0.1]);
    expect(flow.arrowStep('Tab')).toBeNull();
    expect(flow.clampAddX(0)).toBe(0.02);
    expect(flow.clampAddX(1)).toBe(0.98);
    expect(flow.pointerToCurve(300, 110, BOX)).toEqual([0.5, 0]);
    expect(flow.pointerToCurve(300, 50, BOX)[1]).toBe(2);
    expect(flow.handleTip({ x: 0.9, y: 1.9, b: [0.5, 0.5] }, 'b')).toEqual({ x: 1, y: 2 });
    expect(flow.handleTip({ x: 0.5, y: 0 }, 'a')).toBeNull();
  });

  test('plot labels and the frame starts', () => {
    expect(flow.frameStarts([{ id: 1, sc: 1, dur: 2 }, { id: 2, sc: 1, dur: 2 }])).toEqual([0, 0.5]);
    expect(flow.curveEndLabels('speed')).toEqual(['Fast', 'Slow']);
    expect(flow.pointValueText(1, 'pace')).toBe('2.00 times as quick');
    expect(flow.frameSharePercent(1, 4)).toBe(25);
    expect(flow.filmColumnWidth([{ id: 1, sc: 1, dur: 0.5 }])).toEqual({ flex: 0.5, minWidth: 110 });
    expect(flow.filmColumnWidth(film.frames.slice(0, 2).concat(film.frames.slice(0, 2), [film.frames[0]]))).toEqual({
      flex: 10,
      minWidth: 180,
    });
    expect(flow.lengthFieldLimits(3)).toEqual({ min: 1.5, max: 600 });
    expect(flow.playedChange(film, film.frames[0])).toBeNull();
  });

  test('deleting a scene: files, megabytes, joins, plans and renders', () => {
    expect(flow.clipFileRegex([1, 2]).test('clips/preview-2-3.mp4')).toBe(true);
    expect(flow.clipFileRegex([1, 2]).test('clips/clip-9.mp4')).toBe(false);
    expect(flow.megabyteText(9.96)).toBe('10.0');
    expect(flow.megabyteText(12.4)).toBe('12');
    expect(flow.totalMegabytes([{ file: 'a', size: 2000000 }])).toBe(2);
    expect(flow.planHeirId([{ id: 2, d: { art: { set: 'hall' } } }], film.scenes[0], () => false)).toBe(2);
    expect(flow.planHeirId([{ id: 2, d: { art: { set: 'hall' } } }], film.scenes[0], () => true)).toBeUndefined();
    expect(flow.rendersWithout({ a: 'x.mp4', b: 'y.mp4' }, ['x.mp4'])).toEqual({ b: 'y.mp4' });
    const without = flow.filmWithoutScene({ ...film, joins: { 2: { text: 'Cut', len: 1 } } }, 2);
    expect(without.frames.map((f) => f.id)).toEqual([1, 2]);
    expect(without.joins).toEqual({});
    const files = flow.sceneClipFiles(
      { ...film, rendered: (c) => (c[0].id === 1 ? 'clips/clip-1.mp4' : c[0].id === 3 ? 'clips/clip-3.mp4' : undefined) },
      film.frames.filter((f) => f.sc === 1),
      [{ file: 'clips/clip-1.mp4', size: 1 }, { file: 'clips/clip-3.mp4', size: 1 }, { file: 'clips/preview-2.mp4', size: 1 }],
      (f) => `clips/preview-${f.id}.mp4`,
    );
    expect(files.map((x) => x.file)).toEqual(['clips/clip-1.mp4', 'clips/preview-2.mp4']);
  });

  test('the two clips of a join, for the dialog', () => {
    const span = flow.joinSpan(film, film.frames[1]);
    expect(span.fromScene).toBe(1);
    expect(span.toScene).toBe(2);
    expect(span.firstFrame).toBe(2);
    expect(span.lastFrame).toBe(3);
    expect(span.seconds).toBe(3);
    expect(flow.nextSceneNumber(film, film.frames[1])).toBe(2);
    expect(flow.nextSceneNumber(film, film.frames[0])).toBe(0);
    expect(flow.parseSeconds('')).toBe(1);
  });
});
