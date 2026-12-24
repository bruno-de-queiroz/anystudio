// Runs the old figure code of app/ in a Node vm and writes its answers to
// ui/src/lib/poses/old-results.json. The new TypeScript code is tested against that file.
// Only the figure maths is recorded. Drawing is recorded as a log of canvas calls.
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, '..', '..');
const outFile = path.resolve(here, '..', 'src', 'lib', 'poses', 'old-results.json');

// Any unknown global becomes a stub that can be called, read and used as a value.
// The figure code never reaches the DOM through these stubs.
const stub = (() => {
  const target = function () {};
  const proxy = new Proxy(target, {
    get: (_t, key) => {
      if (key === Symbol.toPrimitive) return () => '';
      if (key === 'then') return undefined;
      if (key === Symbol.iterator) return function* () {};
      return proxy;
    },
    apply: () => proxy,
    construct: () => proxy,
    set: () => true,
  });
  return proxy;
})();

// Drawing calls are logged, so the new drawing code can be checked against them.
function canvasLog(log) {
  return new Proxy({}, {
    set: (t, key, value) => { log.push(['set', key, value]); t[key] = value; return true; },
    get: (t, key) => (key in t ? t[key] : (...args) => { log.push([key, ...args]); }),
  });
}

const probe = vm.runInNewContext('globalThis');
const builtinNames = new Set(Object.getOwnPropertyNames(probe));
const overrides = {};
const sandbox = new Proxy(overrides, {
  has: (_t, key) => typeof key === 'string',
  get: (t, key) => {
    if (typeof key !== 'string') return undefined;
    if (Object.prototype.hasOwnProperty.call(t, key)) return t[key];
    if (builtinNames.has(key)) return probe[key];
    return stub;
  },
  set: (t, key, value) => { t[key] = value; return true; },
});
Object.assign(overrides, {
  document: stub,
  window: stub,
  navigator: stub,
  localStorage: { getItem: () => null, setItem: () => {} },
  performance: { now: () => 0 },
  fetch: () => { throw new Error('the recorder does not use the network'); },
  setTimeout: () => 0,
  clearTimeout: () => {},
  setInterval: () => 0,
  requestAnimationFrame: () => 0,
  addEventListener: () => {},
  location: { hash: '', search: '' },
  C: null,
});
const context = vm.createContext(sandbox);

// Two top-level consts are made into vars, so the recorder can give them stub
// values. The colour is not figure maths, so the recorder only checks which shade is used.
const loadScript = (file, patch = (s) => s) => {
  const text = patch(fs.readFileSync(path.join(root, file), 'utf8'));
  new vm.Script(text, { filename: file }).runInContext(context);
};
loadScript('app/poses.js');
loadScript('app/stage.js');
loadScript('app/app.js', (s) => s.replace(/\bconst (FIGC|shade)=/g, 'var $1=').replace('let assets=[]', 'var assets=[]'));

// The app loads its own asset list at start, so the test assets are set after loading.
overrides.assets = [
  { n: 'A', t: 'Character', look: '', wear: '', cm: 170 },
  { n: 'B', t: 'Prop', look: '' },
];
const run = (code) => vm.runInContext(code, context);
Object.assign(overrides, {
  FIGC: [['x', 'BASE']],
  shade: (c, factor) => `${c}|${factor}`,
  hiddenBy: () => new Set(), // depth from the painted room is not figure maths
  setTall: (name, h) => { overrides.__tallCalls.push([name, h]); },
  camDone: () => {},
  __tallCalls: [],
});
const old = run(`({
  POSES, POSE0, human, moveJoint, pullJoint, headAxes, headOf, turnHead, poseWords, ownJoints, armWords,
  bendTo, swing, jointsOf, toPlace, bodyOf, gripsOf, skeletonOf, netLines, lensOf, tallOf, wideSay,
  dollShot, dollLog, dollKeep, dollBack, dollStep
})`);
const wideSay = old.wideSay;

const round3 = (joints) => joints.map((q) => q.map((c) => +c.toFixed(3)));
const cams = [
  { yaw: 20, pitch: 5, dist: 3.2, lens: 1, tx: 0, ty: 0.95, tz: 0 },
  { yaw: -70, pitch: 25, dist: 2.4, lens: 1.4, tx: 0.3, ty: 1.1, tz: -0.2 },
  { yaw: 180, pitch: -8, dist: 5, lens: 0.8, tz: 0 },
];
const sizes = [[1344, 768], [768, 960]];
const heights = [1.2, 1.7, 1.95];
const turns = [0, 90, -40, 200];
const names = Object.keys(old.POSES);
const grab = (fn) => { try { return fn(); } catch (e) { return { error: e.constructor.name }; } };

const library = Object.fromEntries(names.map((k) => [k, { name: old.POSES[k][0], words: old.POSES[k][1], joints: old.POSES[k][2] }]));
const human = names.map((k) => ({ input: old.POSES[k][2], output: old.human(old.POSES[k][2]) }));

