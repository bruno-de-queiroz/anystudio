import { lensOf } from '../poses';
import { clamp, type Size } from '../shared';
import { hash } from './hash';
import type { Camera, RoomProp, ScenePlace, StageFigure, StageScene } from './types';

export const aspectOf = (size: Size): number => size.width / size.height;

const STUDIO_ASPECT = 1.75;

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

export function atHome(scene: StageScene, picture: HTMLImageElement | null): boolean {
  return (
    !!scene.place &&
    !!picture &&
    homeCam(scene.camera, scene.place.cam) &&
    Math.abs(picture.naturalWidth / picture.naturalHeight / aspectOf(scene.format) - 1) < 0.06
  );
}

const DRAWING = 2; // one more when props are drawn in another way: every kept view of a place with props is then made again

export function plateKey(place: Pick<ScenePlace, 'id' | 'pano' | 'sharp'> & { props?: Omit<RoomProp, 'url'>[] }, c: Camera, format: string): string {
  return String(hash(JSON.stringify([place.id, c.yaw, c.pitch, c.dist, c.lens, c.ty, c.tx || 0, c.tz || 0, format, ...(place.pano ? [place.pano] : []), ...(place.sharp ? [place.sharp] : []), ...(place.props ?? []).map((q) => [q.id, q.x, q.z, q.t, q.h, ...(q.solid ? [q.solid.by ?? 1, DRAWING] : [])])])));
}

export function orbit(c: Camera, dx: number, dy: number): Camera {
  return {
    ...c,
    yaw: Math.round((c.yaw - dx * 0.3 + 360) % 360),
    pitch: Math.round(clamp(c.pitch + dy * 0.2, -10, 60)),
  };
}

/** The camera stays on its spot and looks another way, as in a panorama. */
export function turnTo(c: Camera, yaw: number, pitch: number): Camera {
  const next = { ...c, yaw: +((yaw + 720) % 360).toFixed(1), pitch: +clamp(pitch, -40, 60).toFixed(1) };
  const was = lensOf(c, 16, 9).eye;
  const now = lensOf(next, 16, 9).eye;
  const by = (i: 0 | 1 | 2) => was[i] - now[i];
  return { ...next, tx: +((c.tx || 0) + by(0)).toFixed(3), ty: +((c.ty ?? 0.95) + by(1)).toFixed(3), tz: +((c.tz || 0) + by(2)).toFixed(3) };
}

export const turnHere = (c: Camera, dx: number, dy: number): Camera => turnTo(c, c.yaw + dx * 0.2, c.pitch - dy * 0.15);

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
