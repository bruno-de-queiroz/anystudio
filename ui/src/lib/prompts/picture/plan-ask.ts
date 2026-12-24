/* A background made from a floor plan: the model paints over a plain block model of it ('@plan'). */
import { dot } from '../shared';
import type { MakeInput, MakePicture } from './types';

/** A piece of furniture as the camera of the plan sees it. */
export interface FurnitureFacts {
  name: string;
  /** Where it is in the picture, from 0 at the left to 1. */
  x: number;
  /** The part of the picture it covers. */
  share: number;
  /** How far from the camera, in any unit: only the order counts. */
  distance: number;
}

function furnitureSays(pieces: FurnitureFacts[]): string {
  const seen = pieces.filter((x) => x.share > 0.002).sort((a, b) => a.distance - b.distance);
  if (!seen.length) return 'No large furniture stands in this view.';
  const list = seen.map((x) => `${x.name.trim() || 'a piece of furniture'} ${x.x < 0.36 ? 'on the left' : x.x > 0.64 ? 'on the right' : 'in the middle'}`);
  return `Each dark grey box is one piece of furniture, in its real place and size. From near to far: ${list.join(', ')}. Replace every box completely by the real thing, with its own shape, colour and material: no plain box stays. Add no other large furniture.`;
}

/** `pictures` are the references besides the plan itself. */
export function planAsk(c: MakeInput, pictures: MakePicture[], furniture: FurnitureFacts[]): string {
  const uses = pictures.map((p, k) =>
    p.as === 'look'
      ? `<image${k + 2}> shows samples of the colours and materials of this place. They are samples, not a place. ${dot(p.use)}`
      : `How to use <image${k + 2}>: ${p.use.trim() ? dot(p.use) : 'it shows this place.'} Take the look from it, but not its camera.`,
  );
  return `Paint over <image1>, a plain block model of a real place, built from its floor plan: the camera, the framing, every wall, corner, opening and window stay exactly where they are in it. Everything in it is only a stand-in: replace all of it with finished, real materials. The white panes in dark frames are windows and glass doors: daylight and the view outside are behind them. An opening without panes leads into the next room. ${furnitureSays(furniture)} ${uses.join(' ')} ${dot(c.look)} ${dot(c.wear)} Nobody is in the picture, no text. One single full-frame picture.`;
}
