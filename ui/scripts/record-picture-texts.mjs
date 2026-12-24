// Records what the old app/*.js scripts write for pictures, so that the
// TypeScript port in src/lib/prompts/picture can be checked against it.
// Run from ui/: node scripts/record-picture-texts.mjs   (writes src/lib/prompts/picture/old-results.json)
import { readFileSync, writeFileSync } from 'node:fs';
import vm from 'node:vm';
import { patched, record } from './picture-cases.mjs';

const APP = new URL('../../app/', import.meta.url);
const OUT = new URL('../src/lib/prompts/picture/old-results.json', import.meta.url);
const PLACE_OUT = new URL('../src/lib/prompts/picture/old-requests.json', import.meta.url);
// The order of the scripts in app/old.html.
const SOURCES = ['engine.js', 'flow.js', 'plan.js', 'rooms.js', 'poses.js', 'stage.js', 'app.js'].map((name) => [name, readFileSync(new URL(name, APP), 'utf8')]);

// ---- made-up films, in format 1 ----------------------------------------------

// A seeded random generator, so the file is the same on every run.
let seed = 20261224;
const rnd = () => {
  seed = (seed * 1103515245 + 12345) & 0x7fffffff;
  return seed / 0x7fffffff;
};
const pick = (xs) => xs[Math.floor(rnd() * xs.length)];
const chance = (p) => rnd() < p;
const round = (x, d) => Math.round(x * 10 ** d) / 10 ** d;

const NAMES = ['Mara', 'Ben', 'Tom', 'Lena', 'Ivo', 'Nour', 'Sam', 'Eva', 'Oskar', 'Ruth', 'Ada', 'Milo'];
const LOOKS = ['Short dark hair', 'Long red hair, freckles', 'A grey beard', 'Round glasses', 'Braids and a scar'];
const WEARS = ['a grey coat', 'a red dress', 'a blue uniform, worn', 'a yellow raincoat', 'pyjamas with stars'];
const NOTES = ['as she is', 'only the face', 'keep the jacket open', 'older, tired eyes', 'hands in pockets'];
const ART = ['Warm and grainy', 'Clean ink lines', 'Soft pastel light', 'Gritty 1970s film look'];

function randomAsset(t, n) {
  const a = { t, n, i: `${n.toLowerCase()}/main.png` };
  if (t === 'Character') {
    a.look = pick(LOOKS);
    if (chance(0.7)) a.wear = pick(WEARS);
    if (chance(0.5)) a.tall = round(1 + rnd() * 0.8, 2);
    if (chance(0.3)) a.kg = Math.round(20 + rnd() * 80);
    if (chance(0.4)) a.how = pick(NOTES);
    a.one = chance(0.4);
    a.vs = [];
    if (!a.one && chance(0.6)) a.vs.push({ i: `${n.toLowerCase()}/faces.png`, n: 'Face close-ups', multi: 'face', say: 'Eight portraits' });
    if (chance(0.5)) a.vs.push({ i: `${n.toLowerCase()}/side.png`, n: 'The side', multi: '' });
    if (chance(0.3)) a.vs.push({ i: `${n.toLowerCase()}/all.png`, n: 'All angles', multi: 'body', say: chance(0.5) ? 'Six views' : '' });
    if (!a.vs.length) delete a.vs;
    if (a.one) a.made = { seed: 3, pics: [] };
  } else if (t === 'Prop') {
    a.look = pick(['Brass', 'Carved oak', 'Blue enamel']);
    if (chance(0.5)) a.wide = round(0.1 + rnd() * 0.5, 2);
    if (chance(0.4)) a.made = { sheet: 1, forms: chance(0.5) ? 'folded' : '' };
    if (chance(0.5)) a.vs = [{ i: `${n.toLowerCase()}/side.png`, n: 'From the side' }];
  } else if (t === 'Background') {
    a.look = pick(['A small flat', 'A yard at dusk', 'A station platform']);
    a.wear = pick(['Night, rain', 'Morning, pale light']);
    if (chance(0.5)) a.vs = [{ i: `${n.toLowerCase()}/other.png`, n: 'The other way' }];
  } else if (t === 'Style') {
    a.cat = 'Style';
  }
  return a;
}

