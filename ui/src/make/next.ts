import {
  baseOf,
  facesOf,
  heldKey,
  previewFileOf,
  pvKey,
  rendered,
  secondsOf,
  seedOf,
  tooLong,
} from '../lib/prompts/clip';
import { hash } from '../lib/stage/hash';
import { formatOf, resolve, type Frame, type Project } from '../model';
import { addPicture } from '../state/edits';
import type { StageData, StageFrame } from '../stage/scene';
import { asClips, frameAndClip } from './clips';
import type { MoreDeps } from './more';

const GO = 'Continues without a cut';

interface Next {
  raw: string;
  i: string;
  L: { i: string; pm?: string }[];
  sheet?: boolean;
  fmt?: string;
  seed?: number;
  pt?: number;
}
interface End {
  i: string;
  seed?: number;
  pt?: number;
  raw?: string;
  to?: number;
}

const RESTORE =
  'Restore <image1> as a sharp, finished picture. Keep everything exactly where it is: the same camera and framing, the same place, the same light and colours, the same art style, and every person in the same position, size, pose, gaze and expression. Remove blur, noise, smearing and compression marks, and repair unclear faces, hands and edges. Add nothing new.';

/** The clip starts on the picture of the frame, so the new frame has the camera of that picture, and everybody in the same place. */
function sceneAfter(f: StageFrame, img: string): Partial<StageFrame> {
  const cam = structuredClone(f.at?.img === f.img ? f.at?.cam : f.cam);
  const at = cam && { img, cam: { ...cam } };
  if (!f.stage?.n) return { cam, at };
  const who: StageData['who'] = {};
  for (const [id, { hand: _hand, ...figure }] of Object.entries(f.stage.who)) who[id] = structuredClone({ ...figure, said: 1 });
  return { cam, at, stage: { n: f.stage.n, who, out: f.stage.out, sel: '', follow: 1 } };
}

function sheets(p: Project, frame: number) {
  return resolve(p, { level: 'frame', id: frame })
    .filter((r) => r.asset.t === 'Character' && r.views[0]?.i)
    .map((r) => ({ name: r.asset.n, one: r.views[0]!.multi === '', file: r.views[0]!.i }));
}

