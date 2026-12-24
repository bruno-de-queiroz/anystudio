/* The new picture texts and requests against what the old app wrote (old-results.json, recorded by
   ui/scripts/record-picture-texts.mjs). Each old film is migrated to format 2 first. */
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
  type FrameMode,
  type ImageRef,
  type MakeInput,
} from '.';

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

/** The old placeholder names an asset by its name; format 2 by its id. */
function sameAsOld(images: ImageRef[], p: Project): ImageRef[] {
  return images.map((i) => {
    if (typeof i !== 'string' || !i.startsWith('@one:')) return i;
    const asset = p.assets.find((a) => a.n === i.slice(5));
    return `@one:${asset?.id ?? i.slice(5)}`;
  });
}

const frameIdOf = (p: Project, frameId: number) => p.frames.find((f) => f.id === frameId)!.id;

/** The film's settings a picture reads, from the old film as it was recorded. */
function filmFacts(k: number): { format: string; seed?: number; megapixels?: number } {
  const film = (recorded.films[k] as { film: { format: string; seed?: number; fmp?: number } }).film;
  return { format: film.format, seed: film.seed, megapixels: film.fmp };
}

describe('frame pictures', () => {
  const cases = recorded.frames;

  it('has recorded frames', () => {
    expect(cases.length).toBeGreaterThan(100);
  });

  it.each(cases.map((c, k) => [k, c] as const))('frame case %i matches the old text, references and request', (_k, c) => {
    const p = migrated[c.film]!;
    const f = frameInput(p, frameIdOf(p, c.frame));
    const q = framePicture(f);
    expect(q.text).toBe(c.text);
    expect(q.images.map((x) => x.n)).toEqual(c.names);
    const req = frameRequest(f, filmFacts(c.film));
    expect(req.prompt).toBe(c.text);
    expect(req.images).toEqual(sameAsOld(c.body.images, p));
    const { images: _images, ...rest } = c.body;
    expect({ width: req.width, height: req.height, model: req.model, seed: req.seed, faces: req.faces }).toEqual(rest);
  });

  it('gives the same signature', () => {
    for (const c of cases) {
      const p = migrated[c.film]!;
      const sig = pictureSignature(frameInput(p, frameIdOf(p, c.frame)), filmFacts(c.film).format);
      expect(sig).toBe(c.sig);
    }
  });

  it('gives the same text in every mode', () => {
    const modes: FrameMode[] = ['one', 'apart', 'grid', 'main'];
    for (const c of cases.filter((x) => x.modes && Object.keys(x.modes).length)) {
      const p = migrated[c.film]!;
      const f = frameInput(p, frameIdOf(p, c.frame));
      for (const m of modes) {
        const old = c.modes![m]!;
        const q = framePicture(f, m);
        expect(q.text, `mode ${m}`).toBe(old.text);
        expect(q.images.map((x) => x.n), `mode ${m} names`).toEqual(old.names);
        expect(q.images.map((x) => x.i), `mode ${m} references`).toEqual(sameAsOld(old.images, p));
      }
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
      expect(makeAsk(form)).toBe(c.ask);
      return;
    }
    const asset = p.assets.find((a) => a.n === c.c.view)!;
    expect(viewAsk({ ...form, view: viewOf(p, asset.id) })).toBe(c.ask);
  });

  it('builds a request for every recorded asset text, with the same text as the picture', () => {
    for (const c of recorded.assets.filter((x) => x.kind === 'make')) {
      const form: MakeInput = { ...c.c, cm: Number(c.c.cm) || 0, w: Number(c.c.w) || 0, kg: Number(c.c.kg) || 0 };
      const req = assetRequest(form, { format: '16:9' }, undefined, 5);
      expect(req.prompt).toBe(c.ask);
      expect(req.images).toEqual(c.c.pics.map((x) => x.i));
    }
  });
});

/* Differences that format 2 makes on purpose. The recorded films do not contain them (the generator
   keeps to one background a frame and views without other clothes), so the texts match there. Each
   one says why it cannot be the same. */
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
    what: 'a frame with a 3D set (blocks, figures, geometry)',
    why: 'the blocked-view texts and the turn of each person are not ported yet; the turn comes in as a parameter',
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
  it('says the clothes of each person in the sentence with its picture', () => {
    let checked = 0;
    for (const c of recorded.frames) {
      const p = migrated[c.film]!;
      const f = frameInput(p, frameIdOf(p, c.frame), 'words');
      const text = framePicture(f, 'one').text;
      for (const a of f.assets.filter((x) => x.t === 'Character' && x.wear)) {
        const sentence = text.split(/(?<=\.)\s+/).find((x) => x.startsWith(`${a.n} is the person in the picture`));
        if (!sentence) continue;
        checked++;
        expect(sentence).toContain(`wearing ${a.wear.replace(/\.$/, '')}`);
        expect(text).not.toContain('Wardrobe:');
      }
    }
    expect(checked).toBeGreaterThan(10);
  });

  it('says the clothes of a sheet with its picture, not in a list', () => {
    const c = recorded.assets.find((x) => x.kind === 'make' && x.c.t === 'Character' && x.c.wear && x.c.pics.length > 0 && x.c.pics[0]!.use.trim() === '')!;
    const text = makeAsk({ ...c.c, cm: 0, w: 0, kg: 0, wardrobe: 'words' });
    expect(text).toContain(`wearing ${c.c.wear.replace(/\.$/, '')}`);
    expect(text).not.toContain('Wardrobe:');
  });
});

describe('signature', () => {
  it('changes when the camera changes, and stays when nothing does', () => {
    const c = recorded.frames[0]!;
    const p = migrated[c.film]!;
    const id = frameIdOf(p, c.frame);
    const format = filmFacts(c.film).format;
    const f = frameInput(p, id);
    expect(pictureSignature(f, format)).toBe(pictureSignature(frameInput(p, id), format));
    expect(pictureSignature({ ...f, cam: { ...f.cam, yaw: f.cam.yaw + 10 } }, format)).not.toBe(pictureSignature(f, format));
  });
});
