/* Nobody stands in the view: the place is only finished, with what the frame says. */
import { dot } from '../../shared';
import { likeImage, likeSay, type FrameText } from '../frame';
import type { FrameInput } from '../types';

export function emptyText(f: FrameInput): FrameText {
  const likes = f.likes.map((g, i) => likeSay(f.model, g, `<image${i + 2}>`));
  return {
    text: [`Finish <image1>, a picture of a real place. The camera, the place and every thing in it stay exactly as they are. ${dot(f.ask || '')}`, ...likes, 'One single full-frame picture, no text.'].join(' '),
    images: [{ i: '@stage', n: 'The place' }, ...f.likes.map((g) => ({ i: likeImage(f.model, g), n: `Frame ${g.number}` }))],
  };
}
