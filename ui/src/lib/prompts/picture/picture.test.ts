import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { migrate } from '../../../model/migrate';
import type { Project } from '../../../model/project';
import {
  assetRequest,
  framePicture,
  frameInput,
  frameRequest,
  makeAsk,
  pictureSignature,
  viewAsk,
  viewOf,
  type ImageRef,
  type MakeInput,
} from '.';
import { sinceThen } from './since';

interface OldFrame {
  film: number;
  frame: number;
  text: string;
  names: string[];
  body: { images: ImageRef[]; width: number; height: number; model: string; seed: number; faces: unknown[] };
  sig: number;
  modes?: Record<string, { text: string; names: string[]; images: ImageRef[] }>;
}
interface OldAsset {
  film: number;
  kind: 'make' | 'view';
  c: MakeInput & { view?: string };
  ask: string;
}
interface Recorded {
  films: unknown[];
  frames: OldFrame[];
  assets: OldAsset[];
}

const recorded = JSON.parse(readFileSync(new URL('./old-results.json', import.meta.url), 'utf8')) as Recorded;
const migrated = recorded.films.map((film) => migrate(film));

function sameAsOld(images: ImageRef[], p: Project): ImageRef[] {
  return images.map((i) => {
    if (typeof i !== 'string' || !i.startsWith('@one:')) return i;
    const asset = p.assets.find((a) => a.n === i.slice(5));
    return `@one:${asset?.id ?? i.slice(5)}`;
  });
}

const frameIdOf = (p: Project, frameId: number) => p.frames.find((f) => f.id === frameId)!.id;

function filmFacts(k: number): { format: string; seed?: number; megapixels?: number } {
  const film = (recorded.films[k] as { film: { format: string; seed?: number; fmp?: number } }).film;
  return { format: film.format, seed: film.seed, megapixels: film.fmp };
}

describe('frame pictures', () => {
  const cases = recorded.frames;

  it('has recorded frames', () => {
    expect(cases.length).toBeGreaterThan(100);
  });

  it.each(cases.map((c, k) => [k, c] as const))('frame case %i keeps the old settings, and leaves out the words of the frame and its camera', (_k, c) => {
    const p = migrated[c.film]!;
    const f = frameInput(p, frameIdOf(p, c.frame));
    const req = frameRequest(f, filmFacts(c.film));
    const { images: _images, ...rest } = c.body;
    expect({ width: req.width, height: req.height, model: req.model, seed: req.seed, faces: req.faces }).toEqual(rest);
    expect(req.prompt).toBe(framePicture(f).text);
    expect(req.prompt).not.toMatch(/Camera: \d/);
    if (f.ask.trim()) expect(req.prompt).not.toContain(f.ask.trim());
    if (f.blocked) expect(req.images[0]).toBe('@view');
  });

  it('gives the same signature', () => {
    for (const c of cases) {
      const p = migrated[c.film]!;
      const sig = pictureSignature(p, frameIdOf(p, c.frame));
      expect(sig).toBe(c.sig);
    }
  });

  it('gives the same text to the signature', () => {
    for (const c of cases.filter((x) => x.modes?.main)) {
      const p = migrated[c.film]!;
      const q = framePicture(frameInput(p, frameIdOf(p, c.frame)), 'main');
      expect(q.text).toBe(c.modes!.main!.text);
      expect(q.images.map((x) => x.i)).toEqual(sameAsOld(c.modes!.main!.images, p));
    }
  });
});

describe('asset pictures', () => {
  it('has recorded asset texts', () => {
    expect(recorded.assets.length).toBeGreaterThan(200);
  });

  it.each(recorded.assets.map((c, k) => [k, c] as const))('asset text %i matches the old ask', (_k, c) => {
    const p = migrated[c.film]!;
    const form: MakeInput = { ...c.c, cm: Number(c.c.cm) || 0, w: Number(c.c.w) || 0, kg: Number(c.c.kg) || 0 };
    if (c.kind === 'make') {
      expect(makeAsk(form)).toBe(sinceThen(c.ask));
      return;
    }
    const asset = p.assets.find((a) => a.n === c.c.view)!;
    expect(viewAsk({ ...form, view: viewOf(p, asset.id) })).toBe(c.ask);
  });

  it('builds a request for every recorded asset text', () => {
    for (const c of recorded.assets.filter((x) => x.kind === 'make')) {
      const form: MakeInput = { ...c.c, cm: Number(c.c.cm) || 0, w: Number(c.c.w) || 0, kg: Number(c.c.kg) || 0 };
      const { request } = assetRequest(form, { format: '16:9' }, { seed: 5 });
      expect(request.seed).toBe(5);
    }
  });
});

