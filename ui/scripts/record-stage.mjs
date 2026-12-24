// Runs the old stage code of app/ in a Node vm and writes its answers to ui/src/lib/stage/old-results.json.
// The pure parts of the new stage are tested against that file; drawing is recorded as a log of canvas calls.
// The pixels are compared in a browser by ui/scripts/compare-stage.py.
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { CAMERAS, PLAIN_GEO, ROOM_CAM, WHO, oldAssets, sampleShape } from './sample-stage.mjs';
import { sampleSheetPixels } from './sample-sheet-pixels.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, '..', '..');
const outFile = path.resolve(here, '..', 'src', 'lib', 'stage', 'old-results.json');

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
  set: (t, key, value) => {
    t[key] = value;
    return true;
  },
});
Object.assign(overrides, {
  document: stub,
  window: stub,
  localStorage: { getItem: () => null, setItem: () => {} },
  fetch: () => {
    throw new Error('the recorder does not use the network');
  },
  setTimeout: () => 0,
  clearTimeout: () => {},
  requestAnimationFrame: () => 0,
  addEventListener: () => {},
  location: { hash: '', search: '' },
  C: null,
});
const context = vm.createContext(sandbox);
const run = (code) => vm.runInContext(code, context);
const load = (file, patch = (s) => s) =>
  new vm.Script(patch(fs.readFileSync(path.join(root, file), 'utf8')), { filename: file }).runInContext(context);
load('app/poses.js');
load('app/stage.js', (s) => s.replace('const lookBox=', 'var lookBox='));
load('app/app.js', (s) => s.replace('let assets=[]', 'var assets=[]').replace('const cur=', 'var cur='));
run(fs.readFileSync(path.join(root, 'app/engine.js'), 'utf8').split('\n').find((l) => l.startsWith('const hash=')));

const assets = oldAssets();
const shape = sampleShape();
Object.assign(overrides, {
  assets,
  film: { format: '16:9' },
  ast: (n) => assets.find((a) => a.n === n),
  refs: () => assets.slice(1),
});
run(`shapes['shape.png']=${JSON.stringify(shape)}`);
run("film.format='16:9'");

const log = [];
const canvasLog = () =>
  new Proxy(
    {},
    {
      set: (t, key, value) => {
        log.push(['set', key, value]);
        t[key] = value;
        return true;
      },
      get: (t, key) => (key in t ? t[key] : (...args) => void log.push([key, ...args])),
    },
  );
const short = (value) => createHash('sha1').update(JSON.stringify(value)).digest('hex');
const out = {};

// the mesh: what goes to the graphics card
const uploads = [];
const gl = new Proxy(
  {},
  {
    get: (_t, key) => (key === 'bufferData' ? (_target, data) => uploads.push(Array.from(data)) : typeof key === 'string' && /^[A-Z_0-9]+$/.test(key) ? key : () => ({})),
  },
);
overrides.__gl = gl;
run(`glOf=()=>({g:__gl});pics['room.png']={naturalWidth:640,naturalHeight:360};`);
const room = assets[0];
overrides.__room = room;
run('meshOf(__room,false);meshOf(__room,true)');
out.mesh = { textured: short(uploads[0]), index: short(uploads[1]), clay: short(uploads[2]), sizes: uploads.map((u) => u.length) };

// cut-outs of the sheets
out.cuts = {};
for (const [name, args] of [['crate.png', [0.12, 0.1]], ['crate.png', []], ['lamp.png', []], ['six', []]]) {
  const { data, width, height } = sampleSheetPixels(name);
  overrides.__d = data;
  const got = run(`cutPixels(__d,${width},${height},...${JSON.stringify(args)})`);
  out.cuts[`${name} ${args}`] = { L: got.L, lab: short(Array.from(got.lab)) };
}

