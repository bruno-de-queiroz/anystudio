import {
  drawRoomView, firstCamera, readPlan, rubPlan, type BoxSeen, type FloorRoom, type RoomBox, type RoomPlan,
} from '../lib/rooms';
import { context2d, newCanvas } from '../lib/stage/canvas';
import type { FurnitureFacts } from '../lib/prompts/picture';

const MOST_SIDE_PX = 1800;

export interface LoadedPlan {
  plan: RoomPlan;
  picture: HTMLCanvasElement;
}

async function read(url: string, width: number): Promise<LoadedPlan> {
  const image = new Image();
  image.src = url;
  await image.decode();
  const k = Math.min(1, MOST_SIDE_PX / image.naturalWidth, MOST_SIDE_PX / image.naturalHeight);
  const picture = newCanvas(Math.round(image.naturalWidth * k), Math.round(image.naturalHeight * k));
  const g = picture.getContext('2d', { willReadFrequently: true })!;
  g.fillStyle = '#fff';
  g.fillRect(0, 0, picture.width, picture.height);
  g.drawImage(image, 0, 0, picture.width, picture.height);
  const pixels = g.getImageData(0, 0, picture.width, picture.height).data;
  return { plan: readPlan(pixels, picture.width, picture.height, width), picture };
}

let last: { key: string; loaded: Promise<LoadedPlan> } | undefined;

export function loadPlan(url: string, width = 0): Promise<LoadedPlan> {
  const key = `${url}|${width}`;
  if (last?.key === key) return last.loaded;
  const entry = { key, loaded: read(url, width) };
  entry.loaded.catch(() => void (last === entry && (last = undefined)));
  last = entry;
  return entry.loaded;
}

export const startRoom = (plan: RoomPlan): FloorRoom => ({ ...firstCamera(plan), m: 0, boxes: [], rub: [] });

export function blockView(plan: RoomPlan, room: FloorRoom, width: number, height: number): { canvas: HTMLCanvasElement; seen: readonly BoxSeen[] } {
  const boxes = room.boxes.map((b): RoomBox => [...b.r, b.h]);
  const { pixels, seen } = drawRoomView(rubPlan(plan, room.rub), room, boxes, width, height);
  const canvas = newCanvas(width, height);
  const g = context2d(canvas);
  const image = g.createImageData(width, height);
  image.data.set(pixels);
  g.putImageData(image, 0, 0);
  return { canvas, seen };
}

export const furnitureOf = (room: FloorRoom, seen: readonly BoxSeen[]): FurnitureFacts[] =>
  room.boxes.map((b, n) => ({
    name: b.n,
    x: seen[n]!.x,
    share: seen[n]!.share,
    distance: Math.hypot((b.r[0] + b.r[2]) / 2 - room.x, (b.r[1] + b.r[3]) / 2 - room.y),
  }));
