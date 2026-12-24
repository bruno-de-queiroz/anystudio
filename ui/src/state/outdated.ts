import type { Frame, Holder, Project } from '../model';
import { mainPicture, resolvedAt } from './selectors';

function fromAssets(p: Project, id: number): string {
  return JSON.stringify(
    resolvedAt(p, { level: 'frame', id })
      .filter((r) => r.asset.t !== 'Sound')
      .map((r) => [r.asset.id, r.asset.t, r.look, r.wear, r.how, r.tall, r.wide, r.kg,
        r.views.map((v) => [v.i, v.n, v.say, v.multi])]),
  );
}

type Notes = Record<string, unknown> | undefined;

const holders = (p: Project, f: Frame): (Holder | undefined)[] => [f, p.scenes.find((s) => s.id === f.sc), p.film];

function fromNotes(p: Project, f: Frame): string {
  const [frame, scene, film] = holders(p, f);
  const notes = [frame, scene].map((h) => h?.d as Notes);
  return JSON.stringify([f.cam, film?.format, film?.art, film?.photo, ...notes.map((d) => [d?.art, d?.photo])]);
}

const READ = ['links', 'skip', 'how', 'd', 'art', 'photo', 'format'];

/** True when nothing that is read below was touched, so that typing costs no work. */
function untouched(a: Project, f: Frame, b: Project, g: Frame): boolean {
  if (a.assets !== b.assets || f.sc !== g.sc || f.cam !== g.cam) return false;
  const before = holders(a, f);
  return holders(b, g).every((h, i) => h === before[i] || READ.every((k) => h?.[k] === before[i]?.[k]));
}

type Shown = Record<string, Record<string, string>>;

/** Notes the asset pictures that the frame's picture was made with, for every asset that shows another one now. */
function remember(a: Project, b: Project, frame: Frame, img: string): Shown {
  const all = { ...(frame.with as Shown | undefined) };
  const now = new Map(resolvedAt(b, { level: 'frame', id: frame.id }).map((r) => [r.asset.id, mainPicture(b, r)]));
  for (const r of resolvedAt(a, { level: 'frame', id: frame.id })) {
    const [was, is] = [mainPicture(a, r), now.get(r.asset.id)];
    if (r.asset.t !== 'Sound' && was && is && was !== is && !all[img]?.[r.asset.id]) all[img] = { ...all[img], [r.asset.id]: was };
  }
  return all;
}

export interface Marked {
  project: Project;
  outdated: number[];
}

export function markOutdated(before: Project, after: Project): Marked {
  const outdated: number[] = [];
  if (before === after) return { project: after, outdated };
  const earlier = new Map(before.frames.map((f) => [f.id, f]));
  const frames = after.frames.map((frame) => {
    const old = earlier.get(frame.id);
    const img = frame.img as string | undefined;
    if (!old || !img || old.img !== img || untouched(before, old, after, frame)) return frame;
    const assets = fromAssets(before, old.id) !== fromAssets(after, frame.id);
    if (!assets && fromNotes(before, old) === fromNotes(after, frame)) return frame;
    outdated.push(frame.id);
    const made = { ...(frame.made as Record<string, string> | undefined) };
    if (assets) delete made[img];
    const shown = remember(before, after, frame, img);
    return { ...frame, old: true, ...(frame.made ? { made } : {}), ...(Object.keys(shown).length ? { with: shown } : {}) };
  });
  return { project: outdated.length ? { ...after, frames } : after, outdated };
}