export function createNext(deps: MoreDeps) {
  const { film, store, jobs, api, media, toast } = deps;
  const open = () => ({ id: store.get().id!, project: store.get().project });
  const frameAt = (p: Project, id: number) => p.frames.find((f) => f.id === id) as (Frame & { next?: Next; end?: End }) | undefined;

  function source(project: Project, frame: number) {
    const p = asClips(project);
    const { f, clip } = frameAndClip(p, frame);
    const own = previewFileOf(p, f);
    const full = clip.at(-1) === f ? rendered(p, clip) : undefined;
    if (own) return { p, f, clip: [f], file: own, seconds: f.dur, key: pvKey(p, f) };
    if (full) return { p, f, clip, file: full, seconds: secondsOf(clip), key: heldKey(p, clip) };
    return undefined;
  }

  async function lastPicture(from: NonNullable<ReturnType<typeof source>>) {
    const { id } = open();
    const blob = await media.frameAt(api.fileUrl(id, from.file), from.seconds);
    return api.upload(id, 'camera', blob, `last-${hash(from.key + from.file)}.png`, true);
  }

  async function tryLast(frame: number) {
    const { id, project } = open();
    const x = frameAt(project, frame)?.next;
    if (!x || jobs.list().some((j) => j.kind === 'last' && j.f === frame)) return;
    const who = x.sheet ? sheets(project, frame) : [];
    const lines = who.map(
      (a, i) => `${a.name} is the person in the ${a.one ? 'picture' : 'character sheet'} <image${i + 2}>: use it only to repair the face, hair and clothes, not for the pose.`,
    );
    const [width, height] = formatOf(x.fmt).size;
    const model = (project.film.pm as string | undefined) ?? 'qwen';
    const body = {
      prompt: [RESTORE, ...lines, 'One single full-frame picture.'].join(' '),
      images: [x.raw, ...who.map((a) => a.file)],
      width,
      height,
      model,
      seed: Math.floor(Math.random() * 2 ** 48),
    };
    await jobs.start({ kind: 'last', f: frame, raw: x.raw, pm: model }, () => api.pictureGraph(id, body));
  }

  async function continueClip(frame: number) {
    const { project } = open();
    const at = frameAt(project, frame);
    const from = source(project, frame);
    if (!at || !from || at.end || at.next || (project.trans as Record<number, unknown> | undefined)?.[frame]) return;
    const raw = await lastPicture(from);
    const { p, f, clip, key } = from;
    const seed = seedOf(p, clip, key, key[0] === 'p' ? `p${f.id}` : baseOf(p, clip));
    const next: Next = { raw, L: [], i: raw, sheet: false, fmt: p.film.format, seed, pt: p.film.takes[`p${f.id}`] ?? 0 };
    film.editFrame(frame, { next });
    await tryLast(frame);
  }

  async function changeEnd(frame: number) {
    const { project } = open();
    const at = frameAt(project, frame);
    const e = at?.end;
    if (!e || at.next) return;
    let raw = e.raw;
    if (!raw) {
      const without = { ...project, frames: project.frames.map((x) => (x.id === frame ? { ...x, end: undefined } : x)) };
      const from = source(without, frame);
      if (!from) throw new Error('The clip this picture came from is gone. Remove the end picture and continue from the clip again.');
      raw = await lastPicture(from);
    }
    film.editFrame(frame, { next: { raw, L: [{ i: e.i }], i: e.i, sheet: false, fmt: project.film.format as string, seed: e.seed, pt: e.pt } });
  }

  function ended(p: Project, frame: number, x: Next, newId: number): Project {
    const at = p.frames.findIndex((f) => f.id === frame);
    const f = p.frames[at]!;
    const d = (f.d ?? {}) as Record<string, Record<string, unknown> | undefined>;
    const { move: _move, ...photo } = d.photo ?? {};
    const { fx: _fx, ...sound } = d.sound ?? {};
    const added: Frame = {
      id: newId,
      sc: f.sc,
      links: structuredClone(f.links ?? []),
      ...sceneAfter(f as StageFrame, x.i),
      d: structuredClone({ ...d, photo, sound }),
      img: null,
      dur: 3,
      script: '',
      action: '',
      says: '',
      marks: [],
      old: false,
      done: false,
    };
    const trans = { ...(p.trans as Record<number, unknown> | undefined) };
    if (trans[frame]) trans[newId] = trans[frame];
    trans[frame] = { text: GO, len: 1 };
    const end = { i: x.i, seed: x.seed, pt: x.pt, raw: x.raw, to: newId };
    const frames = [...p.frames];
    frames[at] = { ...f, end, next: undefined };
    frames.splice(at + 1, 0, added);
    let out: Project = addPicture({ ...p, frames, trans }, newId, { file: x.i, fmt: x.fmt });
    if (tooLong(frameAndClip(asClips(out), frame).clip)) {
      const { [frame]: _cut, ...rest } = trans;
      out = { ...out, trans: rest };
    }
    return out;
  }

  async function look(frame: number, img: string) {
    const { id, project } = open();
    const p = asClips(project);
    // named in words: with their pictures beside it, the model is less exact about where they are
    const people = facesOf(p, [frameAndClip(p, frame).f]).map((a) => [a.name, a.what]);
    await jobs.start({ kind: 'look', f: frame, img, auto: true }, () => api.extractGraph(id, { image: img, known: [], people, seed: 0 }));
  }

  async function nextUse(frame: number) {
    const { project } = open();
    const f = frameAt(project, frame);
    const x = f?.next;
    if (!f || !x) return;
    const at = project.frames.indexOf(f) + 1;
    if (f.end) {
      const e = f.end;
      const to = frameAt(project, e.to!) as (Frame & { img?: string }) | undefined;
      const shared = !!to && to.img === e.i;
      const { step } = film.change('Change end picture', (p) => {
        const frames = p.frames.map((g) => (g.id === frame ? { ...g, end: { ...e, i: x.i, raw: x.raw }, next: undefined } : g));
        return shared ? addPicture({ ...p, frames }, to.id, { file: x.i, fmt: x.fmt }) : { ...p, frames };
      });
      const n = shared ? project.frames.indexOf(to) + 1 : 0;
      toast({
        text: shared ? `Frames ${at} and ${n} now share the new picture.` : `Frame ${at} now ends on the new picture.`,
        undo: () => film.undoStep(step),
      });
      if (shared) await look(to.id, x.i);
      return;
    }
    const newId = Math.max(0, ...project.frames.map((g) => g.id)) + 1;
    const { step } = film.change('Continue in a new frame', (p) => ended(p, frame, x, newId));
    const joined = !!(store.get().project.trans as Record<number, unknown>)[frame];
    toast({
      text: `Frame ${at + 1} ${joined ? `goes on from frame ${at} without a cut.` : `starts where frame ${at} ends, with a cut: together they are longer than 15 seconds.`} Preview frame ${at} again to end on the new picture.`,
      undo: () => film.undoStep(step),
    });
    deps.go(newId, frame);
    await look(newId, x.i);
  }

  return { continueClip, changeEnd, nextTry: tryLast, nextUse };
}
