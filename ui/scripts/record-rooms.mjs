/* Runs the old app/rooms.js and app/plan.js in a Node vm with stub globals, on the made-up inputs in
   sample-inputs.mjs, and writes what they return to old-results.json in rooms/ and plan/.
   Run from ui/: node scripts/record-rooms.mjs. The tests compare the new code with these files. */
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import vm from 'node:vm';
import * as inputs from './sample-inputs.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const appDir = join(here, '..', '..', 'app');
const libDir = join(here, '..', 'src', 'lib');

const roomsSource = readFileSync(join(appDir, 'rooms.js'), 'utf8');
const planSource = readFileSync(join(appDir, 'plan.js'), 'utf8');
const appSource = readFileSync(join(appDir, 'app.js'), 'utf8');
const flowSource = readFileSync(join(appDir, 'flow.js'), 'utf8');
/* lim (clamp) and r1 (round to a tenth) are one line of flow.js; the plan's drag uses lim. */
const clampLine = flowSource.split('\n').find((line) => line.startsWith('const r1='));
if (!clampLine) throw new Error('lim not found in flow.js');
/* camAt is one line of app.js; the rest of app.js is the page and is not loaded. */
const camAtLine = appSource.split('\n').find((line) => line.startsWith('const camAt='));
if (!camAtLine) throw new Error('camAt not found in app.js');

/* Stub globals. The plan code reads scenes, frames and assets from here; the stubs follow the app's
   own helpers in simple form (see app/app.js and app/engine.js). */
const listeners = {};
const captured = { go: null, end: null };
const sandbox = {
  scenes: [],
  frames: [],
  assets: [],
  sc: (id) => sandbox.scenes.find((x) => x.id == id),
  inS: (scene) => sandbox.frames.filter((f) => f.sc == scene.id),
  spotOf: (geo) => (x, z) => [x * geo.s + geo.dx, z * geo.s + geo.dz],
  figList: (f) => f.figs.map((x) => ({ n: x.n })),
  figsOf: (f) => f.figs.map((x) => x.j),
  folk: (f) => f.figs.map((x) => ({ n: x.n })),
  src: (name) => `img:${name}`,
  esc: (text) => text,
  save() {},
  toast() {},
  upload() {},
  drag(go, end) {
    captured.go = go;
    captured.end = end;
  },
  FA: {},
  document: {
    addEventListener(type, fn) {
      (listeners[type] ??= []).push(fn);
    },
    querySelector: () => null,
    querySelectorAll: () => [],
  },
};
vm.createContext(sandbox);
vm.runInContext(roomsSource, sandbox, { filename: 'app/rooms.js' });
vm.runInContext(camAtLine, sandbox, { filename: 'app/app.js' });
vm.runInContext(clampLine, sandbox, { filename: 'app/flow.js' });
vm.runInContext(planSource, sandbox, { filename: 'app/plan.js' });

const { hashOf } = inputs;
/* Some old helpers are const arrows, which are not properties of the sandbox; look them up by name. */
const oldFn = (name) => vm.runInContext(name, sandbox);
const plans = inputs.samplePlans();

/* ---- rooms ---- */

function labelCounts(labels) {
  return [1, 2, 3].map((value) => labels.reduce((n, v) => n + (v === value ? 1 : 0), 0));
}

function recordReadPlan() {
  const out = [];
  for (const [name, picture] of Object.entries(plans)) {
    for (const width of inputs.SAMPLE_PLAN_WIDTHS) {
      const P = sandbox.readPlan(picture.pixels, picture.width, picture.height, width);
      out.push({
        input: { plan: name, width: width ?? null },
        expect: {
          W: P.W,
          H: P.H,
          M: P.M,
          left: P.left,
          right: P.right,
          ok: P.ok,
          greyHash: hashOf(P.g),
          labelsHash: hashOf(P.lab),
          labelCounts: labelCounts(P.lab),
        },
      });
    }
  }
  return out;
}

function recordRoomView() {
  const out = [];
  for (const [name, picture] of Object.entries(plans)) {
    const P = sandbox.readPlan(picture.pixels, picture.width, picture.height);
    inputs.SAMPLE_CAMERAS.forEach((camera, c) => {
      inputs.SAMPLE_BOX_SETS.forEach((boxes, b) => {
        for (const [w, h] of inputs.SAMPLE_VIEW_SIZES) {
          const seen = [];
          const pixels = sandbox.roomView(P, camera, boxes, w, h, seen);
          out.push({
            input: { plan: name, camera: c, boxes: b, size: [w, h] },
            expect: { hash: hashOf(pixels), seen: seen.map((s) => ({ share: s.n, x: s.x })) },
          });
        }
      });
    });
  }
  return out;
}

function recordRubPlan() {
  const out = [];
  for (const name of ['oneRoom', 'twoRooms', 'noise']) {
    const picture = plans[name];
    const P = sandbox.readPlan(picture.pixels, picture.width, picture.height);
    inputs.SAMPLE_RUBS.forEach((rubs, r) => {
      const Q = sandbox.rubbed(P, rubs);
      out.push({ input: { plan: name, rubs: r }, expect: { labelsHash: hashOf(Q.lab), same: Q === P } });
    });
  }
  return out;
}

function recordFirstCamera() {
  return Object.keys(plans).map((name) => {
    const picture = plans[name];
    const P = sandbox.readPlan(picture.pixels, picture.width, picture.height);
    const C = sandbox.firstCam(P);
    return { input: { plan: name }, expect: { x: C.x, y: C.y, a: C.a, mm: C.mm } };
  });
}