function randomFilm(k) {
  const assets = [];
  const names = [...NAMES].sort(() => rnd() - 0.5);
  const people = Math.floor(rnd() * 4);
  for (let j = 0; j < people; j++) assets.push(randomAsset('Character', names.pop()));
  for (let j = 0; j < Math.floor(rnd() * 3); j++) assets.push(randomAsset('Prop', `Thing${k}${j}`));
  for (let j = 0; j < 1 + Math.floor(rnd() * 2); j++) assets.push(randomAsset('Background', `Place${k}${j}`));
  if (chance(0.5)) assets.push(randomAsset('Style', `Ink${k}`));
  if (chance(0.4)) assets.push({ t: 'Light', n: `Lamp${k}`, i: `lamp${k}/main.png`, look: 'Warm side light' });
  const bgs = assets.filter((a) => a.t === 'Background').map((a) => a.n);
  const props = assets.filter((a) => ['Prop', 'Light', 'Style'].includes(a.t)).map((a) => a.n);
  const chars = assets.filter((a) => a.t === 'Character').map((a) => a.n);
  const film = { moved: {}, format: pick(['16:9', '2.39:1', '1:1', '9:16']), refs: chance(0.5) ? [pick(props.length ? props : ['none'])].filter((x) => x !== 'none') : [] };
  if (chance(0.5)) film.pm = pick(['qwen', 'klein', 'pimage']);
  if (chance(0.4)) film.seed = Math.floor(rnd() * 1000);
  if (chance(0.3)) film.fmp = pick([1, 1.5, 2, 3]);
  if (chance(0.2)) film.noFaces = true;
  film.art = {};
  if (chance(0.6)) film.art.world = pick(ART);
  if (chance(0.5)) film.art.style = pick(ART);
  if (chance(0.3)) film.art.palette = 'Ochre and blue';
  film.photo = chance(0.4) ? { light: 'Window light from the left', temp: 'Cool' } : {};
  const scenes = [];
  for (let s = 1; s <= 2; s++) {
    const sc = { id: s, refs: props.filter(() => chance(0.3)).slice(0, 2), d: { art: {} } };
    if (chance(0.6) && bgs.length) sc.d.art.set = pick(bgs);
    if (chance(0.3)) sc.d.art.style = pick(ART);
    scenes.push(sc);
  }
  const frames = [];
  const nFrames = 2 + Math.floor(rnd() * 4);
  for (let id = 1; id <= nFrames; id++) {
    const sc = scenes[Math.floor(rnd() * scenes.length)];
    const frameChars = chars.filter(() => chance(0.5)).slice(0, 3);
    const f = {
      id,
      sc: sc.id,
      chars: frameChars,
      refs: props.filter(() => chance(0.25)).slice(0, 2),
      skip: [],
      d: { art: {} },
      ask: pick(['Mara hugs Ben at the door. They laugh.', 'A quiet room, light from the window.', 'Ben walks in from the side.', '']),
      cam: { lens: pick([24, 35, 50, 85]), dist: round(3 + rnd() * 5, 2), yaw: Math.round(rnd() * 360), pitch: Math.round(rnd() * 90 - 20) },
    };
    if (chance(0.3)) f.cam.ty = round(rnd() * 2, 2);
    if (chance(0.3)) f.free = true;
    if (chance(0.3)) f.d.art.dressing = 'Scarves on the chairs';
    if (chance(0.3)) f.d.photo = { light: 'Low sun' };
    if (chance(0.4)) f.how = { [frameChars[0] ?? props[0] ?? 'none']: 'the frame note' };
    if (chance(0.3) && frames.length) f.like = [frames[0].id];
    if (chance(0.5)) f.img = `frames/${id}.png`;
    if (chance(0.2) && !sc.d.art.set && bgs.length) f.d.art.set = pick(bgs);
    if (f.how && f.how[frameChars[0] ?? '']) f.how = { ...f.how };
    frames.push(f);
  }
  return { film, scenes, frames, assets };
}

/** Form values for a new asset or one of its views, as the old form keeps them. */
function randomForm(asset, withPics) {
  const pics = [];
  if (withPics) {
    pics.push({ i: `${asset.n}/ref.png`, use: chance(0.5) ? 'the jacket' : '' });
    if (chance(0.3)) pics.push({ i: `${asset.n}/ref2.png`, use: '' });
    if (chance(0.2)) pics.push({ i: `${asset.n}/ref3.png`, use: 'the colours' });
  }
  return {
    t: asset.t,
    n: asset.n,
    look: asset.look ?? '',
    wear: asset.wear ?? '',
    how: asset.how ?? '',
    cm: asset.t === 'Character' && asset.tall ? Math.round(asset.tall * 100) : 0,
    w: asset.wide ? round(asset.wide * 100, 1) : 0,
    kg: asset.kg ?? 0,
    forms: chance(0.5) ? 'open, folded' : '',
    say: chance(0.4) ? 'Seen in the rain' : '',
    pics,
  };
}

// ---- old app in a vm with stub globals ----------------------------------------

/** Any browser object: every property is another stub, every call does nothing. */
function stub() {
  const fn = function () {};
  const p = new Proxy(fn, {
    get: (_t, key) => (key === Symbol.toPrimitive ? () => '' : key === 'then' ? undefined : p),
    apply: () => p,
    construct: () => p,
    set: () => true,
  });
  return p;
}