// where everybody stands, and what is hidden
const fake = (w, h) => ({ width: w, height: h });
overrides.__cuts = {
  'crate.png': [fake(181, 241), fake(141, 231), fake(181, 241), fake(201, 151)],
  'lamp.png': [fake(241, 561)],
  'lamp-top.png': [fake(501, 301)],
  'lamp-side.png': [fake(201, 521)],
};
run('for(const[k,v]of Object.entries(__cuts))cuts[k]=v');
const frame = (cam, who = structuredClone(WHO)) => ({ id: 1, cam: { ...cam }, stage: { n: 'Room', who, sel: 'Mara' } });
out.spots = {};
out.hidden = {};
out.facts = {};
out.grips = {};
for (const [name, cam] of Object.entries(CAMERAS)) {
  overrides.__f = frame(cam);
  out.spots[name] = run('spots(__f,1344,768)').map((q) => ({ name: q.a.n, order: q.n, z: q.z, x: q.x, y: q.y, w: q.w, h: q.h, flip: q.s?.flip, top: q.s?.top, cut: q.s ? [q.s.c.width, q.s.c.height] : undefined }));
  out.hidden[name] = {};
  out.facts[name] = {};
  for (const n of ['Mara', 'Ben']) {
    overrides.__p = overrides.__f.stage.who[n];
    out.hidden[name][n] = run('[...hiddenBy(__f,{p:__p},1344,768)].sort((a,b)=>a-b)');
    out.facts[name][n] = run('({onFloor:onFloor(__f,{p:__p},1344,768),seen:seenAs(__f,__p)})');
  }
  out.grips[name] = run('gripsOf(__f,960,549)').length;
}

// placing and the camera moves
overrides.__f = frame(CAMERAS.turned);
out.floorNear = [[0.5, 0.8], [0.33, 0.76], [0.67, 0.72], [0.1, 0.5], [0.9, 0.95]].map(([u, v]) =>
  run(`floorNear(__room,${u},${v},[[0,0],[0.5,0.5]])`),
);
out.putOn = (() => {
  overrides.__f = frame(CAMERAS.turned, {});
  for (const a of assets.slice(1)) {
    overrides.__a = a;
    run('putOn(__f,__a)');
  }
  return overrides.__f.stage.who;
})();
out.home = Object.fromEntries(
  Object.entries(CAMERAS).map(([n, c]) => {
    overrides.__f = frame(c);
    return [n, { homeCam: run('homeCam(__f,__room)'), atHome: run('atHome(__f,__room)'), plateKey: run('plateKey(__f)') }];
  }),
);
out.aim = Object.fromEntries(
  Object.entries(CAMERAS).map(([n, c]) => {
    const f = frame(c);
    overrides.__f = f;
    run("U={id:1,tab:'cam'}");
    run('cur=()=>__f;camF=()=>__f;eyeDone=()=>{};stageActs.stageAim()');
    return [n, run('U.look')];
  }),
);
out.flat = (() => {
  overrides.__f = { ...frame(CAMERAS.home), stage: { n: '', who: structuredClone(WHO), sel: '' } };
  overrides.__noRoom = () => null;
  run('flatDone(__f)');
  return overrides.__f.figs;
})();

// drawing as a log of calls
const plain = { width: 960, height: 549, dataset: {}, getContext: () => canvasLog() };
overrides.__canvas = plain;
overrides.__geo = PLAIN_GEO;
out.room = {};
for (const [name, set, geo] of [['open', false, 'null'], ['set', true, 'null'], ['geo', false, '__geo']]) {
  for (const [camName, cam] of Object.entries(CAMERAS)) {
    log.length = 0;
    overrides.__cam = { ...cam, ty: cam.ty ?? 0.95 };
    run(`room(__canvas,__cam,${set},false,${geo})`);
    out.room[`${name} ${camName}`] = short(log);
  }
}
overrides.__g = canvasLog();
out.body = Object.fromEntries(
  Object.entries(CAMERAS).map(([n, c]) => {
    log.length = 0;
    overrides.__cam = c;
    overrides.__p = WHO.Ben;
    run('drawBody(__g,lensOf(__cam,960,549),bodyOf(__p,1),[0,0,960,549],960,549)');
    return [n, short(log)];
  }),
);

// the studio
out.studio = {};
for (const [name, c] of Object.entries({ body: { cm: 172 }, face: { cm: 172, view: undefined, multi: 'face' }, single: { cm: 110, multi: '' } })) {
  overrides.__c = { ...c, pics: [] };
  run('var __e=studio(__c)');
  out.studio[name] = { cam: run('__e.cam'), who: run('__e.stage.who["@me"]') };
  const dolls = run('var __d=dollsOf(__c,1344,768);__d');
  out.studio[name].rows = dolls.rows;
  out.studio[name].dolls = dolls.map((d) => ({ k: d.k, dx: d.dx, dy: d.dy, box: d.box, t: d.own.stage.who['@me'].t }));
}
out.roomCam = ROOM_CAM;

fs.writeFileSync(outFile, JSON.stringify(out));
console.log('wrote', outFile, fs.statSync(outFile).size, 'bytes');