const placed = [];
for (const pose of names) for (const h of heights) for (const t of turns) {
  const person = { x: 0.4, z: -0.3, y: 0, t, h, ps: pose };
  const joints = old.jointsOf(person);
  placed.push({ input: person, output: { joints, limbs: old.bodyOf(person, 0), words: old.poseWords(joints) } });
}

// Each pose with one joint moved by hand, then the figure with that joint kept.
const moves = [];
const ownPoses = [];
for (const pose of names) {
  const J = old.POSES[pose][2];
  for (let i = 1; i < 14; i++) {
    for (const T of [[J[i][0] + 0.12, J[i][1] - 0.07, J[i][2] + 0.05], [0.3, 1.1, 0.2], [-0.2, 0.05, 0.4]]) {
      moves.push({ input: { pose, i, T }, output: grab(() => old.moveJoint(J, i, T)) });
    }
  }
  const moved = round3(grab(() => old.moveJoint(J, 4, [0.3, 1.1, 0.2])));
  const person = { x: 0.4, z: -0.3, y: 0, t: 30, h: 1.7, j: moved };
  const joints = old.jointsOf(person);
  ownPoses.push({ input: person, output: { joints, limbs: old.bodyOf(person, 0), words: old.poseWords(joints) } });
}

const turnHead = [];
const headOf = [];
const ownJoints = [];
const armWords = [];
for (const pose of names) {
  const J = old.POSES[pose][2];
  headOf.push({ input: J, output: old.headOf(J) });
  ownJoints.push({ input: J, output: old.ownJoints(J) });
  armWords.push({ input: J, output: old.armWords(J, (i) => `J${i}`) });
  for (const az of [-120, -30, 0, 40, 100]) for (const el of [-20, 0, 30, 90]) {
    turnHead.push({ input: { J, az, el }, output: old.turnHead(J, az, el) });
  }
}
for (const p of ownPoses) {
  const J = p.output.joints;
  armWords.push({ input: J, output: old.armWords(J, (i) => `J${i}`) });
  ownJoints.push({ input: J, output: old.ownJoints(J) });
}

const bendTo = [];
const swing = [];
const cases = [
  [[0, 1.4, 0], [0.2, 1.1, 0.1], [0.3, 0.7, 0.2], [0.1, 0.9, 0.5]],
  [[0, 1.4, 0], [-0.2, 1.1, 0.1], [-0.25, 0.7, 0.1], [-0.4, 0.2, 0.0]],
  [[0, 0.9, 0], [0.1, 0.6, 0.0], [0.1, 0.3, 0.1], [0.0, 0.0, 0.8]],
];
for (const [a, b, c, T] of cases) {
  bendTo.push({ input: { a, b, c, T }, output: old.bendTo(a, b, c, T) });
  swing.push({ input: { a, b, c, p: [0.5, 1, 0.2], max: 45 }, output: old.swing(a, b, c, [0.5, 1, 0.2], 45) });
  swing.push({ input: { a, b, c, p: [-1, -0.2, 0.4], max: 80 }, output: old.swing(a, b, c, [-1, -0.2, 0.4], 80) });
}

const lens = [];
const lensPoints = [[0, 1, 0], [0.5, 1.5, -1], [-1, 0.2, 2]];
const lensFloors = [[100, 200, 0], [600, 300, 0.5], [10, 10, 1]];
for (const cam of cams) for (const [W, H] of sizes) {
  const L = old.lensOf(cam, W, H);
  lens.push({
    input: { cam, W, H, points: lensPoints, floors: lensFloors },
    output: {
      e: L.e, r: L.r, u: L.u, f: L.f, k: L.k,
      px: lensPoints.map((q) => L.px(q)),
      floor: lensFloors.map(([x, y, h]) => L.floor(x, y, h)),
    },
  });
}

const grips = [];
for (const [i, pose] of names.entries()) for (const h of [1.2, 1.7]) {
  const cam = cams[i % cams.length];
  const [W, H] = sizes[i % sizes.length];
  const person = { x: 0.4, z: -0.3, y: 0, t: 30 + i * 17, h, ps: pose };
  grips.push({ input: { person, selectedIsCharacter: true, cam, W, H }, output: grab(() => old.gripsOf({ cam, stage: { who: { A: person }, sel: 'A' } }, W, H)) });
}
grips.push({ input: { person: { x: 0, z: 0, y: 0, t: 0, h: 1.7, ps: 'stand' }, selectedIsCharacter: false, cam: cams[0], W: 1344, H: 768 }, output: old.gripsOf({ cam: cams[0], stage: { who: { B: { x: 0, z: 0, y: 0, t: 0, h: 1.7, ps: 'stand' } }, sel: 'B' } }, 1344, 768) });