function makeContext(stubbable = false) {
  // Browser globals the scripts touch while they load. Any other name the load asks for is stubbed too.
  const base = {
    console,
    crypto: globalThis.crypto,
    structuredClone,
    setTimeout: () => 0,
    clearTimeout: () => {},
    setInterval: () => 0,
    requestAnimationFrame: () => 0,
    fetch: async () => ({ ok: false, status: 500, text: async () => "{}" }),
    URL,
    URLSearchParams,
    TextEncoder,
    document: stub(),
    window: stub(),
    sessionStorage: stub(),
    localStorage: stub(),
    navigator: stub(),
    location: stub(),
    toast: () => {},
    draw: () => {},
  };
  const extra = {};
  for (let tries = 0; tries < 500; tries++) {
    const sandbox = { ...base, ...extra };
    sandbox.globalThis = sandbox;
    const ctx = vm.createContext(sandbox);
    try {
      for (const [name, src] of stubbable ? STUBBABLE : SOURCES) vm.runInContext(src, ctx, { filename: name });
      vm.runInContext("dlg.open = false; C = null; PM = [{ id: 'qwen' }, { id: 'klein' }, { id: 'pimage' }]; SIZES = true;", ctx);
      return ctx;
    } catch (e) {
      const missing = /^(\w+) is not defined/.exec(e.message);
      if (!missing) throw e;
      extra[missing[1]] = stub();
    }
  }
  throw new Error('the old scripts did not load');
}
const STUBBABLE = patched(SOURCES);

/** Puts one old film into the old globals. */
function load(ctx, film) {
  Object.assign(ctx, { __film: film.film, __scenes: film.scenes, __frames: film.frames, __assets: film.assets });
  vm.runInContext('film = __film; scenes = __scenes; frames = __frames; assets = __assets;', ctx);
}

const callIn = (ctx, expr, args = {}) => {
  Object.assign(ctx, { __args: args });
  return vm.runInContext(expr, ctx);
};

// ---- recording ----------------------------------------------------------------

const MODES = ['one', 'apart', 'grid', 'main'];
const FILMS = 36;
const films = [];
const frameCases = [];
const assetCases = [];

for (let k = 0; k < FILMS; k++) films.push({ id: k, ...randomFilm(k) });

for (const [fi, film] of films.entries()) {
  const ctx = makeContext();
  load(ctx, film);
  film.frames.forEach((f, n) => {
    const modes = n === 0 ? MODES : [];
    const q = callIn(ctx, 'picReq(fi(__args.id))', { id: f.id });
    const body = callIn(ctx, `(() => { const f = fi(__args.id), hold = { fmt: film.format, mp: frameMp(), seed: seedNow() }; return { images: picReq(f).im.map((x) => x.i), ...sizeOf(hold), model: pmOf(), seed: hold.seed, faces: picFaces(f) } })()`, { id: f.id });
    const sig = callIn(ctx, 'picSig(fi(__args.id))', { id: f.id });
    const texts = Object.fromEntries(modes.map((m) => [m, callIn(ctx, 'picReq(fi(__args.id), __args.m)', { id: f.id, m })]));
    frameCases.push({ film: fi, frame: f.id, text: q.text, names: q.im.map((x) => x.n), body, sig, modes: Object.fromEntries(Object.entries(texts).map(([m, t]) => [m, { text: t.text, names: t.im.map((x) => x.n), images: t.im.map((x) => x.i) }])) });
  });
  // assets: the form of a new asset, and of each view of an existing one
  for (const a of film.assets.filter((x) => ['Character', 'Prop', 'Background'].includes(x.t))) {
    const c = randomForm(a, chance(0.6));
    assetCases.push({ film: fi, kind: 'make', c, ask: callIn(ctx, 'MAKE[__args.c.t].ask(__args.c, __args.c.pics)', { c }) });
    const views = [{ i: a.i, n: '', main: true }, ...(a.vs ?? [])];
    for (const v of views.slice(0, 3)) {
      const vc = { ...randomForm(a, chance(0.5)), view: a.n, at: 0, multi: v.multi ?? '', say: v.say ?? '' };
      assetCases.push({ film: fi, kind: 'view', c: vc, ask: callIn(ctx, 'askOf(__args.c).ask(__args.c, __args.c.pics)', { c: vc }) });
    }
  }
}

/* one case per line: small enough to keep, and a change still shows as a few lines */
const write = (url, data) => {
  const note = 'Written by ui/scripts/record-picture-texts.mjs from app/*.js (the scripts of app/old.html). Do not edit by hand.';
  const lines = (v) => (Array.isArray(v) ? `[\n${v.map((x) => JSON.stringify(x)).join(',\n')}\n]` : JSON.stringify(v));
  const part = (o) => Object.entries(o).map(([k, v]) => `${JSON.stringify(k)}:${v && !Array.isArray(v) && v.cases ? `{${part(v)}}` : lines(v)}`).join(',\n');
  writeFileSync(url, `{${part({ note, ...data })}}\n`);
};
write(OUT, { films, frames: frameCases, assets: assetCases });
const more = await record({ makeContext, load, callIn, rnd, pick, chance, round, randomFilm, randomForm, randomAsset, NAMES })();
write(PLACE_OUT, more);
console.log(`films ${films.length}, frames ${frameCases.length}, assets ${assetCases.length}`);
console.log(`in a place ${more.place.cases.length}, empty places ${more.plates.length}, blocked ${more.blocked.cases.length}, asset requests ${more.assets.cases.length}, made again ${more.remakes.cases.length}`);
