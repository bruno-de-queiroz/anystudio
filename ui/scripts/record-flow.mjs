// Records what the old app/flow.js does, so the TypeScript port in src/lib/flow can be checked against it.
// Run from ui/: node scripts/record-flow.mjs   (writes src/lib/flow/old-results.json)
import { readFileSync, writeFileSync } from 'node:fs';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';

const OLD_FLOW = new URL('../../app/flow.js', import.meta.url);
const OUT = new URL('../src/lib/flow/old-results.json', import.meta.url);
const SOURCE = readFileSync(OLD_FLOW, 'utf8');

// ---- made-up inputs -------------------------------------------------------

// A tiny seeded random generator, so the file is the same on every run.
let seed = 20261224;
const rnd = () => {
  seed = (seed * 1103515245 + 12345) & 0x7fffffff;
  return seed / 0x7fffffff;
};
const round = (x, d) => Math.round(x * 10 ** d) / 10 ** d;
const pick = (xs) => xs[Math.floor(rnd() * xs.length)];

// A curve with points that each have the handles the old code needs.
function randomCurve(flat = false) {
  const n = 2 + Math.floor(rnd() * 4);
  const xs = [0];
  for (let i = 1; i < n - 1; i++) xs.push(round(0.05 + rnd() * 0.9, 3));
  xs.push(1);
  xs.sort((a, b) => a - b);
  const pts = xs.map((x, i) => {
    const y = flat ? 0 : round(rnd() * 4 - 2, 2);
    const p = { x, y };
    if (i > 0) p.a = [-round(rnd() * 0.3, 3), flat ? 0 : round(rnd() * 2 - 1, 2)];
    if (i < n - 1) p.b = [round(rnd() * 0.3, 3), flat ? 0 : round(rnd() * 2 - 1, 2)];
    return p;
  });
  return pts;
}

const PRESET_CURVES = {
  Peak: [
    { x: 0, y: -0.8, b: [0.25, 0] },
    { x: 0.5, y: 1.2, a: [-0.2, 0], b: [0.2, 0] },
    { x: 1, y: -0.8, a: [-0.25, 0] },
  ],
  Steady: [
    { x: 0, y: 0, b: [0.33, 0] },
    { x: 1, y: 0, a: [-0.33, 0] },
  ],
};

// A film made of scenes with frames in order. Joins are H3 joins by frame id.
function randomFilm({ scenes = 2, frames = 5, joinRate = 0.3, curves = true, outs = true } = {}) {
  const sceneList = [];
  for (let s = 1; s <= scenes; s++) {
    const sc = { id: s };
    if (curves && rnd() < 0.6) sc.pace = randomCurve(rnd() < 0.2);
    if (curves && rnd() < 0.5) sc.speed = randomCurve(rnd() < 0.2);
    if (outs && rnd() < 0.7) sc.out = { k: pick(['dissolve', 'black', 'white', 'wipe']), len: round(0.2 + rnd() * 4.8, 1) };
    sceneList.push(sc);
  }
  const frameList = [];
  let id = 1;
  for (let s = 1; s <= scenes; s++) {
    const count = Math.max(1, Math.round(frames / scenes + rnd() * 2 - 1));
    for (let j = 0; j < count; j++) frameList.push({ id: id++, sc: s, dur: round(0.5 + rnd() * 5.5, 1) });
  }
  const joins = {};
  for (const f of frameList) if (rnd() < joinRate) joins[f.id] = { text: 'Match cut', len: round(0.2 + rnd() * 3, 1) };
  const renderedIds = frameList.filter(() => rnd() < 0.4).map((f) => f.id);
  return { frames: frameList, scenes: sceneList, joins, renderedIds };
}