const skeleton = [];
const drawSkeleton = [];
for (const cam of cams) for (const [W, H] of sizes) {
  const moved = round3(old.moveJoint(old.POSES.run[2], 4, [0.3, 1.1, 0.2]));
  const P = [
    { p: { x: 0, z: 0, y: 0, t: 0, h: 1.7, ps: 'stand' }, z: 1.0 },
    { p: { x: 0.6, z: 0.4, y: 0, t: 150, h: 1.1, ps: 'sit' }, z: 2.2 },
    { p: { x: -0.5, z: -0.3, y: 0, t: -60, h: 1.9, ps: 'run', j: moved }, z: 0.2 },
    { p: { x: 1.2, z: 1.5, y: 0.2, t: 30, h: 1.5, ps: 'lie' }, z: 3 },
  ];
  const input = { cam, P: P.map((q) => ({ p: q.p, z: q.z })), W, H };
  const output = old.skeletonOf({ cam }, P, W, H);
  skeleton.push({ input, output });
  const calls = [];
  old.netLines(canvasLog(calls), output, 3);
  drawSkeleton.push({ input: { skeleton: output, t: 3 }, output: calls });
}

const sizeWords = [{}, { kg: 62 }, { wide: 0.35 }, { wide: 0.52, kg: 105 }, { wide: 0, kg: 0 }, { wide: 0.7 }]
  .map((input) => ({ input, output: wideSay(input) }));
const tallOf = [
  { look: 'a 170 cm tall man' }, { wear: '1,75 m' }, { look: '1.82 m' }, { look: '5 years old girl' },
  { t: 'Prop' }, { tall: 0.9 }, { look: 'toddler' }, { look: 'child 12 years' }, { look: 'woman 30 years' }, {},
].map((input) => ({ input, output: old.tallOf(input) }));

// Undo: the same operations are applied to the old code and the new one.
const undoOps = [
  { op: 'begin' }, { op: 'set', name: 'A', key: 'x', value: 1 }, { op: 'keep' },
  { op: 'begin' }, { op: 'set', name: 'A', key: 't', value: 90 }, { op: 'keep' },
  { op: 'begin' }, { op: 'add', name: 'B', person: { x: 0, z: 0, y: 0, t: 0, h: 1.1, ps: 'sit' } }, { op: 'keep' },
  { op: 'keep' },
  { op: 'select', name: 'B' }, { op: 'begin' }, { op: 'set', name: 'A', key: 'h', value: 1.5 }, { op: 'keep' },
  { op: 'back' }, { op: 'back' }, { op: 'back' }, { op: 'back' }, { op: 'back' }, { op: 'back' }, { op: 'back' },
  { op: 'place', name: 'P2' }, { op: 'begin' }, { op: 'set', name: 'A', key: 'x', value: 2 }, { op: 'keep' },
  { op: 'back' }, { op: 'back' },
];
const f = {
  id: 1, me: false,
  place: null,
  stage: { n: '', who: { A: { x: 0, z: 0, y: 0, t: 0, h: 1.7, ps: 'stand' } }, sel: 'A', out: {} },
};
const history = [];
const snapshotAfter = (op) => {
  const log = old.dollLog(f);
  const tall = overrides.__tallCalls.splice(0);
  history.push({
    op,
    stage: JSON.parse(JSON.stringify({ who: f.stage.who, out: f.stage.out, sel: f.stage.sel })),
    steps: [...log.L],
    now: log.now,
    tall,
  });
};
for (const op of undoOps) {
  if (op.op === 'begin') old.dollLog(f).now = old.dollShot(f.stage);
  else if (op.op === 'set') f.stage.who[op.name][op.key] = op.value;
  else if (op.op === 'add') f.stage.who[op.name] = op.person;
  else if (op.op === 'select') f.stage.sel = op.name;
  else if (op.op === 'keep') old.dollKeep(f);
  else if (op.op === 'back') old.dollBack(f);
  else if (op.op === 'place') f.place = { n: op.name, room: { i: 'r' }, i: 'r' };
  snapshotAfter(op);
}

const out = {
  note: 'Written by ui/scripts/record-poses.mjs from app/poses.js, app/stage.js and app/app.js. Do not edit by hand.',
  defaultFigure: old.POSE0,
  library,
  human,
  placed,
  moves,
  ownPoses,
  headOf,
  turnHead,
  ownJoints,
  armWords,
  bendTo,
  swing,
  lens,
  grips,
  skeleton,
  drawSkeleton,
  sizeWords,
  tallOf,
  undo: { ops: undoOps, history },
};
fs.mkdirSync(path.dirname(outFile), { recursive: true });
fs.writeFileSync(outFile, JSON.stringify(out));
const count = (v) => (Array.isArray(v) ? v.length : 0);
const total = ['human', 'placed', 'moves', 'ownPoses', 'headOf', 'turnHead', 'ownJoints', 'armWords', 'bendTo', 'swing', 'lens', 'grips', 'skeleton', 'drawSkeleton', 'sizeWords', 'tallOf']
  .reduce((n, k) => n + count(out[k]), 0) + names.length + history.length;
console.log(`recorded ${total} old results (${names.length} poses in the library, ${history.length} undo steps) -> ${path.relative(root, outFile)}`);
