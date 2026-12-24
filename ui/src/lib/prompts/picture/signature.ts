/* Whether a frame's picture is out of date: its signature changes when anything it is made from changes. */
import { framePicture } from './frame';
import type { Camera, FrameInput } from './types';

/** The same hash as the app used, so that a signature stays the same from one version to the next. */
export function hashText(s: string): number {
  let a = 0xdeadbeef;
  let b = 0x41c6ce57;
  for (const c of s) {
    const k = c.codePointAt(0)!;
    a = Math.imul(a ^ k, 2654435761);
    b = Math.imul(b ^ k, 1597334677);
  }
  a = Math.imul(a ^ (a >>> 16), 2246822507) ^ Math.imul(b ^ (b >>> 13), 3266489909);
  b = Math.imul(b ^ (b >>> 16), 2246822507) ^ Math.imul(a ^ (a >>> 13), 3266489909);
  return 4294967296 * (2097151 & b) + (a >>> 0);
}

/**
 * The signature of a frame's picture: its text, its references, its camera and the format. A
 * picture made with another signature is out of date. The 3D set is not part of it yet.
 */
export function pictureSignature(f: FrameInput, format: string): number {
  const text = framePicture(f, 'main');
  const cam: Camera = f.cam;
  return hashText(text.text + JSON.stringify([text.images.map((x) => x.i), cam, format, 0]));
}