// The hand-made films: empty, one clip, every transition, extreme speeds, short and long clips.
const FILMS = {
  empty: { frames: [], scenes: [], joins: {}, renderedIds: [] },
  oneScene: { frames: [{ id: 1, sc: 1, dur: 3 }], scenes: [{ id: 1 }], joins: {}, renderedIds: [] },
  oneClipRendered: {
    frames: [{ id: 1, sc: 1, dur: 2.5 }],
    scenes: [{ id: 1, pace: PRESET_CURVES.Peak }],
    joins: {},
    renderedIds: [1],
  },
  everyTransition: {
    frames: [
      { id: 1, sc: 1, dur: 2 },
      { id: 2, sc: 1, dur: 1.5 },
      { id: 3, sc: 2, dur: 2.5 },
      { id: 4, sc: 3, dur: 3 },
      { id: 5, sc: 4, dur: 1 },
    ],
    scenes: [
      { id: 1, out: { k: 'dissolve', len: 1 } },
      { id: 2, out: { k: 'black', len: 0.5 } },
      { id: 3, out: { k: 'white', len: 2 } },
      { id: 4, out: { k: 'wipe', len: 0.2 } },
    ],
    joins: { 2: { text: 'Whip pan', len: 1 } },
    renderedIds: [2],
  },
  extremeSpeeds: {
    frames: [
      { id: 1, sc: 1, dur: 4 },
      { id: 2, sc: 1, dur: 0.5 },
      { id: 3, sc: 2, dur: 15 },
    ],
    scenes: [
      { id: 1, speed: [{ x: 0, y: 2, b: [0.4, 0] }, { x: 1, y: -2, a: [-0.4, 0] }] },
      { id: 2, speed: [{ x: 0, y: -2, b: [0.5, 0] }, { x: 0.5, y: 2, a: [-0.2, 0], b: [0.2, 0] }, { x: 1, y: -2, a: [-0.3, 0] }] },
    ],
    joins: {},
    renderedIds: [],
  },
  shortAndLong: {
    frames: [
      { id: 1, sc: 1, dur: 0.5 },
      { id: 2, sc: 1, dur: 15 },
      { id: 3, sc: 2, dur: 0.5 },
    ],
    scenes: [{ id: 1, pace: PRESET_CURVES.Peak, out: { k: 'wipe', len: 5 } }, { id: 2 }],
    joins: {},
    renderedIds: [],
  },
};

// ---- the old code, run in a vm with stub globals -------------------------

// The globals of app.js that flow.js reads. The four helpers are copied from app.js line for line.
function world(film, { flK = 'pace', lv = 'film', id = null, trM = 'fx', dom = {} } = {}) {
  const frames = film.frames.map((f) => ({ ...f }));
  const scenes = film.scenes.map((s) => structuredClone(s));
  const trans = structuredClone(film.joins ?? {});
  const renderedIds = new Set(film.renderedIds ?? []);
  const listeners = {};
  const gesture = {};
  const clock = { now: 10000 };
  const log = { toasts: [] };
  const sandbox = {
    frames,
    scenes,
    trans,
    pk: { lv, id },
    sc: (x) => scenes.find((s) => s.id == x),
    inS: (x) => frames.filter((f) => f.sc == x.id),
    T: (f) => trans[f.id],
    fi: (x) => frames.find((f) => f.id == x),
    sum: (c) => Math.round(c.reduce((a, f) => a + +f.dur, 0) * 1000) / 1000,
    clips() {
      const r = [];
      let c = [];
      frames.forEach((f, i) => {
        c.push(f);
        if (!trans[f.id] || i == frames.length - 1) {
          r.push(c);
          c = [];
        }
      });
      return r;
    },
    rendered: (c) => (renderedIds.has(c[0].id) ? `clips/clip-${c[0].id}.mp4` : undefined),
    hash: (s) => {
      sandbox.hashedText = s;
      return 'H';
    },
    draw() {},
    show() {},
    play() {},
    toast: (html) => log.toasts.push(html),
    drag: (mv, end) => {
      gesture.mv = mv;
      gesture.end = end;
    },
    dlg: { close() {} },
    $: (sel) => dom[sel] ?? null,
    performance: { now: () => clock.now },
    document: {
      addEventListener: (type, fn) => {
        (listeners[type] ??= []).push(fn);
      },
      querySelector: () => null,
      querySelectorAll: () => [],
      getElementById: () => null,
    },
    addEventListener() {},
  };
  const ctx = vm.createContext(sandbox);
  vm.runInContext(SOURCE, ctx, { filename: 'app/flow.js' });
  // flow.js sets these as top-level lets; assign them and stub the drawing function
  vm.runInContext(`flK=${JSON.stringify(flK)};flS=-1;flW=0;trM=${JSON.stringify(trM)};flowOne=function(){};`, ctx);
  return { ctx, sandbox, listeners, gesture, clock, log, scenes, frames, trans };
}

