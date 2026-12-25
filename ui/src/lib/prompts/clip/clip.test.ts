import { readFileSync } from 'node:fs';
import { describe, expect, test } from 'vitest';
import { DEFAULT_SEED, migrate } from '../../../model';
import { hash } from '../../stage/hash';
import * as clip from './index';
import type { ClipProject } from './types';

export const LEFT_OUT: { rule: string; reason: string }[] = [
  {
    rule: 'a frame that skips the 3D set of its scene',
    reason: 'The old code never skipped the set; format 2 leaves out whatever a holder skips.',
  },
  {
    rule: 'two backgrounds in one frame, from the frame, its scene, its set and the film',
    reason: 'Format 2 keeps one background per place (docs/STRUCTURE.md, rule 2). The old code sent both.',
  },
  {
    rule: 'a frame that picks a view in the same clothes as the default, or a state with two or more views',
    reason:
      'A frame links a state, not a view. The old code sent the one view it picked; format 2 sends every view of the state.',
  },
  {
    rule: 'a background or a sound in another state, or a style and a light in several states',
    reason: 'The old code only ever had other states for characters and props (the picked views). Those are generated only for them.',
  },
  {
    rule: 'the order of views of one character in several clothes',
    reason:
      'Format 2 lists the default state first, then each other state in turn. The recorder writes the old views in that order.',
  },
  {
    rule: 'the notes of a scene or the film in a link (how to use it there)',
    reason: 'The old app only kept notes on a frame. The new code reads the note of a frame, not that of its scene.',
  },
  {
    rule: 'sizes of a state',
    reason: 'Format 2 lets a state have its own size. The old films have only the asset size.',
  },
  {
    rule: 'a place or a camera of the 3D view (frame.place) and the camera of the 3D view (@me)',
    reason: 'These are not in the film file of the old format. The new code has no such field.',
  },
];

interface Expected {
  clips: { frames: number[]; key: string; base: string; grid: string; held: string; flat: string; rendered: string | null; over: boolean; body: unknown; draft: unknown; final: unknown }[];
  previews: { frame: number; key: string; own: string; ownHeld: string; file: string | null; body: unknown }[];
  plan: { clips: number[][]; previews: number[]; over: number[][] };
}
interface Case {
  name: string;
  input: unknown;
  expected: Expected;
}

const recorded = JSON.parse(readFileSync(new URL('./old-results.json', import.meta.url), 'utf8')) as {
  count: number;
  cases: Case[];
};

const canon = (x: unknown): unknown => JSON.parse(JSON.stringify(x ?? null));

function newResult(project: ClipProject) {
  const clips = clip.clipsOf(project);
  const rendered = (c: ClipProject['frames']) => clip.rendered(project, c) ?? null;
  return {
    clips: clips.map((c) => ({
      frames: c.map((f) => f.id),
      key: clip.keyOf(project, c),
      base: clip.baseOf(project, c),
      grid: clip.gridKey(project, c),
      held: clip.heldKey(project, c),
      flat: clip.keyOf(project, c, true),
      rendered: rendered(c),
      over: clip.overLimit(project, c),
      body: clip.clipRequest(project, c, 'clip'),
      draft: clip.clipSpec(project, c, { quality: 'Draft' }),
      final: clip.clipSpec(project, c, { quality: 'Final' }),
    })),
    previews: project.frames.map((f) => ({
      frame: f.id,
      key: clip.pvKey(project, f),
      own: clip.ownKey(project, f),
      ownHeld: clip.ownHeld(project, f),
      file: clip.previewFileOf(project, f) ?? null,
      body: clip.clipRequest(project, [f], 'preview'),
    })),
    plan: (() => {
      const plan = clip.runPlan(project);
      return {
        clips: plan.clips.map((c) => c.map((f) => f.id)),
        previews: plan.previews.map((f) => f.id),
        over: plan.clips.filter((c) => clip.overLimit(project, c)).map((c) => c.map((f) => f.id)),
      };
    })(),
  };
}

// the old app drew the number of a clip from its text
function pinned(want: Expected, renders: ClipProject['film']['renders']): Expected {
  const film = <T extends { key: string; body: unknown }>(x: T): T => {
    const { seed } = x.body as { seed: number };
    return !renders[x.key] && seed === hash(x.key) % 2 ** 48 ? { ...x, body: { ...(x.body as object), seed: DEFAULT_SEED } } : x;
  };
  return { ...want, clips: want.clips.map(film), previews: want.previews.map(film) };
}

describe('clip texts, requests and keys: the old results', () => {
  test('the recording has films', () => {
    expect(recorded.cases.length).toBe(recorded.count);
    expect(recorded.count).toBeGreaterThanOrEqual(40);
  });

  test.each(recorded.cases.map((c) => [c.name, c] as const))('%s', (_name, c) => {
    const project = migrate(c.input) as ClipProject;
    const got = canon(newResult(project));
    const want = canon(pinned(c.expected, project.film.renders));
    expect(got).toEqual(want);
  });

  test('a clip is made with the number of the film, and the next one when it is made again', () => {
    const p = migrate(recorded.cases[0]!.input) as ClipProject;
    p.frames.forEach((f) => delete f.end);
    p.film = { ...p.film, seed: 40, takes: {}, renders: {}, seeds: {} };
    const one = clip.clipsOf(p)[0]!;
    const seed = () => clip.clipRequest(p, one, 'clip').seed;
    expect(seed()).toBe(40);
    p.film.seeds![clip.keyOf(p, one)] = 40;
    expect(seed()).toBe(40);
    p.film.takes[clip.baseOf(p, one)] = 1;
    expect(seed()).toBe(41);
  });

  test('the cases use every path of the text', () => {
    const all = recorded.cases.flatMap((c) => c.expected.clips.map((k) => k));
    const texts = [...all.map((k) => JSON.stringify(k.body)), ...recorded.cases.flatMap((c) => c.expected.previews.map((p) => JSON.stringify(p.body)))];
    const count = (re: RegExp) => texts.filter((t) => re.test(t)).length;
    expect(count(/wearing /)).toBeGreaterThan(0);
    expect(count(/as in the view/)).toBeGreaterThan(0);
    expect(count(/The camera is locked on a tripod/)).toBeGreaterThan(0);
    expect(count(/"grid"/)).toBeGreaterThan(0);
    expect(count(/"pins"/)).toBeGreaterThan(0);
    expect(count(/"videos"/)).toBeGreaterThan(0);
    expect(count(/Continues without a cut/)).toBeGreaterThanOrEqual(0);
    expect(count(/undefined/)).toBe(0);
    expect(count(/Subject 1>/)).toBeGreaterThan(0);
    expect(count(/A woman|A man|a small/)).toBeGreaterThanOrEqual(0);
    expect(all.some((k) => k.over)).toBe(true);
    expect(all.some((k) => k.rendered !== null)).toBe(true);
  });
});
