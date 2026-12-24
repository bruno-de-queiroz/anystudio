// Records what the old app/app.js, app/engine.js and app/stage.js write for clips: the texts, the references,
// the keys and the seeds, and what a run makes again. The made-up films are in the OLD format (names, one set of
// views per asset, frame.vw), so the tests first run migrate() on them.
// Run from ui/: node scripts/record-clip-texts.mjs   (writes src/lib/prompts/clip/old-results.json)
import { readFileSync, writeFileSync } from 'node:fs';
import vm from 'node:vm';

const APP = new URL('../../app/', import.meta.url);
const OUT = new URL('../src/lib/prompts/clip/old-results.json', import.meta.url);
// the same order as app/index.html, without the React interface
const SOURCES = ['engine.js', 'flow.js', 'plan.js', 'rooms.js', 'poses.js', 'stage.js', 'app.js'].map((f) => readFileSync(new URL(f, APP), 'utf8'));

// ---- made-up films (old format) ----------------------------------------------

/** A seeded generator of numbers from 0 up to 1, the same on every run. */
function seeded(seed) {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const GO = 'Continues without a cut';
const MOVES = ['No camera movement.', 'Static, locked camera.', 'Slow push in on her face.', 'Handheld, following the walk.'];
const ACTIONS = [
  'She turns to the window.',
  'A crowd walks in from the left.',
  'He picks up the letter and leaves the room.',
  'They sit down together.',
  'Nobody moves for a while.',
  'The car arrives at the gate.',
  'Two strangers pass by the door.',
  'She talks quietly to the boy.',
];
const SAYS = ['"Not today."', '"Come here, look at this."', '', '"We have to go."'];
const LOOKS = ['Long dark hair, a tall woman', 'Short grey hair, an older man', 'A girl with braids, about 9 years old', 'A bald man with a beard'];
const WEARS = ['a grey coat', 'a red dress', 'a blue uniform', 'a yellow raincoat'];
const NOTES = ['Keep the coat open.', 'Only the jacket.', 'Wears glasses.', 'Looks tired.'];
const PLACES = ['Kitchen at night', 'Station platform', 'Hallway with a window', 'Garden in the rain'];

/** One film in the old format, with its films, scenes, frames, transitions, assets and renders. */
function randomFilm(rnd, { frames: want = 4, scenes: sceneCount = 2, q = null, focus = false } = {}) {
  const pick = (xs) => xs[Math.floor(rnd() * xs.length)];
  const round = (x, d) => Math.round(x * 10 ** d) / 10 ** d;
  const chance = (p) => rnd() < p;

  const assets = [];
  const viewFile = (name, k) => `${name.toLowerCase()}/view${k}.png`;

  // characters: one picture or a sheet, faces, clothes in single-view states, and a second group with two views
  for (const name of ['Mara', 'Tom', 'Ana'].slice(0, 2 + Math.floor(rnd() * 2))) {
    const a = { t: 'Character', n: name, i: viewFile(name, 0), look: pick(LOOKS), made: {} };
    if (chance(0.5)) a.one = true;
    if (chance(0.5)) a.wear = pick(WEARS);
    if (chance(0.4)) a.tall = round(1.5 + rnd() * 0.3, 2);
    if (chance(0.3)) a.kg = Math.round(45 + rnd() * 50);
    if (chance(0.3)) a.how = pick(NOTES);
    a.vs = [];
    if (!a.one && chance(0.6)) a.vs.push({ i: viewFile(name, 1), n: 'face', multi: 'face' });
    if (chance(0.5)) a.vs.push({ i: viewFile(name, 2), n: 'back', multi: '' });
    const base = a.wear ?? '';
    if (chance(0.8)) {
      // one other clothes with one view: a frame can pick it
      a.vs.push({ i: viewFile(name, 3), n: 'in red', multi: '', wear: pick(WEARS.filter((w) => w !== base)) });
    }
    if (chance(0.3)) {
      // another clothes with two views: never picked, sent only when mixed
      const w = pick(WEARS.filter((x) => x !== base));
      a.vs.push({ i: viewFile(name, 4), n: 'pair one', multi: '', wear: w });
      a.vs.push({ i: viewFile(name, 5), n: 'pair two', multi: 'body', wear: w });
    }
    // the same clothes come before the other clothes, grouped, as the app writes them
    a.vs.sort((x, y) => (x.wear ? 1 : 0) - (y.wear ? 1 : 0));
    assets.push(a);
  }
  if (chance(0.7)) {
    const bg = { t: 'Background', n: 'Place', i: 'place/main.png', look: pick(PLACES), wear: 'soft daylight', made: {} };
    if (chance(0.4)) bg.how = pick(NOTES);
    if (chance(0.5)) bg.vs = [{ i: 'place/wide.png', n: 'wide', multi: '' }];
    if (chance(0.4)) bg.room = { i: 'place/main.png', cam: { yaw: 0, pitch: 8, dist: 5, lens: 35 }, geo: { w: 4, h: 3, p: 0, box: [0, 0, 1, 1] } };
    assets.push(bg);
  }
  if (chance(0.6)) {
    const prop = { t: 'Prop', n: 'Lamp', i: 'lamp/main.png', made: chance(0.5) ? { sheet: true } : {}, vs: [] };
    if (chance(0.5)) prop.vs.push({ i: 'lamp/side.png', n: 'side', multi: '' });
    if (chance(0.5)) prop.vs.push({ i: 'lamp/red.png', n: 'red', multi: '', wear: 'a red shade' });
    assets.push(prop);
  }
  if (chance(0.5)) assets.push({ t: 'Style', n: 'Ink', i: 'style/ink.png', look: 'Ink wash' });
  if (chance(0.4)) assets.push({ t: 'Light', n: 'Dusk', i: 'light/dusk.png' });
  if (chance(0.5)) assets.push({ t: 'Sound', n: 'Rain', i: 'sounds/rain.wav' });
  if (chance(0.3)) assets.push({ t: 'Other', n: 'Map', i: 'other/sign.png' });

  const people = assets.filter((a) => a.t === 'Character').map((a) => a.n);
  const others = assets.filter((a) => a.t !== 'Character' && a.t !== 'Background' && a.t !== 'Sound').map((a) => a.n);
  const bg = assets.find((a) => a.t === 'Background');
  const sound = assets.find((a) => a.t === 'Sound');

  // scenes: a 3D set only when the scene has no references (see the test)
  const scenes = [];
  for (let s = 1; s <= sceneCount; s++) {
    const scene = { id: s, refs: [], d: { director: {}, art: {}, photo: {}, sound: {} } };
    if (bg && chance(0.5)) scene.d.art.set = bg.n;
    else if (chance(0.5)) scene.refs = [pick(others.length ? others : people)].filter(Boolean);
    if (chance(0.5)) scene.d.art.dressing = pick(['Blue chairs', 'Old radio']);
    if (chance(0.5)) scene.d.photo.light = pick(['Warm lamp light', 'Cold window light']);
    if (chance(0.3)) scene.d.sound.ambience = 'Traffic outside';
    if (chance(0.3)) scene.d.art.palette = 'Ochre and grey';
    scenes.push(scene);
  }

  const film = {
    format: pick(['16:9', '2.39:1', '1:1', '9:16']),
    q: q ?? pick(['Draft', 'Final']),
    refs: [],
    director: {},
    art: chance(0.6) ? { style: 'Hand-painted, soft edges', palette: chance(0.5) ? 'Warm' : '', world: 'Late 1990s' } : {},
    photo: chance(0.5) ? { lens: '35 mm', texture: 'Soft contrast' } : {},
    sound: chance(0.4) ? { world: 'Quiet village', music: 'Low strings', voice: '' } : {},
    renders: {},
    takes: {},
    moved: {},
  };
  if (sound && chance(0.5)) film.refs.push(sound.n);
  if (people.length && chance(0.3)) film.refs.push(pick(people));

  // frames
  const frames = [];
  // focus films: one person in every frame, still cameras, other clothes and joined frames, to reach the rare paths
  const star = people[0];
  for (let k = 1; k <= want; k++) {
    const sc = focus ? 1 : 1 + Math.floor(rnd() * scenes.length);
    const cam = { yaw: Math.round(rnd() * 400 - 40), pitch: Math.round(rnd() * 60 - 15), dist: round(3 + rnd() * 5, 1), lens: pick([24, 35, 50, 85]) };
    if (chance(0.3)) cam.ty = 0.95;
    const f = {
      id: k,
      sc,
      dur: pick([0.5, 1, 1.5, 2, 2.5, 3, 4, 5.5, 15]),
      cam,
      action: chance(0.8) ? pick(ACTIONS) : '',
      says: chance(0.4) ? pick(SAYS) : '',
      script: chance(0.2) ? 'Quiet line, spoken slowly.' : '',
      chars: [],
      refs: [],
      skip: [],
      d: { art: {}, photo: {}, sound: {} },
    };
    if (focus && star) f.chars = [star];
    else if (chance(0.7) && people.length) f.chars = [pick(people)];
    if (chance(0.25) && people.length > 1) f.chars.push(people.find((p) => !f.chars.includes(p)));
    if (chance(0.5) && others.length) f.refs = [pick(others)];
    if (chance(0.3) && bg && !scenes[sc - 1].d.art.set) f.refs.push(bg.n);
    if (chance(0.3)) f.d.art.feature = pick(['The lamp in the corner', 'The window and the rain']);
    if (chance(0.3)) f.d.art.wardrobe = pick(['Coat buttoned up', 'Hat in hand']);
    if (focus) f.d.photo.move = 'No camera movement.';
    else if (chance(0.4)) f.d.photo.move = pick(MOVES);
    if (chance(0.3)) f.d.photo.light = pick(['Fire light', 'Blue dusk']);
    if (chance(0.3)) f.d.sound.fx = pick(['Thunder far away', 'Footsteps on gravel']);
    if (chance(0.3)) f.d.sound.music = pick(['Piano, very soft', 'No music']);
    if (chance(0.2)) f.d.sound.voice = 'Whispered';
    if (chance(0.5)) f.img = `frames/f${k}.png`;
    if (focus ? chance(0.5) : chance(0.15)) f.end = { i: `frames/end${k}.png`, seed: 1000 + k * 17, pt: 0, raw: `raw/${k}.png`, to: k + 1 };
    if (chance(0.3)) f.how = { [pick(people.concat(others))]: pick(NOTES) };
    // a frame may leave out what the scene or the film gives it, but never a scene's 3D set
    const inherited = [...scenes[sc - 1].refs, ...film.refs].filter((n) => n !== bg?.n);
    if (chance(0.2) && inherited.length) f.skip = [inherited[0]];
    if ((focus ? chance(0.5) : chance(0.25)) && people.length) {
      // a second view of a person: the first single-view clothes, when the frame has that person
      const who = assets.find((a) => a.t === 'Character' && f.chars.includes(a.n));
      const pick1 = who?.vs.filter((v) => v.wear && !who.vs.some((w) => w !== v && w.wear === v.wear));
      if (pick1?.length) f.vw = { [who.n]: pick1[0].i };
    }
    if (bg && bg.room && chance(0.3) && f.chars.length) {
      f.stage = { n: bg.n, who: Object.fromEntries(f.chars.map((n) => [n, { x: 0, y: 0, z: 0 }])) };
    }
    frames.push(f);
  }

  // transitions: some frames join the next one in one clip
  const trans = {};
  frames.forEach((f, i) => {
    if (i < frames.length - 1 && chance(focus ? 0.8 : 0.35)) trans[f.id] = chance(0.2) ? { text: GO, len: 1 } : { text: pick(['Whip pan', 'Match cut on the door']), len: round(0.4 + rnd() * 2, 1) };
  });
  return { film, scenes, frames, trans, assets, empty: [] };
}

// ---- the old code in a vm with stub globals -----------------------------------

function stub() {
  const fn = function () {
    return stub();
  };
  return new Proxy(fn, {
    get(target, key) {
      if (key === Symbol.toPrimitive) return () => '';
      if (key === 'then') return undefined;
      if (key === Symbol.iterator) return function* () {};
      if (key in target) return target[key];
      return stub();
    },
    set() {
      return true;
    },
    apply() {
      return stub();
    },
    construct() {
      return stub();
    },
  });
}

function makeContext() {
  const context = {
    console: { log() {}, warn() {}, error() {} },
    document: stub(),
    window: stub(),
    location: { protocol: 'http:', host: 'localhost' },
    sessionStorage: stub(),
    localStorage: stub(),
    crypto: globalThis.crypto,
    WebSocket: stub(),
    fetch: stub(),
    URLSearchParams,
    Blob,
    setTimeout: () => 0,
    clearTimeout: () => {},
    performance: { now: () => 0 },
    addEventListener: () => {},
    removeEventListener: () => {},
    requestAnimationFrame: () => 0,
    cancelAnimationFrame: () => {},
    getComputedStyle: stub(),
    matchMedia: stub(),
    navigator: stub(),
    Image: stub(),
    ImageData: stub(),
    OffscreenCanvas: stub(),
    Path2D: stub(),
    FileReader: stub(),
    MutationObserver: stub(),
    ResizeObserver: stub(),
    confirm: () => true,
    alert: () => {},
    Worker: stub(),
    FormData: stub(),
    Event: stub(),
    CustomEvent: stub(),
    KeyboardEvent: stub(),
    MouseEvent: stub(),
    PointerEvent: stub(),
    DOMParser: stub(),
    Intl,
    Math,
    JSON,
  };
  context.window = context;
  context.parent = context;
  context.top = context;
  context.self = context;
  vm.createContext(context);
  for (const src of SOURCES) vm.runInContext(src, context, { timeout: 20000 });
  // the helpers the recorder calls: the same bodies as the app makes its requests with
  vm.runInContext(
    `
    var __world = null;
    function setWorld(w) {
      film = w.film; scenes = w.scenes; frames = w.frames; trans = w.trans; assets = w.assets; empty = w.empty; jobs = [];
    }
    function clipBody(c) {
      const key = keyOf(c);
      return { ...firm(c, clipReq(c)), seed: seedOf(c, key, baseOf(c)), faces: facesOf(...c) };
    }
    function previewBody(f) {
      const key = pvKey(f);
      return { ...firm([f], pvReq(f)), seed: seedOf([f], key, pvCount(f)), faces: facesOf(f) };
    }
    function record() {
      const out = { clips: [], previews: [], plan: {} };
      for (const c of clips()) {
        out.clips.push({
          frames: c.map((f) => f.id),
          key: keyOf(c),
          base: baseOf(c),
          grid: gridKey(c),
          held: heldKey(c),
          flat: keyOf(c, true),
          rendered: rendered(c) ?? null,
          over: !!over(c),
          body: clipBody(c),
          draft: clipReq(c, 'Draft'),
          final: clipReq(c, 'Final'),
        });
      }
      for (const f of frames) {
        out.previews.push({
          frame: f.id,
          key: pvKey(f),
          own: ownKey(f),
          ownHeld: ownHeld(f),
          file: pvFile(f) ?? null,
          body: previewBody(f),
        });
      }
      const todo = clips().filter((c) => !rendered(c));
      out.plan = {
        clips: todo.map((c) => c.map((f) => f.id)),
        previews: todo.flatMap(stalePv).map((f) => f.id),
        over: todo.filter(over).map((c) => c.map((f) => f.id)),
      };
      return out;
    }
    `,
    context,
  );
  return context;
}

/** Runs the old code on one film, after setting the renders the film would have. */
function runOld(context, world) {
  context.__world = world;
  vm.runInContext('setWorld(__world)', context);
  return JSON.parse(vm.runInContext('JSON.stringify(record())', context));
}

// ---- cases ---------------------------------------------------------------------

const context = makeContext();
const cases = [];
const rnd = seeded(20261224);

/** Keys of the clips and previews of a film, from the old code, so that some of them can have renders. */
function keysOf(world) {
  context.__world = world;
  vm.runInContext('setWorld(__world)', context);
  return JSON.parse(
    vm.runInContext(
      `JSON.stringify({ clips: clips().map((c) => heldKey(c)), previews: frames.map((f) => pvKey(f)), ownHeld: frames.map((f) => ownHeld(f)) })`,
      context,
    ),
  );
}

/** A case: the film, some renders and takes, then sometimes a change after the renders were made. */
function addCase(name, world, { renderSome = true, changeAfter = false } = {}) {
  if (renderSome) {
    const k = keysOf(world);
    k.clips.forEach((key, i) => {
      if (rnd() < 0.5) world.film.renders[key] = `clips/clip-${i}-${Math.floor(rnd() * 1e6)}.mp4`;
    });
    k.previews.forEach((key, i) => {
      if (rnd() < 0.35) world.film.renders[key] = `clips/preview-${world.frames[i].id}-${Math.floor(rnd() * 1e6)}.mp4`;
    });
    k.ownHeld.forEach((key, i) => {
      if (rnd() < 0.2) world.film.renders[key] = `clips/preview-${world.frames[i].id}-alt.mp4`;
    });
    for (const key of [...k.clips, ...k.previews]) if (rnd() < 0.2) world.film.takes[key] = 1 + Math.floor(rnd() * 2);
  }
  if (changeAfter) {
    // a frame changed after its clip was rendered: the clip is no longer good
    const f = world.frames[Math.floor(rnd() * world.frames.length)];
    f.action = `${f.action || 'Nothing'} Changed later.`;
  }
  const result = runOld(context, world);
  cases.push({ name, input: world, expected: result });
}

// the films are also given their renders as old state; the input is the same JSON the app saves
for (let k = 0; k < 30; k++) {
  const frames = 1 + Math.floor(rnd() * 6);
  const world = randomFilm(rnd, { frames, scenes: 1 + Math.floor(rnd() * 3) });
  addCase(`random-${k}`, world, { renderSome: rnd() < 0.8, changeAfter: rnd() < 0.25 });
}
for (let k = 0; k < 16; k++) {
  const world = randomFilm(rnd, { frames: 2 + (k % 4), scenes: 1, q: k % 2 ? 'Final' : 'Draft', focus: true });
  addCase(`focus-${k}`, world, { renderSome: k % 4 !== 3, changeAfter: k % 3 === 0 });
}

const result = { count: cases.length, note: 'Written by ui/scripts/record-clip-texts.mjs. Do not edit by hand.', cases };
const text = JSON.stringify(result);
writeFileSync(OUT, text + '\n');
console.log(`wrote ${cases.length} cases, ${text.length} bytes`);