export const DIFFERENCES: { what: string; why: string }[] = [
  {
    what: 'two backgrounds in one frame',
    why: 'format 2 keeps one background a frame (docs/STRUCTURE.md, rule 2); the old texts named every one',
  },
  {
    what: 'a view of a character in the clothes of its asset',
    why: 'the old views skip every view with clothes; format 2 keeps such a view in the state it belongs to',
  },
  {
    what: 'the one-person sentence counts the characters of a frame and of its references',
    why: 'format 2 has one list of links per frame; the old code counted only the characters the frame lists',
  },
  {
    what: 'a note on use kept by a scene or the film',
    why: 'format 2 keeps a note on the link that uses the asset; the old code read only the frame',
  },
  {
    what: 'a background without its own clothes field',
    why: 'the old code read its look from the made-from text; format 2 keeps the look as it is',
  },
  {
    what: 'a frame that picks another view of a character or prop',
    why: 'format 2 picks a state, not a file; a view that is not a state is not picked',
  },
  {
    what: 'the placeholder of a picture to make first',
    why: 'the old placeholder is named by the asset name; the new one by its id. The test maps the old name to the id',
  },
];

describe('known differences', () => {
  it('says why each one exists', () => {
    for (const d of DIFFERENCES) expect(d.why.length, d.what).toBeGreaterThan(20);
  });
});

describe('wardrobe in words', () => {
  it('says the clothes of a sheet with its picture, not in a list', () => {
    const c = recorded.assets.find((x) => x.kind === 'make' && x.c.t === 'Character' && x.c.wear && x.c.pics.length > 0 && x.c.pics[0]!.use.trim() === '')!;
    const text = makeAsk({ ...c.c, cm: 0, w: 0, kg: 0, wardrobe: 'words' });
    expect(text).toContain(`wearing ${c.c.wear.replace(/\.$/, '')}`);
    expect(text).not.toContain('Wardrobe:');
  });
});

describe('the paper of a prop sheet', () => {
  it('is dark for a white thing, whose outline would be lost on light paper', () => {
    const c = recorded.assets.find((x) => x.kind === 'make' && x.c.t === 'Prop')!.c;
    const paper = (n: string) => /Plain (.*?), even light/.exec(makeAsk({ ...c, n }))![1];
    expect(paper('white bookshelf')).toBe('dark grey background without any shadow on it');
    expect(paper('wooden desk')).toBe('light grey background');
    expect(makeAsk({ ...c, n: 'cream rug' })).toContain('with a plain dark grey background');
    expect(makeAsk({ ...c, n: 'Picture frame' })).toContain('upright as it hangs on a wall');
    expect(makeAsk({ ...c, n: 'iron stove', without: ['Pot'] })).toMatch(/without the long pipe.*Leave out the Pot that stands on it/);
    expect(makeAsk({ ...c, n: 'Picture frame' })).not.toContain('pipe');
  });
});

describe('signature', () => {
  it('changes when the camera changes, and stays when nothing does', () => {
    const c = recorded.frames[0]!;
    const p = migrated[c.film]!;
    const id = frameIdOf(p, c.frame);
    const turned = { ...p, frames: p.frames.map((f) => (f.id === id ? { ...f, cam: { ...(f.cam as { yaw: number }), yaw: 123 } } : f)) };
    expect(pictureSignature(p, id)).toBe(pictureSignature(structuredClone(p), id));
    expect(pictureSignature(turned, id)).not.toBe(pictureSignature(p, id));
  });
});
