import { DOOR, GLASS, rubPlan, WALL, type FloorRoom } from '../../../lib/rooms';
import { context2d } from '../../../lib/stage/canvas';
import { blockView, type LoadedPlan } from '../../../stage/plan';

export type Tool = 'cam' | 'box' | 'rub';

export const TOOLS: { id: Tool; label: string; title: string }[] = [
  { id: 'cam', label: 'Camera', title: 'Click where the camera stands, and drag to where it looks' },
  { id: 'box', label: 'Add furniture', title: 'Drag over a piece of furniture on the plan' },
  { id: 'rub', label: 'Rub out', title: 'Drag over something that is not a wall' },
];

const INKS: Record<number, readonly number[]> = { [WALL]: [40, 44, 48], [GLASS]: [40, 130, 255], [DOOR]: [255, 150, 40] };
const SHOWN_WIDTH_PX = 900;
const LOOK_REACH_PX = 170;
const HALF_FILM_MM = 18;

export function drawPlan(canvas: HTMLCanvasElement, { plan, picture }: LoadedPlan, room: FloorRoom) {
  const rubbed = rubPlan(plan, room.rub);
  const z = plan.width / SHOWN_WIDTH_PX;
  canvas.width = plan.width;
  canvas.height = plan.height;
  const g = context2d(canvas);
  g.drawImage(picture, 0, 0);
  const image = g.getImageData(0, 0, plan.width, plan.height);
  for (let i = 0; i < rubbed.labels.length; i++) {
    const ink = INKS[rubbed.labels[i]!];
    if (ink) image.data.set(ink, i * 4);
  }
  g.putImageData(image, 0, 0);
  g.font = `600 ${22 * z}px sans-serif`;
  g.lineWidth = 2.5 * z;
  room.boxes.forEach((b, k) => {
    const [x0, y0, x1, y1] = b.r;
    g.fillStyle = '#dcb878b0';
    g.strokeStyle = '#8a6420';
    g.fillRect(x0, y0, x1 - x0, y1 - y0);
    g.strokeRect(x0, y0, x1 - x0, y1 - y0);
    g.fillStyle = '#2a1c00';
    g.fillText(String(k + 1), x0 + 5 * z, y0 + 22 * z);
  });
  const angle = (room.a * Math.PI) / 180;
  const half = Math.atan(HALF_FILM_MM / room.mm);
  const reach = LOOK_REACH_PX * z;
  g.fillStyle = '#e0203040';
  g.beginPath();
  g.moveTo(room.x, room.y);
  g.arc(room.x, room.y, reach, angle - half, angle + half);
  g.fill();
  g.fillStyle = '#d01828';
  g.beginPath();
  g.arc(room.x, room.y, 11 * z, 0, 7);
  g.fill();
  g.strokeStyle = '#d01828';
  g.beginPath();
  g.moveTo(room.x, room.y);
  g.lineTo(room.x + reach * Math.cos(angle), room.y + reach * Math.sin(angle));
  g.stroke();
}

export function drawPreview(canvas: HTMLCanvasElement, { plan }: LoadedPlan, room: FloorRoom, [width, height]: [number, number]) {
  canvas.width = width;
  canvas.height = height;
  context2d(canvas).drawImage(blockView(plan, room, width, height).canvas, 0, 0);
}

export function saysAbout({ plan }: LoadedPlan, room: FloorRoom, tool: Tool): string {
  if (!plan.wallsFound) return 'No thick outer walls were found. Type the width, or use a plan with filled walls.';
  if (rubPlan(plan, room.rub).labels[(room.y | 0) * plan.width + (room.x | 0)] === WALL) return 'The camera stands in a wall. Move it into a room.';
  return TOOLS.find((t) => t.id === tool)!.title;
}
