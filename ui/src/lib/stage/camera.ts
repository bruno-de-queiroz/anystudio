/* What a camera is to its place: the camera of the picture, how far it has moved, and the moves of the gestures */
import { lensOf } from '../poses';
import { clamp, type Size } from '../shared';
import { hash } from './hash';
import type { Camera, ScenePlace, StageFigure, StageScene } from './types';

export const aspectOf = (size: Size): number => size.width / size.height;

/* a studio view is wide, whatever the film is */
const STUDIO_ASPECT = 1.75;

/** The size of the view on screen for a canvas of this width. */
export function viewSize(scene: StageScene, width = 960): Size {
  return { width, height: Math.round(width / (scene.studio ? STUDIO_ASPECT : aspectOf(scene.format))) };
}

/* the camera of the picture itself: then the picture needs no first step */
export function homeCam(c: Camera, home: Camera): boolean {
  return (
    (['yaw', 'pitch', 'dist', 'lens', 'ty'] as const).every(
      (k) => Math.abs((c[k] ?? 1) - (home[k] ?? 1)) < 0.6 * (k === 'dist' || k === 'ty' ? 0.1 : 1),
    ) &&
    !c.tx &&
    !c.tz
  );
}

/** The view is the picture of the place: the same camera, and a picture of about the film's aspect. */
export function atHome(scene: StageScene, picture: HTMLImageElement | null): boolean {
  return (
    !!scene.place &&
    !!picture &&
    homeCam(scene.camera, scene.place.cam) &&
    Math.abs(picture.naturalWidth / picture.naturalHeight / aspectOf(scene.format) - 1) < 0.06
  );
}

/* names the empty place as painted from this camera. format: the name of the film's format */
export function plateKey(place: Pick<ScenePlace, 'id'>, c: Camera, format: string): number {
  return hash(JSON.stringify([place.id, c.yaw, c.pitch, c.dist, c.lens, c.ty, c.tx || 0, c.tz || 0, format]));
}

/* dragging the empty view looks around */
export function orbit(c: Camera, dx: number, dy: number): Camera {
  return {
    ...c,
    yaw: Math.round((c.yaw - dx * 0.3 + 360) % 360),
    pitch: Math.round(clamp(c.pitch + dy * 0.2, -10, 60)),
  };
}

/* Shift: the eye moves sideways, up and down, and keeps looking the same way. width and height: of the view on screen */
export function slide(c: Camera, dx: number, dy: number, width: number, height: number): Camera {
  const L = lensOf(c, width, height);
  const k = c.dist / L.scale;
  const x = -dx * k;
  const y = clamp((c.ty ?? 0.95) + dy * k, 0.2, 3);
  return {
    ...c,
    tx: +clamp((c.tx || 0) + L.right[0] * x, -8, 8).toFixed(3),
    tz: +clamp((c.tz || 0) + L.right[2] * x, -8, 8).toFixed(3),
    ty: +y.toFixed(3),
  };
}

export function zoom(c: Camera, wheel: number): Camera {
  return { ...c, dist: +clamp(c.dist * Math.exp(clamp(wheel, -120, 120) * 0.0012), 0.8, 12).toFixed(2) };
}

/* "Look here": the same eye, turned to a figure */
export function aimAt(c: Camera, p: StageFigure): Camera {
  const e = lensOf(c, 16, 9).eye;
  const ty = (p.y || 0) + p.h * 0.7;
  const d: [number, number] = [e[0] - p.x, e[2] - p.z];
  const n = Math.hypot(...d);
  const pitch = Math.round(clamp((Math.atan2((e[1] - ty) / 0.75, n) * 180) / Math.PI, -10, 60));
  return {
    ...c,
    tx: p.x,
    tz: p.z,
    ty: +ty.toFixed(2),
    yaw: Math.round(((Math.atan2(...d) * 180) / Math.PI + 360) % 360),
    pitch,
    dist: +Math.max(0.8, n / Math.cos((pitch * Math.PI) / 180)).toFixed(2),
  };
}
