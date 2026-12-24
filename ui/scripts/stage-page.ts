/* The made-up scene drawn by the old app/stage.js and by the new stage. window.harness is driven by compare-stage.py */
import { createElement, createRef } from 'react';
import { createRoot } from 'react-dom/client';
import { keepUndo, backUndo, beginUndo, type UndoLog } from '../src/lib/poses';
import * as S from '../src/lib/stage';
import { StageView, type StageHandle } from '../src/stage/StageView';
import { CAMERAS, PLAIN_GEO, WHO, newScene, oldAssets } from './sample-stage.mjs';
import { FILES, run, type Any } from './stage-old';

/* ---- the new one ---- */
const url = (name: string) => FILES[name]!;
const res = new S.Resources();
const canvas = document.querySelector<HTMLCanvasElement>('#new')!;
const six = document.querySelector<HTMLCanvasElement>('#six')!;
const oldCanvas = document.querySelector<HTMLCanvasElement>('canvas[data-cam3]')!;
const oldSix = document.querySelector<HTMLCanvasElement>('canvas[data-six]')!;

/* the film of the new side: figures with undo, and what the view reports */
const film = { who: {} as S.Who, out: {}, sel: 'Mara', log: null as UndoLog | null, look: null as S.Camera | null, changes: 0 };
let scene: S.StageScene;
let stage: S.Stage | null = null;
let texture = true;
let controlNet = false;
const show = () => stage!.update({ scene, selected: film.sel });
const events: Omit<S.StageOptions, 'scene'> = {
  onFigures(who) {
    film.log = keepUndo(beginUndo(film.log, 'Room', film), 'Room', { who, out: film.out });
    film.who = who;
    film.changes++;
    scene = { ...scene, who };
    show();
  },
  onSelect: (name) => void (film.sel = name),
  onLook: (look) => void (film.look = look),
  onCamera: (camera) => void (scene = { ...scene, camera }),
  onUndo() {
    const back = backUndo(film.log, 'Room', film, { isMe: !!scene.studio, isAsset: () => true });
    film.log = back.log;
    if (!back.stage) return;
    film.who = back.stage.who;
    film.sel = back.stage.sel;
    scene = { ...scene, who: film.who };
    show();
  },
};

interface Case {
  camera?: keyof typeof CAMERAS;
  texture?: boolean;
  net?: boolean;
  look?: keyof typeof CAMERAS;
  room?: 'geo' | 'set' | 'open';
  studio?: 'body' | 'face' | 'single';
}

const frames = () => new Promise<void>((done) => requestAnimationFrame(() => requestAnimationFrame(() => done())));
const loaded = () =>
  run('[pics,shapes,cuts].every(box=>Object.values(box).every(v=>v!==null))') as boolean;

