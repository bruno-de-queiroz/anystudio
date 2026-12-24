/* The people whose small faces are painted again, and the pass that makes the clip keep its people. */
import type { Asset } from '../../../model';
import { dot, heightOf, kindOf, noteOf } from './common';
import { linksOf, transitionOf } from './frames';
import { mainOf, otherViews } from './sources';
import type { Clip, ClipFrame, ClipProject, ClipSpec, FaceRef } from './types';

/** Only six faces go to the model. */
export const FACE_MAX = 6;

/* The words of the look: a still camera, other people in the clip, and someone who leaves or arrives. */
const STILL = /^\W*(no (camera )?(move|movement|motion)|static|still|locked|fixed|tripod)/i;
const OTHERS =
  /\b(crowds?|people|persons?|some(one|body)|every(one|body)|others?|strangers?|guests?|passers?-?by|neighbou?rs?|friends?|visitors?|audience|customers?|wait(er|ress)|police|soldiers?|m[ae]n|wom[ae]n|boys?|girls?|kids?|child(ren)?|bab(y|ies))\b/i;
const GOES =
  /\b(leav(e|es|ing)|left|enters?|entering|exits?|exiting|arriv(e|es|ing)|appears?|disappears?|vanish(es)?|(com|go|walk|run|step)(e|es|s|ing)? (in|out|away|into|off))\b/i;

/** The first picture of an asset, the one the model is given. */
const fileOf = (asset: Asset): string | undefined => mainOf(asset.states[0]!)?.i;

/** The asset is the 3D stage of a frame when its main picture has been read as the stage's room. */
export function stagedAsset(p: ClipProject, f: ClipFrame): Asset | undefined {
  const asset = f.stage?.n ? p.assets.find((a) => a.id === f.stage!.n) : undefined;
  const main = asset && fileOf(asset);
  return asset && main && asset.states[0]!.room?.i === main ? asset : undefined;
}

/** The characters of a clip that get a face: those in the frames, or on the stage. Asset order, six at most. */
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

/** Escapes a name so that it can be a plain pattern. */
const escapeRe = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/**
 * Adds to a clip's text what keeps its people and its camera still, when every frame has the same people.
 * "No camera movement" in the look alone does not stop the camera, and once it stands still strangers walk in,
 * so the still camera and the people are only said together.
 */
export function firm(p: ClipProject, clip: Clip, b: ClipSpec): ClipSpec {
  const faces = facesOf(p, clip);
  const said = clip
    .map((f) => [f.action, f.says, f.script, transitionOf(p, f)?.text].map((x) => x ?? '').join(' '))
    .join(' ');
  const names = faces.reduce((t, a) => t.replaceAll(new RegExp(escapeRe(a.name), 'gi'), ''), said);
  const lines = b.prompt.split('\n');
  // the first digit of the subject line, which the old code took as the number
  const numberOf = (name: string): string | undefined => {
    const line = lines.find((x) => x.startsWith('<Subject') && x.includes(`> ${name},`));
    return /\d/.exec(line?.slice(0, 12) ?? '')?.[0];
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

/** The sentence that names the people who stay in the clip, once each, and nobody else. */
function peopleSentence(w: string[], leaves: boolean): string {
  const n = w.length;
  const is = n === 1 ? 'is exactly one person' : `are exactly ${n} people`;
  const who = n > 1 ? `${w.slice(0, -1).join(', ')} and ${w.at(-1)}, each of them only once` : `${w[0]}, only once`;
  const stay = leaves ? '' : n > 1 ? ', and they stay in the picture' : ', who stays in the picture';
  return `There ${is} from the first moment to the last, ${who}${stay}. Nobody else is there or comes in.`;
}