const canon = (x) => JSON.parse(JSON.stringify(x ?? null));
const toastText = (log) => {
  const html = log.toasts.at(-1);
  if (!html) return null;
  return html.match(/<span>([\s\S]*?)<\/span>/)[1];
};

// What an edit leaves behind: the scene's frames and curves, and the toast text.
function sceneAfter(w, sceneId) {
  const S = w.sandbox.scenes.find((s) => s.id === sceneId);
  return canon({
    pace: S.pace,
    speed: S.speed,
    durs: w.sandbox.frames.map((f) => f.dur),
    toast: toastText(w.log),
  });
}

// A canvas-like box for the plot, and the scene's flow element.
const BOX = { left: 100, top: 50, width: 400, height: 120 };
function plotElement(sceneId, width) {
  const G = {
    dataset: { id: String(sceneId) },
    clientWidth: width,
    contains: () => false,
    closest: () => G,
    querySelector: () => ({ focus() {}, getBoundingClientRect: () => BOX }),
  };
  return G;
}

// one shared context for the pure functions with no film state
let pureCtx = null;
function vmFor() {
  if (!pureCtx) pureCtx = world({ frames: [], scenes: [], joins: {} }).ctx;
  return pureCtx;
}
const run = (code, ctx) => vm.runInContext(code, ctx);

const cases = [];
const record = (fn, input, output) => cases.push({ fn, input: canon(input), output: canon(output) });

// --- the curve and the share of time -------------------------------------
const curveInputs = [null, [...PRESET_CURVES.Steady], PRESET_CURVES.Peak, randomCurve(), randomCurve(), randomCurve(true), [{ x: 0, y: 2, b: [0.5, 0] }, { x: 1, y: -2, a: [-0.5, 0] }], [{ x: 0, y: -2, b: [0.2, 0] }, { x: 0.3, y: 2, a: [-0.1, 0], b: [0.1, 0] }, { x: 1, y: 0, a: [-0.5, 0] }]];
for (const p of curveInputs) {
  const v = run('curve', vmFor())(p ?? undefined);
  record('curve', { p }, [0, 0.13, 0.37, 0.5, 0.81, 1].map((x) => v(x)));
}

for (let k = 0; k < 6; k++) {
  const film = randomFilm({ scenes: 1, frames: 2 + k });
  const L = film.frames.map((f) => ({ dur: f.dur }));
  const p = k % 2 ? randomCurve() : null;
  record('weights', { frames: L, p }, run('weights', vmFor())(L, p ?? undefined));
}

const sharePairs = [
  { w: [0.2, 0.5, 0.3], p: PRESET_CURVES.Peak, len: 6.3 },
  { w: [0.25, 0.25, 0.25, 0.25], p: null, len: 4 },
  { w: [0.1, 0.9], p: randomCurve(), len: 0.9 },
  { w: [0.6, 0.2, 0.2], p: PRESET_CURVES.Steady, len: 15 },
  { w: [0.05, 0.05, 0.9], p: [{ x: 0, y: 2, b: [0.5, 0] }, { x: 1, y: -2, a: [-0.5, 0] }], len: 12.2 },
  { w: [0.3, 0.3, 0.4], p: null, len: 0 },
];
for (const c of sharePairs) record('share', c, run('share', vmFor())(c.w, c.p ?? undefined, c.len));

// --- the film timeline, with the old helpers -------------------------------
const filmCases = [];
for (const [name, film] of Object.entries(FILMS)) filmCases.push({ name, film });
for (let k = 0; k < 14; k++) filmCases.push({ name: `random${k}`, film: randomFilm({ scenes: 1 + (k % 3), frames: 3 + (k % 5) }) });

