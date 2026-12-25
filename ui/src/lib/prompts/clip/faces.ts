import type { Asset } from '../../../model';
import { drawnWords } from '../../../model/drawings';
import { dot, heightOf, kindOf, noteOf } from './common';
import { linksOf, transitionOf } from './frames';
import { mainOf, otherViews } from './sources';
import type { Clip, ClipFrame, ClipProject, ClipSpec, FaceRef } from './types';

export const FACE_MAX = 6;

export const STILL = /^\W*(no (camera )?(move|movement|motion)|static|still|locked|fixed|tripod)/i;
const OTHERS =
  /\b(crowds?|people|persons?|some(one|body)|every(one|body)|others?|strangers?|guests?|passers?-?by|neighbou?rs?|friends?|visitors?|audience|customers?|wait(er|ress)|police|soldiers?|m[ae]n|wom[ae]n|boys?|girls?|kids?|child(ren)?|bab(y|ies))\b/i;
const GOES =
  /\b(leav(e|es|ing)|left|enters?|entering|exits?|exiting|arriv(e|es|ing)|appears?|disappears?|vanish(es)?|(com|go|walk|run|step)(e|es|s|ing)? (in|out|away|into|off))\b/i;

const fileOf = (asset: Asset): string | undefined => mainOf(asset.states[0]!)?.i;

export function stagedAsset(p: ClipProject, f: ClipFrame): Asset | undefined {
  const asset = f.stage?.n ? p.assets.find((a) => a.id === f.stage!.n) : undefined;
  const main = asset && fileOf(asset);
  return asset && main && asset.states[0]!.room?.i === main ? asset : undefined;
}

export function facesOf(p: ClipProject, clip: Clip): FaceRef[] {
  const wanted = (a: Asset) =>
    clip.some(
      (f) =>
        linksOf(p, f).some((r) => r.asset.id === a.id) ||
        (Boolean(stagedAsset(p, f)) && Boolean(f.stage?.who?.[a.id])),
    );
  return p.assets
    .filter((a) => a.t === 'Character' && fileOf(a) && wanted(a))
    .slice(0, FACE_MAX)
    .map((a) => {
      const first = a.states[0]!;
      const described = { t: a.t, tall: first.tall ?? a.tall, look: a.look, wear: first.wear };
      const face = otherViews(a).find((v) => v.multi === 'face');
      return {
        name: a.n,
        what: kindOf(described, heightOf(described)).replace(/^an? /, ''),
        image: face?.i || fileOf(a)!,
      };
    });
}

const escapeRe = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

export function firm(p: ClipProject, clip: Clip, b: ClipSpec): ClipSpec {
  const faces = facesOf(p, clip);
  const said = clip
    .map((f) => [f.action, drawnWords(f), f.script, transitionOf(p, f)?.text].map((x) => x ?? '').join(' '))
    .join(' ');
  const names = faces.reduce((t, a) => t.replaceAll(new RegExp(escapeRe(a.name), 'gi'), ''), said);
  const lines = b.prompt.split('\n');
  const numberOf = (name: string): string | undefined => {
    const line = lines.find((x) => x.startsWith('<Subject') && x.includes(`> ${name},`));
    return /\d+/.exec(line?.slice(0, 12) ?? '')?.[0];
  };
  const moves = clip.map((f) => noteOf(p, f, 'photo', 'move'));
  const still =
    moves.every((m) => Boolean(m) && STILL.test(m) && m === moves[0]) &&
    b.keyframes.length < 2 &&
    !b.pins?.length &&
    !b.videos?.length;
  const same = clip.every((f) => facesOf(p, [f]).length === faces.length);
  const add: string[] = [];
  let prompt = b.prompt;
  if (still) {
    prompt = prompt
      .replace(`${dot(moves[0])}`, '')
      .replace(
        'One continuous shot that passes through the pinned frames.',
        'One static tripod shot. The camera never moves, pans, tilts or zooms.',
      );
    add.push(
      'The camera is locked on a tripod: the framing stays exactly that of the first picture from the first moment to the last, the walls and the furniture stand still in the image, and only the people move.',
    );
  }
  if (faces.length && same && !OTHERS.test(names)) add.push(peopleSentence(faces.map((a) => {
    const k = numberOf(a.name);
    return k !== undefined ? `<Subject ${k}>` : a.name;
  }), GOES.test(said)));
  return {
    ...b,
    prompt: add.length
      ? prompt.replace('One continuous shot with no cut.', (m) => `${m} ${add.join(' ')}`)
      : prompt,
  };
}

function peopleSentence(w: string[], leaves: boolean): string {
  const n = w.length;
  const is = n === 1 ? 'is exactly one person' : `are exactly ${n} people`;
  const who = n > 1 ? `${w.slice(0, -1).join(', ')} and ${w.at(-1)}, each of them only once` : `${w[0]}, only once`;
  const stay = leaves ? '' : n > 1 ? ', and they stay in the picture' : ', who stays in the picture';
  return `There ${is} from the first moment to the last, ${who}${stay}. Nobody else is there or comes in.`;
}
