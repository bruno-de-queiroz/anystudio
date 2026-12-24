/*
 * MiniMax H3 with its pose ControlNet gets no figures in the picture, which it traced, but everybody's
 * joints as thin lines, and a text in the form it was trained on: subjects, retention and one shot.
 */
import { dot, kindOf, list, wearing, withNote } from '../../shared';
import { sizeWords } from '../../../poses/figure';
import { noteOf, thing, type FrameText } from '../frame';
import { byAngle } from '../angles';
import type { FrameInput, ImageRef, PictureSource } from '../types';
import { carried, castOf, deeds, onePersonImage, placeInRow, placeWords, type Cast } from './common';
import type { PersonFacts, SceneFacts } from './facts';

type Person = Cast['people'][number];
type Thing = Cast['things'][number];

/** H3 takes eight pictures besides the place. */
const MAX_IMAGES = 9;

const percent = (v: number) => Math.round(100 * Math.max(0, Math.min(1, v)));

/** The numbered subjects, each with what it is and what of it is kept. */
class Subjects {
  readonly images: FrameText['images'] = [{ i: '@stage', n: 'The place' }];
  readonly def = ['<Subject 1> is the place in <image1>: its walls, floor, furniture and objects, its light and the exact camera view.'];
  readonly keep = [
    '<Subject 1> (appears in [Shot 1]): fully_preserved - the camera, the light, the furniture and every object stay exactly as in <image1>; nothing is added, moved or made bigger.',
  ];

  /** The new subject's number, or 0 when no picture is left. */
  add(i: ImageRef, n: string, what: (x: number) => string, kept: (x: number) => string): number {
    if (this.images.length >= MAX_IMAGES) return 0;
    this.images.push({ i, n });
    const x = this.images.length;
    this.def.push(`<Subject ${x}> is ${what(x)}`);
    this.keep.push(`<Subject ${x}> (appears in [Shot 1]): ${kept(x)}`);
    return x;
  }
}

/** Who the person is, in the sentence with the picture number. In 'words' the clothes and the place in the row are there too. */
function identity(f: FrameInput, p: Person, row: string, x: number): string {
  const a = p.a;
  const child = p.heightM < 1.35;
  const words = f.wardrobe === 'words' && !!a.wear;
  const worn = words ? `${row.replace(/,$/, '')}, ${wearing(a.wear)}` : '';
  const look = a.look?.trim() ? ` ${dot(a.look.trim())}` : '';
  const clothes = !words && a.wear?.trim() ? ` Clothes: ${dot(a.wear.trim())}` : '';
  const note = noteOf(a);
  return `${a.n}, ${kindOf(a, p.heightM)}, ${Math.round(p.heightM * 100)} cm tall${sizeWords(a)}${child ? ', with the proportions of a child of that height' : ''}, the person in <image${x}>${worn}.${look}${clothes}${note ? ` ${dot(note)}` : ''} Face, hair, clothes, shoes and proportions stay identical to <image${x}>.`;
}

/** Where the head looks, when it is not where the body faces. */
function headSays(p: PersonFacts, name: string): string {
  const { neckDeg, awayDeg, elevationDeg } = p.head;
  let turned = '';
  if (Math.abs(neckDeg) > 20) {
    const b = Math.abs(awayDeg);
    const lr = awayDeg > 0 ? 'left' : 'right';
    turned =
      b < 20
        ? 'looks at us'
        : b < 60
          ? `looks a little past us to the ${lr}`
          : b < 125
            ? `does not look at us but to the ${lr} edge of the picture: the face is seen from the side, in profile`
            : 'looks away from us: the back of the head is seen, not the face';
  }
  const chin = elevationDeg < 25 ? 'The chin is down and the eyes look at the floor.' : elevationDeg > 66 ? 'The chin is up and the eyes look at the ceiling.' : '';
  return (turned ? ` The head is turned: ${name} ${turned}.` : '') + (chin ? ' ' + chin : '');
}