for (const { film } of filmCases) {
  const w = world(film);
  const { ctx, frames } = w;
  const at = (fn) => run(fn, ctx);
  record('timeline', { film }, at('timeline()').map((o) => ({ id: o.f.id, a: o.a, b: o.b, x: o.x, n: o.n })));
  record('filmLen', { film }, at('filmLen()'));
  record('filmSays', { film }, at('filmSays()'));
  record('flowKey', { film }, { key: at('flowKey()'), payload: w.sandbox.hashedText ?? null });
  for (const f of frames) {
    const id = f.id;
    const single = { film, frameId: id };
    record('filmDur', single, at(`filmDur(fi(${id}))`));
    record('lastIn', single, at(`lastIn(fi(${id}))`));
    record('fxOf', single, canon(at(`fxOf(fi(${id}))`)));
    record('goes', single, at(`goes(fi(${id}))`));
    if (at(`fxOf(fi(${id}))`)) record('fxLen', single, at(`fxLen(fi(${id}))`));
    const S = w.sandbox.scenes.find((s) => s.id === f.sc);
    const sp = S && S.speed ? at(`speedOf(fi(${id}))`) : null;
    if (sp) record('speedOf', single, [0, 0.1, 0.5, 1].map((t) => sp(t * f.dur)));
  }
  for (const s of w.scenes) {
    const sceneFrames = frames.filter((f) => f.sc === s.id);
    if (!sceneFrames.length) continue;
    for (const flK of ['pace', 'speed']) {
      run(`flK=${JSON.stringify(flK)}`, ctx);
      run(`pk={lv:'film',id:null}`, ctx);
      record('flowSays', { film, sceneId: s.id, flK, lv: 'film' }, at(`flowSays(sc(${s.id}))`));
      run(`pk={lv:'frame',id:null}`, ctx);
      record('flowSays', { film, sceneId: s.id, flK, lv: 'frame' }, at(`flowSays(sc(${s.id}))`));
    }
  }
}

// the per-clip and per-scene list of a film, for speeds and the clip length
for (const { film } of filmCases.slice(0, 8)) {
  const w = world(film);
  const clipLists = w.ctx ? run('clips()', w.ctx).map((c) => c.map((f) => f.id)) : [];
  for (const ids of clipLists) {
    const single = { film, frameIds: ids };
    record('clipDur', single, run(`clipDur(${JSON.stringify(ids)}.map(i=>fi(i)))`, w.ctx));
    record('speeds', single, canon(run(`speeds(${JSON.stringify(ids)}.map(i=>fi(i)))`, w.ctx)));
  }
}

// --- edits called directly ---------------------------------------------------
for (const flK of ['pace', 'speed']) {
  for (const [sceneSpec, x] of [
    [{ id: 1, pace: PRESET_CURVES.Peak }, 0.3],
    [{ id: 1 }, 0.5],
    [{ id: 1, speed: randomCurve() }, 0.71],
    [{ id: 1, pace: randomCurve() }, 0.004],
  ]) {
    const film = { frames: [{ id: 1, sc: 1, dur: 2 }, { id: 2, sc: 1, dur: 3 }], scenes: [sceneSpec], joins: {}, renderedIds: [] };
    const w = world(film, { flK, id: 1 });
    const ok = run(`flowAdd(sc(1), ${x})`, w.ctx);
    record('flowAdd', { film, flK, x }, { ok, curve: canon(w.sandbox.scenes[0][flK]) });
  }
}

for (const flK of ['pace', 'speed']) {
  const film = { frames: [{ id: 1, sc: 1, dur: 2 }, { id: 2, sc: 1, dur: 3 }, { id: 3, sc: 1, dur: 1 }], scenes: [{ id: 1, pace: PRESET_CURVES.Peak, speed: randomCurve() }], joins: {}, renderedIds: [1] };
  const w = world(film, { flK, id: 1 });
  run('flowDel(sc(1), 1)', w.ctx);
  record('flowDel', { film, flK, i: 1 }, sceneAfter(w, 1));
}

// --- the preset buttons and the transition dialog ----------------------------
for (const [flK, preset] of [['pace', 'Peak'], ['speed', 'Peak'], ['pace', 'Steady'], ['speed', 'Steady']]) {
  const film = { frames: [{ id: 1, sc: 1, dur: 2 }, { id: 2, sc: 1, dur: 4 }], scenes: [{ id: 1, pace: randomCurve() }], joins: {}, renderedIds: [] };
  const w = world(film, { flK, id: 1 });
  run(`FA.flP({k:${JSON.stringify(preset)}})`, w.ctx);
  record('presetApply', { film, flK, preset }, sceneAfter(w, 1));
}

