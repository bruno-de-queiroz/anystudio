import { useState, type KeyboardEvent, type PointerEvent } from 'react';
import { addStep, FEWEST, inward, isRoom, moveCorner, moveWall, setLength, takeCorner, tidy, wallLength, type Corner } from '../../lib/stage';
import { Button, cx } from '../atoms';
import { NumberField } from '../molecules';

export interface RoomPlanProps {
  corners: Corner[];
  cameras: { x: number; z: number; way: number }[]; // where the pictures were taken: centimetres, and degrees to the right of the far wall
  busy?: boolean;
  onCorners: (corners: Corner[]) => void; // none: they are looked for in the pictures again
}

type Part = { wall: number } | { corner: number };

const AIR = 40; // centimetres around the room
const TALL = 360; // pixels
const ARROWS: Record<string, Corner> = { ArrowLeft: [-5, 0], ArrowRight: [5, 0], ArrowUp: [0, -5], ArrowDown: [0, 5] };

const moved = (loop: Corner[], part: Part, by: Corner) => ('wall' in part ? moveWall(loop, part.wall, by) : moveCorner(loop, part.corner, by));

/** The room from above. Its walls and corners are dragged to where they are, and nothing is painted before they are used. */
export function RoomPlan({ corners, cameras, busy, onCorners }: RoomPlanProps) {
  const [draft, setDraft] = useState<Corner[] | null>(null);
  const [picked, pick] = useState<Part | null>(null);
  const [held, hold] = useState<{ part: Part; from: Corner; loop: Corner[] } | null>(null);
  const loop = draft ?? corners;
  const spots = [...corners, ...cameras.map(({ x, z }) => [x, z])];
  const [left, right, top, low] = [0, 1].flatMap((axis) => [Math.min(...spots.map((q) => q[axis]!)) - AIR, Math.max(...spots.map((q) => q[axis]!)) + AIR]) as [number, number, number, number];
  const [wide, high] = [right - left, low - top];
  const unit = Math.max(wide, high * 1.6) / 100;
  const good = isRoom(tidy(loop));
  const wall = picked && 'wall' in picked ? picked.wall : undefined;
  const corner = picked && 'corner' in picked ? picked.corner : undefined;

  const spot = (e: PointerEvent<SVGSVGElement>): Corner => {
    const box = e.currentTarget.getBoundingClientRect();
    return [left + ((e.clientX - box.left) / box.width) * wide, top + ((e.clientY - box.top) / box.height) * high];
  };
  const change = (to: Corner[]) => {
    const clean = tidy(to);
    if (clean.length !== loop.length) pick(null);
    setDraft(clean);
  };
  const down = (e: PointerEvent<SVGSVGElement>) => {
    if (busy || e.button) return;
    const { wall: w, corner: c } = (e.target as SVGElement).dataset;
    const part = w ? { wall: Number(w) } : c ? { corner: Number(c) } : null;
    pick(part);
    if (!part) return;
    e.currentTarget.setPointerCapture?.(e.pointerId);
    hold({ part, from: spot(e), loop });
  };
  const move = (e: PointerEvent<SVGSVGElement>) => {
    if (!held) return;
    const [x, z] = spot(e);
    setDraft(moved(held.loop, held.part, [x - held.from[0], z - held.from[1]]));
  };
  const up = () => {
    if (!held) return;
    hold(null);
    if (draft) change(draft);
  };
  const key = (e: KeyboardEvent) => {
    const by = ARROWS[e.key];
    if (busy || !picked || !by) return;
    e.preventDefault();
    change(moved(loop, picked, by));
  };
  const use = (to: Corner[]) => {
    setDraft(null);
    pick(null);
    onCorners(to);
  };

  return (
    <section className="tw:mx-auto tw:mt-10 tw:flex tw:w-full tw:max-w-600 tw:flex-col tw:gap-8" aria-label="Plan of the room" data-plan="">
      <svg
        viewBox={`${left} ${top} ${wide} ${high}`}
        style={{ aspectRatio: `${wide} / ${high}`, maxWidth: (TALL * wide) / high }}
        className={cx('tw:mx-auto tw:w-full tw:touch-none tw:select-none tw:rounded-md tw:bg-field tw:outline-none', busy && 'tw:opacity-50')}
        tabIndex={0}
        role="group"
        aria-label="Walls and corners, seen from above"
        onPointerDown={down}
        onPointerMove={move}
        onPointerUp={up}
        onPointerCancel={up}
        onKeyDown={key}
      >
        <polygon points={loop.join(' ')} className={good ? 'tw:fill-acc' : 'tw:fill-bad'} fillOpacity={0.1} />
        {cameras.map(({ x, z, way }, k) => (
          <g key={k} transform={`translate(${x} ${z}) rotate(${way})`} className="tw:pointer-events-none">
            <path d={`M0 0L${-4 * unit} ${-7 * unit}H${4 * unit}Z`} className="tw:fill-dim" fillOpacity={0.35} />
            <circle r={1.6 * unit} className="tw:fill-dim" />
            <text transform={`rotate(${-way})`} textAnchor="middle" dominantBaseline="central" fontSize={2.2 * unit} className="tw:fill-bg">{k + 1}</text>
          </g>
        ))}
        {loop.map(([x, z], k) => {
          const [to, into] = [loop[(k + 1) % loop.length]!, inward(loop, k)];
          const line = { x1: x, y1: z, x2: to[0], y2: to[1] };
          return (
            <g key={k}>
              <line {...line} strokeWidth={0.7 * unit} strokeLinecap="round" className={cx('tw:pointer-events-none', !good ? 'tw:stroke-bad' : k === wall ? 'tw:stroke-ink' : 'tw:stroke-acc')} />
              <line {...line} stroke="transparent" strokeWidth={4 * unit} className={Math.abs(into[0]) > Math.abs(into[1]) ? 'tw:cursor-ew-resize' : 'tw:cursor-ns-resize'} data-wall={k} />
              <text x={(x + to[0]) / 2 + into[0] * 4.5 * unit} y={(z + to[1]) / 2 + into[1] * 2.8 * unit} textAnchor="middle" dominantBaseline="central" fontSize={2.4 * unit} className={cx('tw:pointer-events-none', k === wall ? 'tw:fill-ink' : 'tw:fill-dim')}>
                {(wallLength(loop, k) / 100).toFixed(2)}
              </text>
            </g>
          );
        })}
        {loop.map(([x, z], k) => (
          <g key={k}>
            <circle cx={x} cy={z} r={1.1 * unit} strokeWidth={0.4 * unit} className={cx('tw:pointer-events-none tw:stroke-acc', k === corner ? 'tw:fill-ink' : 'tw:fill-bg')} />
            <circle cx={x} cy={z} r={2.4 * unit} fill="transparent" className="tw:cursor-move" data-corner={k} />
          </g>
        ))}
      </svg>
      <div className="tw:flex tw:min-h-32 tw:flex-wrap tw:items-center tw:gap-8">
        {wall !== undefined && (
          <>
            <NumberField key={wall} inline label="This wall" unit="m" min={0.05} step={0.01} disabled={busy} value={Number((wallLength(loop, wall) / 100).toFixed(2))} onChange={(m) => m && m > 0 && setDraft(setLength(loop, wall, m * 100))} data-long="" />
            <Button icon="plus" disabled={busy} title="The second half of this wall stands further in the room" onClick={() => change(addStep(loop, wall))} data-a="planStep">
              Add a step
            </Button>
          </>
        )}
        {corner !== undefined && (
          <Button icon="x" disabled={busy || loop.length <= FEWEST} onClick={() => (pick(null), change(takeCorner(loop, corner)))} data-a="planOut">
            Take out corner
          </Button>
        )}
        {!picked && <small className="tw:text-dim">{good ? 'Drag a wall or a corner to where it is. Click a wall to type its length or to add a step. The numbers are the cameras of your views.' : 'These walls cross each other.'}</small>}
        <span className="tw:ml-auto tw:flex tw:gap-8">
          {!draft && (
            <Button disabled={busy} title="For a room that is no box: looks for its corners in the pictures. The width and the depth have to be right" onClick={() => use([])} data-a="planFind">
              Find the corners
            </Button>
          )}
          {draft && (
            <>
              <Button disabled={busy} onClick={() => (setDraft(null), pick(null))} data-a="planBack">
                Undo
              </Button>
              <Button variant="go" disabled={busy || !good} title="Paint the room with these walls" onClick={() => use(tidy(loop))} data-a="planUse">
                Use these walls
              </Button>
            </>
          )}
        </span>
      </div>
    </section>
  );
}
