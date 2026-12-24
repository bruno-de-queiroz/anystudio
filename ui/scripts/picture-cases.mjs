// The cases that need the 3D scene or a whole request: frames in a real place, frames over a
// blocked room, new assets and views, and "make all views again". The old functions run unchanged;
// only what needs drawing is replaced by made-up facts, and the same facts go into the new code.

/* Old top-level `const`s that must be replaceable are declared as `var` instead. */
const PATCHES = [
  ['const possible=new WeakMap,jointsOf=', 'const possible=new WeakMap;var jointsOf='],
  ['const lifted=', 'var lifted='],
  ['const plateKey=', 'var plateKey='],
  [',spotKey=(f,P)=>', ';var spotKey=(f,P)=>'],
  ['const png=', 'var png='],
  ['const upload=', 'var upload='],
  [',newSeed=', ';var newSeed='],
  [',meOn=', ';var meOn='],
  [',eyeMoved=', ';var eyeMoved='],
  ['const shapes={},shapeOf=', 'const shapes={};var shapeOf='],
  ['const loadPic=', 'var loadPic='],
  ['const follow=', 'var follow='],
  [',atHome=', ';var atHome='],
  [',remember=', ';var remember='],
  ['const save=', 'var save='],
  ['const toast=', 'var toast='],
  [',versionOf=', ';var versionOf='],
];

export function patched(sources) {
  const used = new Set();
  const out = sources.map(([name, src]) => {
    for (const [from, to] of PATCHES) {
      if (!src.includes(from)) continue;
      src = src.replace(from, to);
      used.add(from);
    }
    return [name, src];
  });
  const missing = PATCHES.filter(([from]) => !used.has(from));
  if (missing.length) throw new Error(`not found in app/*.js: ${missing.map((m) => m[0]).join(' ')}`);
  return out;
}

/* The stubs, run inside the old app. `__sent` collects the bodies of the picture requests. */
const STUBS = `
  var __sent = [];
  draw = () => {}; toast = () => {}; charPage = () => {}; show = () => {}; zoomIn = () => {};
  api = async (url, body) => { if (url.startsWith('/anystudio/picture/')) __sent.push(JSON.parse(JSON.stringify(body))); return {}; };
  png = async (v) => v;
  upload = async (folder, blob, name) => '@' + String(name).split('-')[0];
  plateKey = () => 'p';
  spotKey = () => 'k';
  ready = async () => {};
  nameSpots = async () => {};
  loadPic = () => {};
  shapeOf = () => 1;
  drawStage = () => true;
  send = async (g) => g;
  follow = async (j) => j.kind === 'room' ? '@plate' : '@main';
  onePic = async (a, side = 0, left = false) => a.one || a.t != 'Character' ? a.i : '@one' + side + (left ? 'l' : 'r') + ':' + a.n;
  paintFile = async (i) => '@paint:' + i;
  document.createElement = () => ({ getContext: () => ({ putImageData() {}, fillRect() {}, drawImage() {} }) });
  guideMap = (f, L, W, H, things) => ({ toDataURL: () => (things ? 'm' : 'o'), name: things ? 'map' : 'poses' });
  guideSpots = () => ({ toDataURL: () => 's' });
`;

const HIDDEN = { none: [], legs: [9, 10, 12, 13], hips: [8, 11, 9, 10, 12, 13] };