/** How people stand to each other, and where nobody is: measured, so it is always true, and H3 keeps to it. */
function amongUs(people: Person[], name: (p: Person) => string): string {
  const out: string[] = [];
  people.forEach((q, i) => {
    if (!i) return;
    const far = (o: Person) => Math.hypot(o.floor[0] - q.floor[0], o.floor[1] - q.floor[1]);
    const o = people.slice(0, i).sort((a, b) => far(a) - far(b))[0]!;
    const m = far(o);
    const z = q.standDepthM - o.standDepthM;
    const side = z > 0.5 ? 'behind and to the right of' : z < -0.5 ? 'in front and to the right of' : 'to the right of';
    if (m < 0.9) out.push(`${name(q)} is ${side} ${name(o)}, directly beside each other and so close that they can touch.`);
    else if (m < 3) {
      const metres = (Math.round(m * 2) / 2).toString().replace('.5', ' and a half').replace(/^1\b/, 'one');
      out.push(`${name(q)} is ${side} ${name(o)}, about ${metres} ${m < 1.25 ? 'metre' : 'metres'} away.`);
    }
  });
  const lo = Math.min(...people.map((q) => q.span[0]));
  const hi = Math.max(...people.map((q) => q.span[1]));
  const gap = Math.max(1 - hi, lo);
  const none = gap > 0.33 ? `${1 - hi > lo ? 'right' : 'left'} ${gap > 0.48 ? 'half' : 'third'}` : '';
  if (none && people.length) out.push(`The ${none} of the frame is empty: only <Subject 1> is seen there, no person.`);
  return out.join(' ');
}

const where = (mid: number): string =>
  mid < 0.25 ? 'at the far left' : mid < 0.45 ? 'left of the centre' : mid < 0.55 ? 'in the centre' : mid < 0.75 ? 'right of the centre' : 'at the far right';

/** Where the furniture hides part of somebody, it has to stay whole and in front. */
function hiddenSays(p: PersonFacts, x: number): string {
  if (p.hidden === 'none') return '';
  const part = p.hidden === 'hips' ? 'upper body' : 'body from the hips up';
  return ` <Subject ${x}> is partly hidden: only the ${part} rises above the furniture. The whole furniture there is in front of <Subject ${x}>, unbroken and exactly as in <image1>: its top, its front and what stands before it are all fully seen, and no part of <Subject ${x}> overlaps them.`;
}

/** What the shot says of one person: where, how big, how turned. `onFloor` replaces the words around them. */
function shotOf(p: Person, x: number, other: Person | undefined, onFloor: boolean, around: string | undefined): string {
  const { middleX: mid, topY, bottomY } = p.seen;
  const legs = p.hidden !== 'none';
  const lr = p.looks;
  const place = onFloor ? 'on the floor, ' : around ? around + ', ' : '';
  const nearer = other && Math.abs(p.depthM - other.depthM) > 0.4 ? (p.depthM < other.depthM ? ', nearer to the camera' : ', farther from the camera') : '';
  const facing = byAngle(p.turnDeg, [
    'facing the camera',
    `facing the camera, turned a little to the ${lr}`,
    `seen from the side, facing the ${lr} edge of the frame`,
    `seen from behind, turned a little to the ${lr}, looking away from the camera`,
    'seen from behind, looking away from the camera',
  ]);
  return `<Subject ${x}> is ${place}${where(mid)} of the frame, about ${percent(mid)}% from the left${nearer}; the head is ${percent(topY)}% below the top edge and the ${legs ? 'lowest part that is seen' : 'lowest point'} ${percent(bottomY)}% below it.${hiddenSays(p, x)} ${p.a.n} ${p.pose || 'is there'}, ${facing}.${headSays(p, p.a.n)}`;
}

const spot = (q: Thing) => `about ${percent(q.centreX)}% from the left and ${percent(q.centreY)}% below the top edge`;

/** Big things stand somewhere; H3 is told whose hand a small thing is in, or where it lies. */
function addThings(s: Subjects, cast: Cast, shot: string[]): void {
  for (const q of cast.things) {
    const what = (x: number) => `${q.a.n}, ${thing(q.a, `<image${x}>`)}`;
    const cm = Math.round(q.heightM * 100);
    if (!q.tiny) {
      const x = s.add(q.a.i, q.a.n, (n) => `${what(n)}, about ${cm} cm tall${sizeWords(q.a)}.`, () => 'fully_preserved - shape, colours and material are retained; the light and the plain background of its picture are not used.');
      if (x) shot.push(`<Subject ${x}> really stands ${spot(q)}, in the light of the place, with its own soft shadow where it touches what it stands on.`);
      continue;
    }
    const x = s.add(q.a.i, q.a.n, (n) => `${what(n)}, only about ${Math.max(1, cm)} cm tall${sizeWords(q.a)}.`, () => 'fully_preserved - shape, colours and material are retained; it is shown one time, in its real, small size.');
    const holder = cast.people.find((p) => p.id === q.heldBy);
    if (x) shot.push(holder ? `<Subject ${x}> is at the hand of ${holder.a.n}, held or worn the way such a thing is.` : `<Subject ${x}> lies ${spot(q)}, small, in the light of the place.`);
  }
}