async function set(c: Case): Promise<void> {
  stage?.destroy();
  const camera = { ...CAMERAS[c.camera ?? 'home'] };
  texture = c.texture ?? true;
  controlNet = !!c.net;
  const look = c.look ? { ...CAMERAS[c.look] } : null;
  run(`U={id:1,tab:'cam',net:${controlNet},busy:''};C=null;film.bare=${!texture};window.SET=${c.room === 'set'};for(const k in pics)delete pics[k];for(const k in cuts)delete cuts[k]`);
  let turntable: S.StageProps['turntable'] = null;
  if (c.studio) {
    const mode = c.studio === 'single' ? '' : c.studio;
    const height = c.studio === 'single' ? 1.1 : 1.72;
    run(`C={cm:${height * 100},multi:'${mode}',pics:[]};studio(C);C.eye.stage.who['@me'].ps='sit';frames=[C.eye];`);
    scene = S.studioScene({ height, faces: mode === 'face' });
    scene.who[S.ME]!.ps = 'sit';
    if (mode) turntable = { canvas: six, mode };
    film.sel = S.ME;
  } else {
    scene = newScene(camera, url);
    film.sel = 'Mara';
    if (c.room) {
      scene = { ...scene, place: null, geo: c.room === 'geo' ? PLAIN_GEO : undefined, standardSet: c.room === 'set' };
      scene.cast = scene.cast.filter((a) => a.kind === 'Character');
      scene.who = { Mara: scene.who.Mara!, Ben: scene.who.Ben! };
    }
    (window as Any).__case = { camera, who: structuredClone(scene.who), look, geo: c.room === 'geo' ? PLAIN_GEO : null, room: c.room ?? null };
    run(`assets=(${JSON.stringify(oldAssets())});if(__case.room)assets=assets.slice(0,3);frames=[{id:1,cam:{...__case.camera},geo:__case.geo||undefined,stage:{n:__case.room?'':'Room',who:structuredClone(__case.who),sel:'Mara'}}];U.look=__case.look;`);
  }
  film.who = structuredClone(scene.who);
  film.out = {};
  film.log = null;
  film.look = look;
  oldSix.hidden = six.hidden = !turntable;
  await res.ready(scene);
  stage = S.createStage(canvas, { ...events, scene, resources: res, selected: film.sel, layers: { texture, controlNet }, look, turntable });
  /* the old code starts loading when it first draws, and draws again by itself */
  for (let i = 0; i < 200; i++) {
    run('rooms()');
    await new Promise((r) => setTimeout(r, 30));
    if (loaded()) break;
  }
  run('rooms()');
  await frames();
}

function diff(a: HTMLCanvasElement, b: HTMLCanvasElement) {
  if (a.width !== b.width || a.height !== b.height) return { size: [a.width, a.height, b.width, b.height], pixels: -1, max: 255 };
  const read = (c: HTMLCanvasElement) => {
    const v = document.createElement('canvas');
    v.width = c.width;
    v.height = c.height;
    const g = v.getContext('2d', { willReadFrequently: true })!;
    g.drawImage(c, 0, 0);
    return g.getImageData(0, 0, c.width, c.height).data;
  };
  const x = read(a);
  const y = read(b);
  let count = 0;
  let max = 0;
  let drawn = new Set<number>();
  for (let i = 0; i < x.length; i += 4) {
    let d = 0;
    for (let k = 0; k < 4; k++) d = Math.max(d, Math.abs(x[i + k]! - y[i + k]!));
    if (d) count++;
    max = Math.max(max, d);
    if (i % 4000 === 0) drawn.add((x[i]! << 16) | (x[i + 1]! << 8) | x[i + 2]!);
  }
  return { size: [a.width, a.height], pixels: count, max, colours: drawn.size };
}

/* the pictures for the picture node, from both */
function exports_() {
  const [W, H] = [1344, 768];
  const out: Record<string, unknown> = {};
  run(`var __f=frames[0],__L=castOf(__f,${W},${H})`);
  const cast = S.castOf(scene, res, W, H);
  const names = (L: Any[]) => L.map((q) => q.a.n ?? q.a.name);
  const oldCast = run('__L');
  out.cast = { old: (['S', 'P', 'big', 'small'] as const).map((k) => names(oldCast[k])), new: (['S', 'P', 'big', 'small'] as const).map((k) => names(cast[k])) };
  out.poses = diff(run(`guideMap(__f,__L,${W},${H})`), S.poseMap(scene, res, cast, W, H));
  out.map = diff(run(`guideMap(__f,__L,${W},${H},true)`), S.poseMap(scene, res, cast, W, H, true));
  out.spots = diff(run(`guideSpots(__f,__L,${W},${H})`), S.spotsMask(scene, res, cast, W, H));
  run(`var __v=newLayer(${W},${H});drawStage(__v,__f,{empty:true})`);
  out.view = diff(run('__v'), S.emptyView(scene, res, W, H));
  run('var __n=newLayer(1,1);drawNet(__n,__f)');
  const net = document.createElement('canvas');
  S.drawPoseView(net, scene, res, texture);
  out.net = diff(run('__n'), net);
  const joints = JSON.stringify(run(`skeletonOf(__f,__L.P,${W},${H})`));
  out.joints = { equal: joints === JSON.stringify(S.skeletonIn(scene, res, cast.P, W, H)), people: cast.P.length, hidden: JSON.parse(joints).map((p: Any) => p.hide.length) };
  out.floor = {
    old: run(`__L.P.map(q=>onFloor(__f,q,${W},${H}))`),
    new: cast.P.map((q) => S.onFloor(scene, res, q.p, W, H)),
  };
  return out;
}

