import {
  clipsOf, clipSpec, IMAGES_MAX, PROMPT_MAX, rendered, sentOf, SOUNDS_MAX, tooLong, type Clip, type ClipProject,
} from '../../lib/prompts/clip';
import type { Project } from '../../model';
import { outdatedFrames } from '../../state';
import { clipView } from '../clip/state';

export type Tone = 'ok' | 'old' | '';

const limits = new WeakMap<object, { deps: unknown[]; word: string }>();

function overLimit(p: ClipProject, clip: Clip): string {
  const deps = [p.assets, p.film, p.scenes, p.trans, ...clip];
  const kept = limits.get(clip[0]!);
  if (kept && kept.deps.length === deps.length && kept.deps.every((d, i) => d === deps[i])) return kept.word;
  let word = '';
  if (tooLong(clip)) word = 'Longer than 15 s';
  else {
    try {
      const sent = sentOf(p, clip, false);
      if (sent.img.length > IMAGES_MAX || sent.snd.length > SOUNDS_MAX) word = 'Too many references';
      else if (clipSpec(p, clip, { quality: p.film.q }).prompt.length > PROMPT_MAX) word = 'Prompt too long';
    } catch {
    }
  }
  limits.set(clip[0]!, { deps, word });
  return word;
}

interface Status {
  word: string;
  start: number; // the first frame of its clip
}
const all = new WeakMap<Project, Map<number, Status>>();

function statusMap(p: Project): Map<number, Status> {
  let map = all.get(p);
  if (map) return map;
  all.set(p, (map = new Map()));
  const view = clipView(p);
  const old = outdatedFrames(p);
  const renders = Object.keys(view.film.renders).length > 0;
  for (const clip of clipsOf(view)) {
    const bad = overLimit(view, clip);
    let done = false;
    try {
      done = renders && !!rendered(view, clip);
    } catch {
      done = false;
    }
    for (const f of clip) {
      const word = bad ? `|${bad}` : old.has(f.id) ? 'old|Picture out of date' : done ? 'ok|Rendered' : '|Not rendered';
      map.set(f.id, { word, start: clip[0]!.id });
    }
  }
  return map;
}

export function statusOf(p: Project, frame: number): string {
  return statusMap(p).get(frame)?.word ?? '|Not rendered';
}

export const clipStart = (p: Project, frame: number): number => statusMap(p).get(frame)?.start ?? frame;
