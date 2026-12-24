/* What the camera of a frame says in words, and which side of a person the picture shows. */
import type { Camera, FrameInput } from './types';

const DIRECTIONS = [
  'front view',
  'front-right quarter view',
  'right side view',
  'back-right quarter view',
  'back view',
  'back-left quarter view',
  'left side view',
  'front-left quarter view',
];

/** The size of the shot from the height the camera sees, when the camera has a height. */
function shotOf(seen: number): string {
  if (seen > 2.6) return 'wide shot';
  if (seen > 1.4) return 'full shot';
  if (seen > 0.7) return 'medium shot';
  return 'close-up';
}

/** The camera in plain words: its direction, its height and its shot. Lenses without a distance use the field of view. */
export function cameraWords(c: Camera, aspect: number): string {
  const zoom = ((c.lens / (c.dist ?? NaN)) / 5.35 - 1) / 0.0875;
  const pitch = c.pitch;
  const height = pitch < -15 ? 'low-angle shot' : pitch < 15 ? 'eye-level shot' : pitch < 45 ? 'elevated shot' : 'high-angle shot';
  const shot =
    c.ty != null
      ? shotOf((Math.min(20.25, 36 / aspect) * (c.dist ?? NaN)) / c.lens)
      : zoom < 2
        ? 'wide shot'
        : zoom < 6
          ? 'medium shot'
          : 'close-up';
  const direction = DIRECTIONS[Math.floor(((c.yaw % 360) + 22.5) / 45) % 8];
  return `${direction}, ${height}, ${shot}`;
}

/** The sentences of the frame's text, split where a sentence ends. */
const sentences = (text: string): string[] => text.split(/(?<=[.!?\n])\s+/);

/**
 * Which side of a person the picture shows: front, side or back. The text of the frame comes first,
 * and only the sentences about this person count when two or more are in the frame. Without the 3D
 * turn of the person, the camera decides; with the turn, the turn decides when the text is silent.
 */
export function sideOf(f: Pick<FrameInput, 'ask' | 'ownCharacters' | 'free' | 'cam'>, name: string, turn?: number): 'front' | 'side' | 'back' {
  const has = (x: string, n: string) => x.toLowerCase().includes(n.toLowerCase());
  const said = sentences(f.ask || '');
  const mine = (f.ownCharacters.length < 2
    ? said
    : said.filter((x) => has(x, name) && !f.ownCharacters.some((n) => n !== name && has(x, n)))
  ).join(' ');
  if (turn === undefined || f.free) {
    if (/\b(from behind|from the back|back view|facing away|backs? (is |are )?(turned )?(to|toward|towards) (the camera|us|the viewer))\b/i.test(mine)) return 'back';
    if (/\b(in profile|from the side|side view)\b/i.test(mine)) return 'side';
    if (/\b(fac(es|ing) (the camera|us|the viewer)|from the front|front view)\b/i.test(mine)) return 'front';
  }
  const facing = turn ?? 0;
  const d = Math.abs((((f.cam.yaw - facing) % 360) + 540) % 360 - 180);
  if (d >= 120) return 'back';
  if (d >= 60) return 'side';
  return 'front';
}
