import { FILM_WIDTH_MM, type Point } from '../shared';
import { UNSET_TY_SHARE } from './constants';
import type { CameraPose } from './types';

export function cameraSpot(cam: CameraPose): Point {
  const yaw = (cam.yaw * Math.PI) / 180;
  const groundDistance = cam.dist * Math.cos((cam.pitch * Math.PI) / 180);
  const sideShare = cam.ty == null ? UNSET_TY_SHARE : 1;
  return [groundDistance * Math.sin(yaw) * sideShare, groundDistance * Math.cos(yaw)];
}

export function cameraWedge(apex: Point, aim: Point, lens: number, length: number): [Point, Point, Point] {
  const [ax, ay] = apex;
  const direction = Math.atan2(aim[1] - ay, aim[0] - ax);
  const halfAngle = Math.atan(FILM_WIDTH_MM / 2 / lens);
  return [
    apex,
    [ax + length * Math.cos(direction - halfAngle), ay + length * Math.sin(direction - halfAngle)],
    [ax + length * Math.cos(direction + halfAngle), ay + length * Math.sin(direction + halfAngle)],
  ];
}
