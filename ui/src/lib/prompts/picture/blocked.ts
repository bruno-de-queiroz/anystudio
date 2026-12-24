/* Explains the plain block picture of a blocked room: which grey figure is who, and what the greys stand for. */
import { list } from '../shared';
import type { FrameInput } from './types';

/** The greys of the figures, in the order they are drawn. */
const FIGURE_COLOURS = ['plain grey', 'brownish grey', 'bluish grey', 'greenish grey', 'reddish grey', 'purplish grey'];

/** What the writer of a frame's text offers: the frame, the numbering of pictures and the mode. */
export interface BlockedWriter {
  f: FrameInput;
  mode: string;
  pic(i: string, n: string): string;
}

/** The names of the figures. A room without read figures shows one, which is the first person. */
function figureNames(f: FrameInput, people: string[]): string[] {
  const read = f.blocked!.figures;
  return read.length ? read : people.slice(0, 1);
}

/** 'main' only tells whether a picture is out of date, so it keeps its own, older words. */
export function blockedText(w: BlockedWriter): string {
  if (w.mode === 'main') {
    return `Paint over the blocked 3D view ${w.pic('@view', 'Blocked camera view')}: the camera, the walls, the windows, the floor and the place where each person is stay exactly where they are in it. Its blocks and grey figures are only stand-ins: replace them with finished detail.`;
  }
  const view = w.pic('@view', 'Plain blocks for camera and places');
  const all = w.f.assets.filter((a) => a.t === 'Character').map((a) => a.n);
  const who = figureNames(w.f, all);
  const complete = all.length > 0 && who.length === all.length && who.every((n) => all.includes(n));
  const each =
    who.length === 1
      ? [`The figure is ${who[0]}: turn it into ${who[0]}.`]
      : who.map((n, i) => `The ${FIGURE_COLOURS[i % FIGURE_COLOURS.length]} figure is ${n}: turn it into ${n}.`);
  return [
    `Paint over ${view}, a rough grey block model of the shot: the camera, the framing, the walls, the floor, and the place, size and pose of each person stay exactly where they are in it. Everything in it is only a stand-in without its real colour or texture: replace all of it with finished detail, real skin, hair, clothes and materials.`,
    w.f.blocked!.otherBlocks ? 'The other blocks only hint that something is there: decide from the text and the other pictures what each of them is, and what is in front and what is behind.' : '',
    ...each,
    complete ? `The finished picture has no grey figures, and exactly ${all.length} ${all.length > 1 ? 'people' : 'person'}: ${list(all)}, ${all.length > 1 ? 'each ' : ''}one time.` : '',
    who.length ? 'The light side of a figure is its front, with the face and chest, and the dark side is its back.' : '',
    'The look of the place and of everything in it comes from the text and the other pictures.',
  ]
    .filter(Boolean)
    .join(' ');
}
