/* Whether a frame's picture is out of date: its signature changes when anything it is made from changes. */
import { hash } from '../../stage/hash';
import { framePicture } from './frame';
import type { Camera, FrameInput } from './types';

/**
 * The signature of a frame's picture: its text, its references, its camera and the format. A
 * picture made with another signature is out of date. The 3D set is not part of it yet.
 */
export function pictureSignature(f: FrameInput, format: string): number {
  const text = framePicture(f, 'main');
  const cam: Camera = f.cam;
  return hash(text.text + JSON.stringify([text.images.map((x) => x.i), cam, format, 0]));
}
