/* What only the clip texts need: the draft sizes, the clothes and the notes of the film, the scenes and the frames.
   Sentences, sizes, a person in words and the camera in words are in ../shared, for pictures and clips alike. */
import type { AssetType } from '../../../model';
import { formatSize } from '../../../model/formats';
import { dot } from '../shared';
export { cameraWords, dot, kindOf, sizeSay, tallOf as heightOf, upFirst, withNote, type Described, type SizeFacts as Sized } from '../shared';
import type { ClipFrame, ClipProject, Role } from './types';

/* ---------- formats and sizes ---------- */

/** The smaller size of a draft that is only used to find older keys. */
export const DRAFT_SIZES: Record<string, [number, number]> = {
  '16:9': [672, 384],
  '1.85:1': [704, 384],
  '2.39:1': [768, 320],
  '4:3': [512, 384],
  '1:1': [448, 448],
  '4:5': [384, 480],
  '9:16': [384, 672],
};

/** Width over height of the film's shape. */
export const formatAspect = (format: string): number => {
  const [w, h] = formatSize(format);
  return w / h;
};

/* ---------- sentences ---------- */

/** The prefix of a note in the text of a clip or a picture. Music, voices, clothes and colours have one. */
const TAG: Record<string, string> = { music: 'Music: ', voice: 'Voices: ', wardrobe: 'Wardrobe: ', palette: 'Colours: ' };

/** One note as a line: its tag, then the sentence. Empty gives nothing. */
export const lineOf = (key: string, text: string): string => (text ? (TAG[key] ?? '') + dot(text) : '');

/** The clothes of a character, as text. A prop has none. */
export const wearOf = (t: AssetType, wear: string | undefined): string => (t === 'Prop' ? '' : (wear ?? '').trim());

/* ---------- the notes: film, scene, frame ---------- */

/** The notes of each role that a clip can use, in the order of the app. Set is not a note; it is the 3D set. */
export const ROLE_KEYS: Record<Role, { film: string[]; scene: string[]; frame: string[] }> = {
  art: {
    film: ['style', 'palette', 'world'],
    scene: ['set', 'dressing', 'wardrobe', 'palette'],
    frame: ['feature', 'dressing', 'wardrobe'],
  },
  photo: {
    film: ['lens', 'texture'],
    scene: ['light', 'temp', 'camera', 'lens'],
    frame: ['light', 'move', 'focus'],
  },
  sound: {
    film: ['world', 'music', 'voice'],
    scene: ['ambience', 'room', 'music'],
    frame: ['fx', 'voice', 'music'],
  },
};

/** The names of the notes of a role, once each, without the 3D set. */
export const noteNames = (ro: Role): string[] => {
  const k = ROLE_KEYS[ro];
  return [...new Set([...k.film, ...k.scene, ...k.frame])].filter((x) => x !== 'set');
};

/** A note of a frame: its own, else its scene's, else the film's. */
export function noteOf(p: ClipProject, f: ClipFrame, ro: Role, key: string): string {
  const own = f.d?.[ro]?.[key];
  if (own) return own;
  const scene = p.scenes.find((s) => s.id === f.sc);
  const fromScene = scene?.d?.[ro]?.[key];
  if (fromScene) return fromScene;
  return p.film[ro]?.[key] || '';
}

/** Whether every frame of the clip has the same note. */
const sameIn = (p: ClipProject, clip: ClipFrame[], ro: Role, key: string) =>
  clip.every((f) => noteOf(p, f, ro, key) === noteOf(p, clip[0]!, ro, key));

/** The notes that all frames of the clip share, as lines. The first frame gives the words. */
export function sharedLines(p: ClipProject, clip: ClipFrame[], ro: Role, skip = ''): string {
  return noteNames(ro)
    .filter((k) => k !== skip && sameIn(p, clip, ro, k))
    .map((k) => lineOf(k, noteOf(p, clip[0]!, ro, k)))
    .filter(Boolean)
    .join(' ');
}

/** The notes that one frame has and the others do not, as lines. */
export function ownLines(p: ClipProject, clip: ClipFrame[], f: ClipFrame, ro: Role, skip = ''): string {
  return noteNames(ro)
    .filter((k) => k !== skip && !sameIn(p, clip, ro, k))
    .map((k) => lineOf(k, noteOf(p, f, ro, k)))
    .filter(Boolean)
    .join(' ');
}