const setouts = [
  { mode: 'fx', kind: 'dissolve', len: '2.5', film: { frames: [{ id: 1, sc: 1, dur: 2 }, { id: 2, sc: 2, dur: 2 }], scenes: [{ id: 1 }, { id: 2 }], joins: {}, renderedIds: [] } },
  { mode: 'fx', kind: '', len: '3', film: { frames: [{ id: 1, sc: 1, dur: 2 }, { id: 2, sc: 2, dur: 2 }], scenes: [{ id: 1, out: { k: 'black', len: 1 } }, { id: 2 }], joins: {}, renderedIds: [] } },
  { mode: 'fx', kind: 'wipe', len: '9', film: { frames: [{ id: 1, sc: 1, dur: 2 }, { id: 2, sc: 2, dur: 2 }], scenes: [{ id: 1 }, { id: 2 }], joins: { 1: { text: 'Old', len: 1 } }, renderedIds: [] } },
  { mode: 'h3', text: '  Whip pan  ', len: '0.05', film: { frames: [{ id: 1, sc: 1, dur: 2 }, { id: 2, sc: 2, dur: 2 }], scenes: [{ id: 1, out: { k: 'white', len: 2 } }, { id: 2 }], joins: {}, renderedIds: [] } },
  { mode: 'h3', text: '   ', len: 'abc', film: { frames: [{ id: 1, sc: 1, dur: 2 }, { id: 2, sc: 2, dur: 2 }], scenes: [{ id: 1, out: { k: 'wipe', len: 0.5 } }, { id: 2 }], joins: { 1: { text: 'Keep', len: 2 } }, renderedIds: [] } },
];
for (const s of setouts) {
  const dom = { '#tl': { value: s.len }, '#tt': { value: s.text ?? '' }, '#fxk .on': s.kind === '' ? null : { dataset: { k: s.kind } } };
  // the dialog's kind is '' for a hard cut, so the chip is absent
  const w = world(s.film, { trM: s.mode, dom, id: 1, lv: 'frame' });
  run('FA.setout({id:1})', w.ctx);
  const { mode, kind, len, text } = s;
  record('chooseTransition', { film: s.film, frameId: 1, mode, kind, len, text }, {
    scenes: w.scenes.map((x) => ({ id: x.id, out: canon(x.out) })),
    joins: canon(w.trans),
  });
}

// --- the gestures on the plot, through the handlers the old code registered ---
const handlers = (w, type) => w.listeners[type] ?? [];
const eventFilm = {
  frames: [
    { id: 1, sc: 1, dur: 2 },
    { id: 2, sc: 1, dur: 3 },
    { id: 3, sc: 1, dur: 1.5 },
    { id: 4, sc: 1, dur: 2.5 },
  ],
  scenes: [{ id: 1, pace: randomCurve() }],
  joins: {},
  renderedIds: [2],
};
const withFlow = (film, flK) => ({ ...film, scenes: film.scenes.map((s) => ({ ...s, speed: flK === 'speed' ? s.speed ?? randomCurve() : s.speed })) });

