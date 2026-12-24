import type { FloorRoom } from '../../../lib/rooms';
import type { Tool } from './planDraw';

type Point = readonly [number, number];
type Size = { width: number; height: number };

const AIM_PX = 12;
const SMALLEST_PX = 6;
const STEP_PX = 8;
const TURN_DEG = 5;
const FURNITURE_M = 0.9;

export const pointOn = (canvas: HTMLCanvasElement, at: { clientX: number; clientY: number }): Point => {
  const b = canvas.getBoundingClientRect();
  return [
    Math.max(0, Math.min(canvas.width - 1, ((at.clientX - b.left) / b.width) * canvas.width)),
    Math.max(0, Math.min(canvas.height - 1, ((at.clientY - b.top) / b.height) * canvas.height)),
  ];
};

export const pressed = (room: FloorRoom, tool: Tool, [x, y]: Point): FloorRoom =>
  tool === 'cam' ? { ...room, x: Math.round(x), y: Math.round(y) } : room;

export function dragged(start: FloorRoom, tool: Tool, from: Point, to: Point): FloorRoom | undefined {
  if (tool === 'cam') {
    if (Math.hypot(to[0] - from[0], to[1] - from[1]) <= AIM_PX) return undefined;
    const a = Math.round((Math.atan2(to[1] - from[1], to[0] - from[0]) * 180) / Math.PI + 360) % 360;
    return { ...pressed(start, tool, from), a };
  }
  const r = [Math.min(from[0], to[0]), Math.min(from[1], to[1]), Math.max(from[0], to[0]), Math.max(from[1], to[1])].map(Math.round) as unknown as [number, number, number, number];
  if (r[2] - r[0] < SMALLEST_PX || r[3] - r[1] < SMALLEST_PX) return undefined;
  return tool === 'box' ? { ...start, boxes: [...start.boxes, { n: '', h: FURNITURE_M, r }] } : { ...start, rub: [...start.rub, r] };
}

const ARROWS: Record<string, Point> = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };

export function keyed(room: FloorRoom, key: string, shift: boolean, { width, height }: Size): FloorRoom | undefined {
  const k = ARROWS[key];
  if (!k) return undefined;
  if (shift) return { ...room, a: (room.a + (k[0] || k[1]) * TURN_DEG + 360) % 360 };
  return {
    ...room,
    x: Math.max(0, Math.min(width - 1, room.x + k[0] * STEP_PX)),
    y: Math.max(0, Math.min(height - 1, room.y + k[1] * STEP_PX)),
  };
}