function recordBoxFilter() {
  return inputs.SAMPLE_BOX_FILTERS.map(([w, h, grow], k) => {
    const seed = k + 1;
    const out = sandbox.boxed(inputs.sampleMask(seed), 40, 30, w, h, grow);
    return { input: { seed, boxWidth: w, boxHeight: h, grow: grow === 1 }, expect: { hash: hashOf(out) } };
  });
}

/* ---- plan ---- */

function recordCorners() {
  return inputs.SAMPLE_PLACEMENTS.map((placement) => ({
    input: placement,
    expect: { corners: oldFn('plCorners')(placement) },
  }));
}

function recordLookup() {
  sandbox.scenes = inputs.SAMPLE_LOOKUP.scenes;
  sandbox.assets = inputs.SAMPLE_LOOKUP.assets;
  return sandbox.scenes.map((scene) => {
    const S = sandbox.sc(scene.id);
    const holder = oldFn('planS')(S);
    const plan = oldFn('planOf')(S);
    return {
      input: { scene: scene.id },
      expect: {
        planSceneId: holder ? holder.id : null,
        planPicture: plan ? plan.i : null,
        realSet: oldFn('realSet')(S),
        hasMap: oldFn('hasMap')(S),
      },
    };
  });
}

/* The Window caption is markup for a real set without a plan; the new code does not draw captions. */
function parseMarkup(html) {
  const wedges = [...html.matchAll(/<path d="([^"]+)"/g)].map((m) => m[1]);
  const labels = [...html.matchAll(/<text x="([^"]+)" y="([^"]+)" class="plt"([^>]*)>([^<]*)<\/text>/g)]
    .filter((m) => m[4] !== 'Window')
    .map((m) => ({ x: m[1], y: m[2], end: m[3].includes('end'), text: m[4] }));
  return { wedges, labels };
}

function recordLayouts() {
  return inputs.SAMPLE_LAYOUTS.map((layout) => {
    sandbox.scenes = layout.scenes;
    sandbox.frames = layout.frames;
    sandbox.assets = layout.assets;
    const map = sandbox.sceneMap(layout.sceneId, layout.big);
    const view = map.v;
    const html = sandbox.plan(layout.sceneId, layout.big ? 1 : 0);
    const people = sandbox.plPeople(map.L);
    return {
      input: { name: layout.name },
      expect: {
        k: view.k,
        px: [[0, 0], [3, -2], [-4, 6]].map((p) => view.px(...p)),
        back: [[10, 20], [150, 100]].map((p) => view.back(...p)),
        frames: map.L.map((entry) => ({
          number: layout.frames.indexOf(entry.f) + 1,
          cam: entry.cam,
          aim: entry.aim,
          who: entry.who.map((w) => ({ n: w.n, at: w.at })),
        })),
        people: people.map((g) => ({ n: g.n, at: g.at, F: g.F, t: g.t })),
        markup: parseMarkup(html),
      },
    };
  });
}

function recordGestures() {
  return inputs.SAMPLE_GESTURES.map((gesture) => {
    sandbox.scenes = [{ id: 1, plan: { ...inputs.SAMPLE_GESTURE_PLAN }, d: {} }];
    sandbox.frames = [];
    sandbox.assets = [];
    vm.runInContext('plE = 1; heldV = null;', sandbox);
    const target = {
      dataset: { pl: gesture.handle },
      closest: () => ({ getBoundingClientRect: () => gesture.box }),
      focus() {},
    };
    listeners.pointerdown[0]({
      target,
      button: 0,
      clientX: gesture.start[0],
      clientY: gesture.start[1],
      preventDefault() {},
    });
    captured.go({ clientX: gesture.end[0], clientY: gesture.end[1] });
    captured.end();
    const { x, y, w, r } = sandbox.scenes[0].plan;
    return { input: { gesture: gesture.handle, start: gesture.start, end: gesture.end }, expect: { x, y, w, r } };
  });
}

function recordKeys() {
  sandbox.scenes = [{ id: 1, plan: { ...inputs.SAMPLE_GESTURE_PLAN }, d: {} }];
  sandbox.frames = [];
  sandbox.assets = [];
  vm.runInContext('plE = 1; heldV = null;', sandbox);
  const states = inputs.SAMPLE_KEYS.map((key) => {
    listeners.keydown[0]({
      target: { dataset: { pl: 'move' } },
      key,
      preventDefault() {},
      stopPropagation() {},
    });
    const { x, y } = sandbox.scenes[0].plan;
    return { key, x, y };
  });
  return [{ input: { keys: inputs.SAMPLE_KEYS }, expect: { states } }];
}

/* ---- write ---- */

const header = '/* Recorded by ui/scripts/record-rooms.mjs from app/rooms.js and app/plan.js. Do not edit by hand. */';
const roomsResults = {
  readPlan: recordReadPlan(),
  roomView: recordRoomView(),
  rubPlan: recordRubPlan(),
  firstCamera: recordFirstCamera(),
  boxFilter: recordBoxFilter(),
};
const planResults = {
  corners: recordCorners(),
  lookup: recordLookup(),
  layouts: recordLayouts(),
  gestures: recordGestures(),
  keys: recordKeys(),
};
writeFileSync(join(libDir, 'rooms', 'old-results.json'), `${JSON.stringify({ header, ...roomsResults }, null, 1)}\n`);
writeFileSync(join(libDir, 'plan', 'old-results.json'), `${JSON.stringify({ header, ...planResults }, null, 1)}\n`);
const count = (obj) => Object.values(obj).reduce((n, list) => n + list.length, 0);
console.log(`rooms: ${count(roomsResults)} recorded cases, plan: ${count(planResults)} recorded cases`);
