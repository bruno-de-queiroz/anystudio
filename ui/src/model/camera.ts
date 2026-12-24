/* A camera in words, as words() in app.js says it. */
import type { Camera } from '../lib/poses';

const SIDES = ['front view', 'front-right quarter view', 'right side view', 'back-right quarter view', 'back view',
  'back-left quarter view', 'left side view', 'front-left quarter view'];

/** `aspect` is the film's width over its height. */
export function cameraWords(c: Camera, aspect = 16 / 9): string {
  const zoom = (c.lens / c.dist / 5.35 - 1) / 0.0875;
  const side = SIDES[Math.floor(((((c.yaw % 360) + 360) % 360) + 22.5) / 45) % 8]!;
  const height = c.pitch < -15 ? 'low-angle shot' : c.pitch < 15 ? 'eye-level shot' : c.pitch < 45 ? 'elevated shot' : 'high-angle shot';
  // a camera that was moved says how much it takes in; else the lens and the distance do
  const seen = (Math.min(20.25, 36 / aspect) * c.dist) / c.lens;
  const shot =
    c.ty != null
      ? seen > 2.6 ? 'wide shot' : seen > 1.4 ? 'full shot' : seen > 0.7 ? 'medium shot' : 'close-up'
      : zoom < 2 ? 'wide shot' : zoom < 6 ? 'medium shot' : 'close-up';
  return `${side}, ${height}, ${shot}`;
}
