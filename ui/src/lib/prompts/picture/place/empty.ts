import { likeImage, likeSay, type FrameText } from '../frame';
import type { FrameInput } from '../types';

/** Without a look to follow, the place is the picture as it is */
export function emptyText(f: FrameInput): FrameText {
  if (!f.likes.length) return { text: '', images: [] };
  const likes = f.likes.map((g, i) => likeSay(f.model, g, `<image${i + 2}>`));
  return {
    text: ['Finish <image1>, a picture of a real place. The camera, the place and every thing in it stay exactly as they are.', ...likes, 'One single full-frame picture, no text.'].join(' '),
    images: [{ i: '@stage', n: 'The place' }, ...f.likes.map((g) => ({ i: likeImage(f.model, g), n: `Frame ${g.number}` }))],
  };
}