for (const flK of ['pace', 'speed']) {
  const film = withFlow(eventFilm, flK);
  // arrow keys on an inner point
  for (const key of ['ArrowUp', 'ArrowLeft', 'ArrowDown', 'ArrowRight']) {
    const w = world(film, { flK, id: 1, lv: 'scene' });
    const G = plotElement(1, 400);
    const e = { target: { dataset: { fp: '1' }, closest: () => G }, key, preventDefault() {}, stopPropagation() {} };
    handlers(w, 'keydown').forEach((fn) => fn(e));
    record('edit.keydown', { film, flK, i: 1, key }, sceneAfter(w, 1));
  }
  // the Length field
  for (const value of ['7.25', '1', '900', '']) {
    const w = world(film, { flK, id: 1, lv: 'scene' });
    const e = { target: { id: 'fll', value } };
    handlers(w, 'change').forEach((fn) => fn(e));
    record('edit.length', { film, flK, value }, sceneAfter(w, 1));
  }
  // a click on the line adds a point, with no move
  {
    const w = world(film, { flK, id: 1, lv: 'scene' });
    const G = plotElement(1, 400);
    const e = { button: 0, clientX: 100 + 400 * 0.37, clientY: 50 + 60, target: { dataset: { fc: '1' }, closest: (s) => (s === '.flg' ? G : null) }, preventDefault() {} };
    handlers(w, 'pointerdown').forEach((fn) => fn(e));
    w.gesture.end();
    record('edit.addOnLine', { film, flK, x: 0.37 }, sceneAfter(w, 1));
  }
  // a point dragged up and sideways, the way the pointer would
  {
    const w = world(film, { flK, id: 1, lv: 'scene' });
    const G = plotElement(1, 400);
    const down = { button: 0, clientX: 100 + 400 * 0.4, clientY: 50 + 60, target: { dataset: { fp: '2' }, closest: (s) => (s === '.flg' ? G : null) }, preventDefault() {} };
    handlers(w, 'pointerdown').forEach((fn) => fn(down));
    w.gesture.mv({ clientX: 100 + 400 * 0.43, clientY: 50 + 20, altKey: false });
    w.gesture.end();
    record('edit.dragPoint', { film, flK, i: 2, from: [0.4, 60], to: [0.43, 20] }, sceneAfter(w, 1));
  }
  // a click without a move removes an inner point
  {
    const w = world(film, { flK, id: 1, lv: 'scene' });
    const G = plotElement(1, 400);
    const down = { button: 0, clientX: 100 + 400 * 0.5, clientY: 50 + 60, target: { dataset: { fp: '2' }, closest: (s) => (s === '.flg' ? G : null) }, preventDefault() {} };
    handlers(w, 'pointerdown').forEach((fn) => fn(down));
    w.gesture.end();
    record('edit.clickRemovesPoint', { film, flK, i: 2 }, sceneAfter(w, 1));
  }
  // a handle dragged, with the other one following
  for (const k of ['a', 'b']) {
    const w = world(film, { flK, id: 1, lv: 'scene' });
    const G = plotElement(1, 400);
    const down = { button: 0, clientX: 0, clientY: 0, target: { dataset: { fh: `1${k}` }, closest: (s) => (s === '.flg' ? G : null) }, preventDefault() {} };
    handlers(w, 'pointerdown').forEach((fn) => fn(down));
    w.gesture.mv({ clientX: 100 + 400 * 0.25, clientY: 50 + 30, altKey: false });
    w.gesture.end();
    record('edit.dragHandle', { film, flK, i: 1, k, to: [0.25, 30], mirror: true }, sceneAfter(w, 1));
  }
  // the line between two frames is moved
  {
    const w = world(film, { flK, id: 1, lv: 'scene' });
    const G = plotElement(1, 400);
    const down = { button: 0, clientX: 300, clientY: 50, target: { dataset: { fb: '1' }, closest: (s) => (s === '.flg' ? G : null) }, preventDefault() {} };
    handlers(w, 'pointerdown').forEach((fn) => fn(down));
    w.gesture.mv({ clientX: 340, clientY: 50 });
    w.gesture.end();
    record('edit.dragBoundary', { film, flK, i: 1, dx: 40, width: 400 }, sceneAfter(w, 1));
  }
  // the context menu removes an inner point
  {
    const w = world(film, { flK, id: 1, lv: 'scene' });
    const G = plotElement(1, 400);
    const e = { target: { dataset: { fp: '1' }, closest: () => G }, preventDefault() {} };
    handlers(w, 'contextmenu').forEach((fn) => fn(e));
    record('edit.contextRemovesPoint', { film, flK, i: 1 }, sceneAfter(w, 1));
  }
}

// ---- write the file -------------------------------------------------------
const byFn = {};
for (const c of cases) byFn[c.fn] = (byFn[c.fn] ?? 0) + 1;
writeFileSync(OUT, JSON.stringify({ count: cases.length, cases }, null, 1) + '\n');
console.log(`wrote ${cases.length} results to ${fileURLToPath(OUT)}`);
console.log(JSON.stringify(byFn));