async function studioExports() {
  const mode = run('turnOf(C)') as S.TurnMode;
  const [W, H] = [1344, 768];
  run(`var __L=dollsOf(C,${W},${H}),__v=newLayer(${W},${H}),__g=__v.getContext('2d');__g.fillStyle='#000';__g.fillRect(0,0,${W},${H});drawDolls(__g,__L,${W},${H})`);
  const got = S.studioPose(scene, mode, res, W, H);
  return { pose: diff(run('__v'), got.canvas), rows: [run('__L.rows'), got.rows] };
}

const sorted = (v: unknown): string =>
  JSON.stringify(v, (_k, x) => (x && typeof x === 'object' && !Array.isArray(x) ? Object.fromEntries(Object.entries(x).sort()) : x));

/* what both sides hold now */
function state() {
  const f = run('frames[0]');
  const o = { who: f.stage.who, look: run('U.look||frames[0].look||null'), camera: f.cam, sel: f.stage.sel };
  const n = { who: film.who, look: film.look, camera: scene.camera, sel: film.sel };
  return Object.fromEntries((['who', 'look', 'camera', 'sel'] as const).map((k) => [k, { equal: sorted(o[k]) === sorted(n[k]), old: o[k], new: n[k] }]));
}

/* where a grip or somebody is, in pixels of the view */
function target(what: 'grip' | 'spot', name: string): [number, number] {
  const view = film.look ? { ...scene, camera: film.look, who: film.who } : { ...scene, who: film.who };
  if (what === 'grip') {
    const g = S.gripsIn(view, film.sel, canvas.width, canvas.height).find((q) => q.label === name)!;
    return [g.x, g.y];
  }
  const q = S.spotsOf(view, res, canvas.width, canvas.height).find((s) => s.a.name === name)!;
  return [q.x + q.w / 2, q.y + q.h * 0.75];
}

const actions = {
  turn(degrees: number) {
    run(`stageActs.stageTurn({t:${degrees}})`);
    stage!.turnSelected(degrees);
  },
  aim() {
    run('stageActs.stageAim()');
    stage!.lookAtSelected();
  },
  back() {
    run('stageActs.lookBack()');
    stage!.lookBack();
  },
  put() {
    run('stageActs.lookSet()');
    stage!.putCamera();
  },
  reset() {
    run('stageActs.stageHome()');
    stage!.resetCamera(scene.place!.cam);
  },
};

/* the React wrapper: the same picture, no new drawing of React while dragging, and nothing left after it is gone */
async function react() {
  const at = document.querySelector('#react')!;
  const root = createRoot(at);
  const handle = createRef<StageHandle>();
  const figures: S.Who[] = [];
  const props = {
    scene: { ...scene, who: structuredClone(film.who) },
    layers: { texture, controlNet },
    selected: film.sel,
    look: film.look,
    resources: res,
    ref: handle,
    onFigures: (who: S.Who) => void figures.push(who),
  };
  root.render(createElement(StageView, props));
  await new Promise((r) => setTimeout(r, 200));
  await frames();
  const drawn = diff(oldCanvas, at.querySelector('canvas')!);
  handle.current!.turnSelected(45);
  const turned = figures.length;
  root.unmount();
  return { drawn, figures: turned, left: at.children.length };
}

/* both draw the same state once more */
async function redraw() {
  run('rooms()');
  stage!.update({ layers: { texture, controlNet } });
  await frames();
}

(window as Any).harness = { redraw, set, diff: () => diff(oldCanvas, canvas), six: () => diff(oldSix, six), exports: exports_, studioExports, state, target, actions, react, who: WHO, changes: () => film.changes };
(window as Any).ready = true;