export function record({ makeContext, load, callIn, rnd, pick, chance, round, randomFilm, randomForm, randomAsset, NAMES }) {
  const int = (n) => Math.floor(rnd() * n);
  const open = (film, models) => {
    const ctx = makeContext(true);
    load(ctx, film);
    callIn(ctx, STUBS + 'PM = __args.models; dlg.open = false; C = null;', { models });
    return ctx;
  };

  const PM_SETS = [
    [{ id: 'qwen', posed: true }, { id: 'klein' }, { id: 'pimage', posed: true }],
    [{ id: 'qwen', posed: true }, { id: 'klein' }, { id: 'pimage' }],
    [{ id: 'qwen' }, { id: 'klein' }, { id: 'pimage', posed: true }],
    [{ id: 'qwen' }, { id: 'klein' }, { id: 'pimage' }],
  ];

  /* ---------- frames in a real place ---------- */

  const ASKS = [
    (a, b) => `${a} hugs ${b} at the door. They laugh.`,
    (a, b) => `${a} pours tea, while ${b} reads the letter.`,
    (a) => `${a} waves. Exactly two people are there. The room is quiet.`,
    (a, b) => `${b} holds the Lantern and ${a} points at the window.`,
    () => 'A quiet room, light from the window.',
    () => '',
  ];
  const POSE_WORDS = ['stands', 'sits on a chair', 'stands, with the arm on the left side of the picture raised', 'kneels; both arms raised', ''];

  function placeFilm(k) {
    const names = [...NAMES].sort(() => rnd() - 0.5);
    const assets = [];
    const people = k % 7;
    for (let j = 0; j < people; j++) assets.push(randomAsset('Character', names.pop()));
    for (const n of ['Lantern', 'Kettle', 'Coin'].slice(0, int(4))) assets.push(randomAsset('Prop', n));
    const bg = randomAsset('Background', `Hall${k}`);
    bg.room = { i: bg.i, shape: 'shape.png', cam: {}, geo: {} };
    assets.push(bg);
    if (chance(0.3)) assets.push(randomAsset('Style', `Ink${k}`));
    if (chance(0.3)) assets.push({ t: 'Light', n: `Lamp${k}`, i: `lamp${k}/main.png`, look: 'Warm side light' });
    const chars = assets.filter((a) => a.t === 'Character').map((a) => a.n);
    const others = assets.filter((a) => ['Prop', 'Light', 'Style'].includes(a.t)).map((a) => a.n);
    const film = { moved: {}, refs: [], format: pick(['16:9', '2.39:1', '1:1', '9:16']), art: {}, photo: {} };
    if (chance(0.7)) film.pm = pick(['qwen', 'klein', 'pimage', 'pimage']);
    if (chance(0.3)) film.seed = int(1000);
    if (chance(0.3)) film.fmp = pick([1, 1.5, 3]);
    if (chance(0.2)) film.noFaces = true;
    if (chance(0.5)) film.art.style = 'Warm and grainy';
    if (chance(0.3)) film.art.wardrobe = 'Everybody is barefoot';
    if (chance(0.4)) film.photo.light = 'Window light from the left';
    const scenes = [{ id: 1, refs: [], d: { art: { set: bg.n } } }];
    const frames = [{ id: 1, sc: 1, chars: [], refs: [], skip: [], d: { art: {} }, ask: '', cam: { lens: 35, dist: 4, yaw: 0, pitch: 5 }, img: 'frames/1.png' }];
    for (let id = 2; id <= 4; id++) {
      const f = {
        id,
        sc: 1,
        chars,
        refs: others.filter(() => chance(0.8)),
        skip: [],
        d: { art: {} },
        ask: pick(ASKS)(chars[0] ?? 'Mara', chars[1] ?? 'Ben'),
        cam: { lens: pick([24, 35, 85]), dist: round(3 + rnd() * 5, 2), yaw: int(360), pitch: int(60) - 10 },
        stage: { n: bg.n, who: {} },
      };
      f.how = {};
      if (chars.length && chance(0.4)) f.how[chars[0]] = 'keep the jacket open';
      if (others.length && chance(0.4)) f.how[others[0]] = 'lit and open';
      if (chance(0.3)) {
        f.like = [1];
        if (chance(0.6)) f.how['frame:1'] = 'only the light';
      }
      frames.push(f);
    }
    return { film, scenes, frames, assets };
  }

  /* One made-up reading of the scene: what the old geometry gave, and the same as SceneFacts. */
  function scene(film, f, moved) {
    const [W, H] = { '16:9': [1344, 768], '2.39:1': [1568, 672], '1:1': [768, 768], '9:16': [768, 1344] }[film.film.format];
    const who = f.chars.filter(() => chance(0.9));
    const things = film.assets.filter((a) => a.t === 'Prop' && f.refs.includes(a.n) && chance(0.7)).map((a) => a.n);
    const stand = {};
    const q = [];
    const people = [];
    for (const name of who) {
      const asset = film.assets.find((a) => a.n === name);
      const x = round(rnd() * 4 - 2, 2);
      const z = round(rnd() * 4 - 2, 2);
      const heightM = asset.tall ?? pick([1.02, 1.3, 1.68, 1.85]);
      const depth = round(2 + rnd() * 3, 2);
      const hidden = pick(['none', 'none', 'none', 'legs', 'hips']);
      const floor = chance(0.6);
      const mid = round(rnd() * 0.9 + 0.05, 2);
      /* 14 joints on the screen; a few are behind the camera */
      const screen = Array.from({ length: 14 }, (_, i) => [
        Math.round((mid + round(rnd() * 0.12 - 0.06, 2)) * W),
        Math.round((0.1 + (i / 14) * 0.8 + round(rnd() * 0.05, 2)) * H),
        i && chance(0.05) ? 0.1 : depth,
      ]);
      const front = screen.map((c, i) => [c, i]).filter(([c]) => c[2] > 0.15);
      const seen = front.filter(([, i]) => !HIDDEN[hidden].includes(i)).map(([c]) => c);
      const xs = seen.map((c) => c[0] / W);
      const ys = seen.map((c) => c[1] / H);
      const all = front.map(([c]) => c[0] / W);
      const turnDeg = pick([3, 24, 40, 64, 70, 100, 120, 150, 170]) + 0.5;
      const looks = pick(['left', 'right']);
      const head = { neckDeg: pick([0, 10, 35, -50]) + 0.5, awayDeg: pick([5, 40, 90, 160, -45]) + 0.5, elevationDeg: pick([10, 45, 80]) };
      const sx = Math.round((mid - 0.08) * W);
      const spot = { name, p: { x, z, y: 0, h: heightM, t: 0 }, z: depth, x: sx, y: 0.1 * H, w: Math.round(0.16 * W), h: 0.8 * H, B: true, screen, head, hidden, floor, lifts: chance(0.3), pose: pick(POSE_WORDS), turnDeg, looks };
      stand[name] = round(depth + rnd() - 0.5, 2);
      q.push(spot);
      people.push({
        id: name,
        heightM,
        centreX: (spot.x + spot.w / 2) / W,
        depthM: depth,
        floor: [x, z],
        standDepthM: stand[name],
        turnDeg,
        looks,
        liftsClothes: spot.lifts,
        hidden,
        onFloor: hidden === 'none' && floor,
        seen: { middleX: xs.reduce((a, b) => a + b, 0) / xs.length, topY: Math.min(...ys), bottomY: Math.max(...ys) },
        span: [Math.min(...all), Math.max(...all)],
        pose: spot.pose,
        head,
      });
    }
    const thingFacts = [];
    const hands = {};
    for (const [k, name] of things.entries()) {
      const asset = film.assets.find((a) => a.n === name);
      const tiny = chance(0.4);
      const heightM = tiny ? pick([0.004, 0.08]) : asset.wide ?? 0.45;
      const at = { x: 10 + k, z: 10, y: 0 };
      const holder = tiny && q.length && chance(0.5) ? pick(q) : null;
      if (holder) (hands[holder.name] ??= []).push([at.x, heightM / 2, at.z]);
      const size = tiny ? 20 : 120;
      const spot = { name, p: { ...at, h: heightM, t: 0 }, z: round(2 + rnd() * 3, 2), x: int(W - size), y: int(H - size), w: size, h: size, B: false, tiny };
      q.push(spot);
      thingFacts.push({ id: name, heightM, centreX: (spot.x + spot.w / 2) / W, centreY: (spot.y + spot.h / 2) / H, tiny, ...(holder && { heldBy: holder.name }) });
    }
    /* far to near, as the old cast and the new facts list them */
    q.sort((a, b) => b.z - a.z);
    people.sort((a, b) => b.depthM - a.depthM);
    const depthOf = (name) => q.find((s) => s.name === name).z;
    thingFacts.sort((a, b) => depthOf(b.id) - depthOf(a.id));
    const around = chance(0.4) ? Object.fromEntries(who.filter(() => chance(0.7)).map((n) => [n, 'on the sofa'])) : undefined;
    const joints = people.map((p) => ({ to: [[p.seen.middleX, 0]], from: [[0, 0]], hide: [] }));
    const place = moved ? '@plate' : film.assets.find((a) => a.t === 'Background').i;
    return { W, H, q, stand, hands, around, facts: { place, people, things: thingFacts, ...(around && { around }), joints } };
  }

  /* Puts that reading into the old app, in place of everything that draws or measures. */
  const SCENE = `(() => {
    const s = __args.scene, f = fi(__args.id), S = s.facts, HIDDEN = __args.HIDDEN, moved = __args.moved;
    const mine = refs('frame', f.id);
    const q = s.q.map((x) => ({ ...x, a: mine.find((a) => a.n === x.name) }));
    castOf = () => ({ S: q, P: q.filter((x) => x.B), big: q.filter((x) => !x.B && !x.tiny), small: q.filter((x) => !x.B && x.tiny) });
    const by = new Map(q.map((x) => [x.p, x]));
    seenAs = (f, p) => { const x = by.get(p), n = x.turnDeg; return { k: n < 55 ? 0 : n < 115 ? 1 : 2, left: x.looks === 'left', n }; };
    handPosed = (f, p) => by.get(p).pose;
    lifted = (p) => by.get(p).lifts;
    hiddenBy = (f, x) => new Set(HIDDEN[x.hidden]);
    jointsOf = (p) => {
      const x = by.get(p), base = Math.atan2(0 - p.x, 10 - p.z), a = base - x.head.awayDeg * Math.PI / 180;
      const J = x.screen.map((c, i) => { const v = i === 1 ? [p.x, 1.5, p.z] : i === 0 ? [p.x + 0.1 * Math.sin(a), 1.5, p.z + 0.1 * Math.cos(a)] : [100 + i, i === 10 || i === 13 ? (x.floor ? 0 : 1) : 1, 100]; v.s = c; return v; });
      (s.hands[x.name] || []).forEach((h, k) => { const v = [...h]; v.s = J[4 + 3 * k].s; J[4 + 3 * k] = v; });
      J.head = { az: x.head.neckDeg, el: x.head.elevationDeg };
      return J;
    };
    toPlace = () => (v) => v;
    headOf = (J) => J.head;
    lensOf = () => ({ e: [0, 1, 10], k: 1, px: (v) => v.s || [0, 0, s.stand[q.find((x) => x.p.x === v[0] && x.p.z === v[2]).name]] });
    skeletonOf = () => JSON.parse(JSON.stringify(S.joints));
    atHome = () => !moved;
    f.stage.who = Object.fromEntries(q.map((x) => [x.a.n, x.p]));
    if (s.around) f.stage.spots = { k: 'k', w: s.around };
    if (moved) f.stage.plate = { k: 'p', i: '@plate' };
  })()`;

  const place = { films: [], cases: [] };
  for (let k = 0; k < 24; k++) {
    const film = placeFilm(k);
    place.films.push(film);
    for (const f of film.frames.slice(1)) {
      const models = pick(PM_SETS);
      const moved = chance(0.15);
      const s = scene(film, f, moved);
      const ctx = open(structuredClone(film), models);
      const offered = callIn(ctx, `(() => { const f = fi(__args.id); return { posed: dollPms(f), h3: h3Poses(f), inPlace: !!(stageBg(f) && staged(f)), characters: standers(f).filter((x) => x.t == 'Character').length, figures: standers(f).some((x) => x.t == 'Character') } })()`, { id: f.id });
      callIn(ctx, SCENE, { scene: s, id: f.id, moved, HIDDEN });
      const text = callIn(ctx, `(() => { const f = fi(__args.id), L = castOf(f); const t = L.S.length ? frameText(f, L) : stageText(f); return { text: t.text, names: t.im.map((x) => x.n) } })()`, { id: f.id });
      const signed = callIn(ctx, `(() => { const f = fi(__args.id); return { sig: picSig(f), who: JSON.parse(JSON.stringify(Object.fromEntries(Object.entries(f.stage.who).map(([n, { x, y, z, t, h }]) => [n, { x, y, z, t, h }])))) }; })()`, { id: f.id });
      const run = `(async () => { const f = fi(__args.id), g = await stagePic(f, { fmt: film.format, mp: frameMp(), seed: seedNow() }); __sent.push(JSON.parse(JSON.stringify(g ?? null))); })()`;
      place.cases.push({ film: k, frame: f.id, models, facts: s.facts, offered, ...text, ...signed, run: callIn(ctx, run, { id: f.id }), ctx });
    }
  }

  /* ---------- the empty place from a moved camera ---------- */

  const plates = [];
  for (const format of ['16:9', '1:1', '9:16']) {
    const film = placeFilm(1);
    film.film.format = format;
    const ctx = open(film, PM_SETS[0]);
    const run = callIn(ctx, `paintPlate(fi(2), { fmt: film.format, mp: 1.5, seed: 33 })`);
    plates.push({ format, place: film.assets.find((a) => a.t === 'Background').i, run, ctx });
  }

  /* ---------- frames painted over a blocked room ---------- */

  const blocked = { films: [], cases: [] };
  for (let k = 0; k < 30; k++) {
    const film = randomFilm(100 + k);
    blocked.films.push(film);
    for (const f of film.frames.slice(0, 2)) {
      f.geo = chance(0.5) ? { blocks: [['window']] } : { blocks: [] };
      const figure = (n) => { const a = rnd() * 6.3, top = round(1 + rnd(), 2); return { n, j: Array.from({ length: 6 }, (_, i) => (i === 2 ? [-Math.cos(a), 1.4, Math.sin(a)] : i === 5 ? [Math.cos(a), 1.4, -Math.sin(a)] : [0, i ? top : 0, 0])) }; };
      const chars = film.assets.filter((a) => a.t === 'Character').map((a) => a.n);
      if (chance(0.6)) f.figs = [...chars.filter(() => chance(0.6)), ...(chance(0.4) ? ['Mother', 'Small boy'] : [])].map(figure);
    }
    const ctx = open(structuredClone(film), PM_SETS[3]);
    for (const f of film.frames.slice(0, 2)) {
      const got = callIn(
        ctx,
        `(() => { const f = fi(__args.id), q = picReq(f), L = figList(f), hold = { fmt: film.format, mp: frameMp(), seed: seedNow() };
           return { text: q.text, sig: picSig(f), names: q.im.map((x) => x.n), figures: Array.isArray(L) ? L.map((x) => x.n) : [], otherBlocks: f.geo.blocks.length > 0,
             body: { images: q.im.map((x) => x.i), ...sizeOf(hold), model: pmOf(), seed: hold.seed, faces: picFaces(f) } } })()`,
        { id: f.id },
      );
      blocked.cases.push({ film: k, frame: f.id, ...got });
    }
  }

  /* ---------- new assets, views and face sheets ---------- */

  const ASSET_STUBS = `
    fileC = async (c) => c.pics.map((p) => p.i);
    roomShot = async (c) => ({ file: '@plan', seen: c.__seen });
    dollPic = async (c) => ({ i: '@pose', rows: c.__studio?.rows ?? 1 });
    studio = (c) => { const h = tallMe(c); c.eye = { me: {}, stage: { who: { [ME]: { x: 0, z: 0, y: 0, t: 0, h, ps: 'stand' } } } }; };
    meOn = (c) => !!c.eye?.me;
    eyeMoved = (c) => !!c.__moved;
    seenAs = (f, p) => ({ k: 0, left: !!p.left, n: p.turn || 0 });
  `;
  const assets = { films: [], cases: [] };
  for (let k = 0; k < 22; k++) {
    const film = randomFilm(200 + k);
    if (chance(0.3)) film.film.mp = pick([1.5, 2]);
    if (chance(0.3)) film.film.art.style = 'Loose ink drawing';
    for (const extra of [randomAsset('Character', 'Vera'), randomAsset('Prop', `Box${k}`)]) film.assets.push(extra);
    assets.films.push(film);
    const list = film.assets.filter((a) => ['Character', 'Prop', 'Background'].includes(a.t));
    for (let n = 0; n < 8; n++) {
      const a = pick(list);
      const view = chance(0.45);
      const c = randomForm(a, chance(0.6));
      c.seed = 5;
      if (chance(0.3)) c.pm = pick(['qwen', 'klein', 'pimage']);
      if (chance(0.3)) c.mp = pick([1, 1.5]);
      /* the old app had no Lifelike for places */
      if (chance(0.3) && a.t !== 'Background') c.real = chance(0.5);
      if (chance(0.15)) c.remake = true;
      if (view) Object.assign(c, { view: a.n, at: 0, multi: pick(['', '', 'face', 'body']), vn: pick(['', 'Sitting', 'The back']), say: pick(['', 'Sitting on a plain stool, the whole body is seen', 'Looking over the shoulder', 'The whole body seen from behind']) });
      else if (a.t === 'Character') c.multi = pick([undefined, '', '']);
      if (c.multi === undefined) delete c.multi;
      const extra = {};
      /* a studio the user posed; a single new person gets one without asking */
      const posed = a.t === 'Character' && chance(0.45);
      if (posed) {
        extra.studio = { turnDeg: pick([0, 40, 90, 140, 175]), looks: pick(['left', 'right']), heightM: pick([1.1, 1.7]), sits: chance(0.3), rows: pick([1, 2]) };
      }
      if (a.t === 'Background' && !view && chance(0.4)) {
        c.pics = [{ i: 'plan/floor.png', use: '', as: 'plan' }, ...c.pics.map((p) => ({ ...p, as: pick(['', 'look']) }))];
        extra.furniture = Array.from({ length: int(4) }, () => ({ name: pick(['Sofa', 'Table', '  ']), x: round(rnd(), 2), share: pick([0, 0.001, 0.2]), distance: 1 + int(100) }));
      }
      if (a.t === 'Background' && chance(0.3) && !extra.furniture) extra.moved = { place: a.i, made: chance(0.5) };
      const ctx = open(structuredClone(film), PM_SETS[chance(0.8) ? 3 : 0]);
      callIn(ctx, ASSET_STUBS + 'dlg.open = true;');
      const more = extra.moved ? callIn(ctx, '!!eyeMore({ ...__args.c, sheet: __args.made })', { c, made: extra.moved.made ? 'x' : '' }) : undefined;
      if (extra.moved) extra.moved.more = more;
      const run = callIn(
        ctx,
        `(async () => { const c = structuredClone(__args.c), e = __args.extra; C = c;
           if (e.studio) { const s = e.studio; c.__studio = s; c.eye = { me: {}, stage: { who: { [ME]: { h: s.heightM, turn: s.turnDeg, left: s.looks === 'left', ps: s.sits ? 'sit' : 'stand' } } } }; }
           if (e.furniture) { c.room = { x: 0, y: 0, boxes: e.furniture.map((b) => ({ n: b.name, r: [b.distance, 0, b.distance, 0] })) }; c.__seen = e.furniture.map((b) => ({ x: b.x, n: b.share })); }
           if (e.moved) { c.__moved = 1; c.sheet = e.moved.made ? 'x' : ''; c.eye = { place: { i: e.moved.place }, cam: {} }; pics[e.moved.place] = 1; }
           await makePicture(c, { kind: 'sheet' }); })()`,
        { c, extra },
      );
      assets.cases.push({ film: k, asset: a.n, c, extra, run, ctx });
    }
  }

  /* ---------- make all views again ---------- */

  const remakes = { films: [], cases: [] };
  for (let k = 0; k < 8; k++) {
    const film = randomFilm(300 + k);
    const a = k % 3 === 1 ? randomAsset('Prop', `Chest${k}`) : randomAsset('Character', 'Vera');
    a.look = 'A new description';
    const made = (extra) => ({ seed: 11 + k, pm: pick(['qwen', 'klein']), ...(chance(0.5) && { mp: 1.5 }), ...(chance(0.6) && { real: chance(0.7) }), pics: [{ i: 'photo/one.png', use: '' }], ...extra });
    a.made = made(a.t === 'Prop' ? { sheet: 1, forms: 'open' } : {});
    a.vs =
      a.t === 'Prop'
        ? [{ i: 'v/side.png', n: 'From the side' }, { i: 'v/mine.png', n: 'Lid open', made: made({ pics: [{ i: a.i, use: '' }] }) }]
        : [
            { i: 'v/faces.png', n: 'Face close-ups', multi: 'face', made: made({ pics: [{ i: a.i, use: '' }, { i: 'photo/two.png', use: 'the clothes' }] }) },
            { i: 'v/back.png', n: 'The back' },
            { i: 'v/kneel.png', n: 'Kneeling', say: 'Kneeling on the floor', made: made({ pics: [{ i: a.i, use: '' }] }) },
            { i: 'v/photo.png', n: 'A photo' },
          ];
    film.assets.push(a);
    remakes.films.push(film);
    const old = structuredClone(film);
    old.assets.at(-1).look = 'An old description';
    const ctx = open(old, PM_SETS[3]);
    callIn(ctx, ASSET_STUBS + `dlg.open = false; rename = setTall = refChanged = remember = draw = save = view = setVersion = toast = moveViews = () => {}; newSeed = () => 5; versionOf = () => ({});`);
    const run = callIn(
      ctx,
      `(async () => { const a = assets.find((x) => x.n == __args.n); VW = { k: a.n, n: 0, d: { n: a.n, how: a.how || '', cm: a.tall ? Math.round(a.tall * 100) : '', w: a.wide ? Math.round(a.wide * 1000) / 10 : '', kg: a.kg || '', look: __args.look } }; await keepShared(); })()`,
      { n: a.n, look: a.look },
    );
    remakes.cases.push({ film: k, asset: a.n, run, ctx });
  }

  /* everything above that is asynchronous ends here */
  return async () => {
    const all = [...place.cases, ...plates, ...assets.cases, ...remakes.cases];
    for (const [n, c] of all.entries()) {
      let done = false;
      c.run.then(() => (done = true), () => (done = true));
      for (let i = 0; i < 200 && !done; i++) await new Promise((r) => setImmediate(r));
      if (!done) throw new Error(`case ${n} never ended: sent ${callIn(c.ctx, '__sent.length')} ${JSON.stringify(c.extra)} ${JSON.stringify(c.c ?? c.facts ?? c.asset).slice(0, 300)}`);
      await c.run;
      const sent = callIn(c.ctx, 'JSON.parse(JSON.stringify(__sent))');
      delete c.run;
      delete c.ctx;
      /* stagePic returns the body it got from the stub, which is pushed once more */
      if (c.facts) c.body = sent[0];
      else if (c.format) c.body = sent[0];
      else c.bodies = sent;
      if (!sent.length) throw new Error(`nothing was sent: ${JSON.stringify(c).slice(0, 200)}`);
    }
    return { place, plates, blocked, assets, remakes };
  };
}
