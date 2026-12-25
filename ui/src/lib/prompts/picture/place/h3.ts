import { dot, list, withNote } from '../../shared';
import { moodOf, noteOf, thing, type FrameText } from '../frame';
import type { FrameInput, ImageRef, PictureSource } from '../types';
import { castOf, covered, drawnFilm, noted, onePersonImage, placeWords, type Cast } from './common';
import type { SceneFacts } from './facts';

const MAX_IMAGES = 9;

class Subjects {
  readonly images: FrameText['images'] = [{ i: '@stage', n: 'The place' }];
  readonly def = ['<Subject 1> is the place in <image1>: its walls, floor, furniture and objects, its light and the exact camera view.'];
  readonly keep = [
    '<Subject 1> (appears in [Shot 1]): fully_preserved - the camera, the light, the furniture and every object stay exactly as in <image1>; nothing is added, moved or made bigger. What is in front of a person there stays in front, uncovered.',
  ];

  add(i: ImageRef, n: string, what: (x: number) => string, kept: (x: number) => string): number {
    if (this.images.length >= MAX_IMAGES) return 0;
    this.images.push({ i, n });
    const x = this.images.length;
    this.def.push(`<Subject ${x}> is ${what(x)}`);
    this.keep.push(`<Subject ${x}> (appears in [Shot 1]): ${kept(x)}`);
    return x;
  }
}

function addPeople(s: Subjects, cast: Cast): string[] {
  return cast.people.map((p) => {
    const extra = [dot(noteOf(p.a)), covered(p)].filter(Boolean).join(' ');
    const x = s.add(
      onePersonImage(p),
      p.a.n,
      (k) => `${p.a.n}, the person in <image${k}>.${extra ? ` ${extra}` : ''} Face, hair, clothes, shoes and proportions stay identical to <image${k}>.`,
      (k) => `fully_preserved - face, hair, clothes and shoes are retained; the pose, the look into the camera, the light and the plain background of <image${k}> are not used.`,
    );
    return `<Subject ${x}>`;
  });
}

function addSketch(s: Subjects, who: string[]): void {
  s.add(
    '@cast',
    'The place, with everybody in their pose',
    (x) => `the sketch with paper cut-outs in <image${x}>, in the same framing as <image1>: it shows where ${list(who)} ${who.length > 1 ? 'are' : 'is'}, in which size and pose.`,
    () => 'attribute_transfer - only the place, size and pose of everybody; its rough shapes are never seen.',
  );
}

function addThings(s: Subjects, f: FrameInput, cast: Cast): void {
  const kept = () => 'fully_preserved - shape, colours and material are retained; it is shown one time, in its real size; the light and the plain background of its picture are not used.';
  const add = (a: PictureSource, more: string) => s.add(a.i, a.n, (x) => `${a.n}, ${thing(a, `<image${x}>`)}${more}. ${dot(noteOf(a))}`.trim(), kept);
  for (const { a } of cast.things) add(a, ', exactly where the sketch shows it');
  for (const a of noted(f, cast)) add(a, '');
}

function addLooks(s: Subjects, f: FrameInput): void {
  for (const a of f.assets) {
    if (a.i && a.t === 'Style')
      s.add('@paint:' + a.i, a.n + ', as paint samples', (x) => `the brushwork and colours of the paint samples in <image${x}>, which are no place.`, () => 'attribute_transfer - only brushwork and colours.');
    if (a.i && a.t === 'Light') s.add(a.i, a.n, (x) => `the light in <image${x}>.`, () => 'attribute_transfer - only the light.');
  }
  for (const g of f.likes) {
    s.add('@paint:' + g.img, `Frame ${g.number}, as samples`, (x) => withNote(`the light, the colours and the materials of the samples in <image${x}>, which are no place.`, g.how ?? ''), () => 'attribute_transfer - only light, colours and materials.');
  }
}

export function posedText(f: FrameInput, facts: SceneFacts): FrameText {
  const cast = castOf(f, facts);
  const n = cast.people.length;
  const s = new Subjects();
  const who = addPeople(s, cast);
  addSketch(s, who);
  addThings(s, f, cast);
  addLooks(s, f);
  const look = placeWords(f).filter(Boolean).join(' ');
  const moods = cast.people.map((p) => moodOf(p.a)).filter(Boolean).join(' ');
  const made = drawnFilm(f) ? 'an animated film still in the art style of its pictures' : 'live-action, a natural film still with real skin, hair and cloth';
  const text = [
    `subject_definitions:\n${s.def.join('\n')}`,
    `summary:\n[reference generation] One static shot of <Subject 1> with exactly ${n === 1 ? 'one person' : n + ' people'} in it, ${list(who)}.`,
    `retention_analysis:\n${s.keep.join('\n')}`,
    `detailed_description:\nThe target video is ${made}.${look ? ' ' + look : ''}\n[Shot 1] The camera is locked and sees <Subject 1> exactly as in <image1>. ${n > 1 ? 'Everybody takes' : 'The person takes'} the place, size and pose they have in the sketch.${moods ? ` ${moods}` : ''} The light of the place falls on ${n > 1 ? 'all of them' : 'the person'} in the same way as on the furniture, with soft contact shadows. ${n > 1 ? 'Every body is whole and its own. ' : ''}Everybody is fully dressed, in the clothes of their own picture. Nobody else is there and there is no text.`,
    'overall_soundscape:\nQuiet room tone.',
    'non_diegetic_music:\nN/A',
  ].join('\n\n');
  return { images: s.images, text };
}
