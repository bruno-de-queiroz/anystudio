import type { Camera } from './types';

export function sideOf(cam: Camera, turn = 0): 'front' | 'side' | 'back' {
  const d = Math.abs((((cam.yaw - turn) % 360) + 540) % 360 - 180);
  if (d >= 120) return 'back';
  if (d >= 60) return 'side';
  return 'front';
}
