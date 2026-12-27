import type { AssetType } from '../../../model';
import { formatSize } from '../../../model/formats';
import { dot } from '../shared';
export { cameraWords, dot, kindOf, liesFlat, sizeSay, tallOf as heightOf, upFirst, withNote, type Described, type SizeFacts as Sized } from '../shared';
import type { ClipFrame, ClipProject, Role } from './types';

export const DRAFT_SIZES: Record<string, [number, number]> = {
  '16:9': [672, 384],
  '1.85:1': [704, 384],
  '2.39:1': [768, 320],
  '4:3': [512, 384],
  '1:1': [448, 448],
  '4:5': [384, 480],
  '9:16': [384, 672],
};

export const formatAspect = (format: string): number => {
  const [w, h] = formatSize(format);
  return w / h;
};

const TAG: Record<string, string> = { music: 'Music: ', voice: 'Voices: ', wardrobe: 'Wardrobe: ', palette: 'Colours: ' };

export const lineOf = (key: string, text: string): string => (text ? (TAG[key] ?? '') + dot(text) : '');

export const wearOf = (t: AssetType, wear: string | undefined): string => (t === 'Prop' ? '' : (wear ?? '').trim());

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

export const noteNames = (ro: Role): string[] => {
  const k = ROLE_KEYS[ro];
  return [...new Set([...k.film, ...k.scene, ...k.frame])].filter((x) => x !== 'set');
};

export function noteOf(p: ClipProject, f: ClipFrame, ro: Role, key: string): string {
  const own = f.d?.[ro]?.[key];
  if (own) return own;
  const scene = p.scenes.find((s) => s.id === f.sc);
  const fromScene = scene?.d?.[ro]?.[key];
  if (fromScene) return fromScene;
  return p.film[ro]?.[key] || '';
}

const sameIn = (p: ClipProject, clip: ClipFrame[], ro: Role, key: string) =>
  clip.every((f) => noteOf(p, f, ro, key) === noteOf(p, clip[0]!, ro, key));

export function sharedLines(p: ClipProject, clip: ClipFrame[], ro: Role, skip = ''): string {
  return noteNames(ro)
    .filter((k) => k !== skip && sameIn(p, clip, ro, k))
    .map((k) => lineOf(k, noteOf(p, clip[0]!, ro, k)))
    .filter(Boolean)
    .join(' ');
}

export function ownLines(p: ClipProject, clip: ClipFrame[], f: ClipFrame, ro: Role, skip = ''): string {
  return noteNames(ro)
    .filter((k) => k !== skip && !sameIn(p, clip, ro, k))
    .map((k) => lineOf(k, noteOf(p, f, ro, k)))
    .filter(Boolean)
    .join(' ');
}