/** Held props, styles, lights and frames to match. */
function addOthers(s: Subjects, f: FrameInput, cast: Cast, does: (n: string) => string): void {
  const noted = carried(f, cast, does);
  const add: Record<string, (a: PictureSource) => void> = {
    Prop: (a) => {
      const own = noted.find((x) => x.a === a);
      if (!own) return;
      const note = noteOf(a);
      s.add(a.i, a.n, (x) => `${a.n}, ${thing(a, `<image${x}>`)}. ${note ? dot(note) : `${own.holder} has it.`}`, () => 'fully_preserved - it is shown one time, in its real size.');
    },
    Style: (a) => void s.add('@paint:' + a.i, a.n + ', as paint samples', (x) => `the brushwork and colours of the paint samples in <image${x}>, which are no place.`, () => 'attribute_transfer - only brushwork and colours.'),
    Light: (a) => void s.add(a.i, a.n, (x) => `the light in <image${x}>.`, () => 'attribute_transfer - only the light.'),
  };
  for (const a of f.assets) if (a.i) add[a.t]?.(a);
  for (const g of f.likes) {
    s.add('@paint:' + g.img, `Frame ${g.number}, as samples`, (x) => withNote(`the light, the colours and the materials of the samples in <image${x}>, which are no place.`, g.how ?? ''), () => 'attribute_transfer - only light, colours and materials.');
  }
}

export function posedText(f: FrameInput, facts: SceneFacts): FrameText {
  const cast = castOf(f, facts);
  const n = cast.people.length;
  const does = deeds(f.ask || '', [...cast.people, ...cast.things].map((q) => q.a.n));
  const s = new Subjects();
  const shot: string[] = [];
  const who: string[] = [];
  const half: string[] = [];
  /* where the floor alone says enough, the vision model's words are left out: a wrong one did harm */
  const measured = !!amongUs(cast.people, (q) => q.a.n);
  cast.people.forEach((p, i) => {
    const x = s.add(onePersonImage(p), p.a.n, (k) => identity(f, p, placeInRow(i, n), k), (k) => `fully_preserved - face, hair, clothes and shoes are retained; the pose, the look into the camera, the light and the plain background of <image${k}> are not used.`);
    who.push(`<Subject ${x}>`);
    if (p.hidden !== 'none') {
      half.push(`<Subject ${x}>`);
      s.keep[0] += ` The furniture before <Subject ${x}> stays in front, uncovered.`;
    }
    const act = does(p.a.n);
    const line = shotOf(p, x, n === 2 ? cast.people[1 - i] : undefined, measured && p.onFloor, facts.around?.[p.id]);
    shot.push(`${line}${act && !shot.some((t) => t.includes(act)) ? ` ${act}` : ''}`);
  });
  addThings(s, cast, shot);
  addOthers(s, f, cast, does);
  const look = placeWords(f).filter(Boolean).join(' ');
  const text = [
    `subject_definitions:\n${s.def.join('\n')}`,
    `summary:\n[reference generation] One static, photographic shot of <Subject 1> with exactly ${n === 1 ? 'one person' : n + ' people'} in it, ${list(who)}${half.length ? `; ${half.join(' and ')} half hidden behind furniture` : ''}.`,
    `retention_analysis:\n${s.keep.join('\n')}`,
    `detailed_description:\nThe target video is live-action, a natural film still with real skin, hair and cloth.${look ? ' ' + look : ''}\n[Shot 1] The camera is locked and sees <Subject 1> exactly as in <image1>. ${shot.join(' ')} ${amongUs(cast.people, (q) => who[cast.people.indexOf(q)]!)} The light of the place falls on ${n > 1 ? 'all of them' : 'the person'} in the same way as on the furniture, with soft contact shadows. ${n > 1 ? 'Every body is whole and its own. ' : ''}Nobody else is there and there is no text.`,
    'overall_soundscape:\nQuiet room tone.',
    'non_diegetic_music:\nN/A',
  ].join('\n\n');
  return { images: s.images, text };
}
