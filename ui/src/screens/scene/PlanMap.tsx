/* The scene from above: the floor plan under the cameras and people, each frame as a button on its camera. */
import { useMemo, useRef, type PointerEvent as ReactPointerEvent } from 'react';
import { Button, type DataProps } from '../../components/atoms';
import {
  arrowStep,
  cameraWedge,
  DEFAULT_AREA_M,
  groupPeople,
  isLabelOnLeft,
  WEDGE_LENGTH_BIG,
  type PlacedPlan,
  type PlanLayout,
  type PlanPose,
  type PlanView,
} from '../../lib/plan';
import { beginPlanDrag } from './planDrag';
import { MAP_SIZE, planTransform, type MapFrame } from './planGeometry';

export interface PlanMapProps extends DataProps {
  layout: PlanLayout;
  frames: MapFrame[];
  /** The plan, or none for the default room. */
  plan?: PlacedPlan;
  /** The picture of the plan, as a browser address. */
  planSrc?: string;
  /** Shows the handles of the plan: move, size and turn. */
  editing: boolean;
  onOpenFrame: (frame: number) => void;
  /** A mouse drag ended: the new pose of the plan, stored as one step. */
  onCommit: (pose: PlanPose) => void;
  /** An arrow key moved the plan, in metres; onNudgeEnd when the field of keys is left. */
  onNudge: (dx: number, dy: number) => void;
  onNudgeEnd: () => void;
}

const poseOf = (plan: PlacedPlan): PlanPose => ({ x: plan.x, y: plan.y, w: plan.w, r: plan.r });
const HANDLE = '#f2ff59';
/** The corners of the picture, as signs of its half width and height. */
const CORNERS: [number, number][] = [
  [-1, -1],
  [1, -1],
  [1, 1],
  [-1, 1],
];

/** The plan as a group: its picture centred on the origin, so one transform moves, turns and scales it. */
function PlanGroup({ plan, view, src, editing, onNudge, onNudgeEnd }: {
  plan: PlacedPlan;
  view: PlanView;
  src?: string;
  editing: boolean;
  onNudge: (dx: number, dy: number) => void;
  onNudgeEnd: () => void;
}) {
  const w = plan.w * view.scale;
  const h = w * plan.a;
  return (
    <g data-plan="" transform={planTransform(poseOf(plan), view)}>
      <image href={src} x={-w / 2} y={-h / 2} width={w} height={h} preserveAspectRatio="none" opacity={editing ? 0.8 : 0.6} />
      {editing && (
        <>
          <rect
            data-pl="move"
            x={-w / 2}
            y={-h / 2}
            width={w}
            height={h}
            fill="transparent"
            tabIndex={0}
            role="img"
            aria-label="Floor plan. Drag or use the arrow keys to move it"
            onKeyDown={(e) => {
              const step = arrowStep(e.key);
              if (!step) return;
              e.preventDefault();
              e.stopPropagation();
              onNudge(step[0], step[1]);
            }}
            onBlur={onNudgeEnd}
          />
          {CORNERS.map(([u, v]) => (
            <rect key={`${u}${v}`} data-pl="size" x={(u * w) / 2 - 4} y={(v * h) / 2 - 4} width={8} height={8} rx={1.5} fill={HANDLE}>
              <title>Drag to resize</title>
            </rect>
          ))}
          <line x1={0} y1={-h / 2} x2={0} y2={-h / 2 + 16} stroke={HANDLE} />
          <circle data-pl="turn" cx={0} cy={-h / 2 + 18} r={5} fill={HANDLE}>
            <title>Drag to turn</title>
          </circle>
        </>
      )}
    </g>
  );
}

/** The room of the map when no floor plan is chosen: the area that the map is fitted to. */
function DefaultRoom({ view }: { view: PlanView }) {
  const [x0, z0] = view.toMap(...DEFAULT_AREA_M[0]!);
  const [x1, z1] = view.toMap(...DEFAULT_AREA_M[1]!);
  return <rect x={x0} y={z0} width={x1 - x0} height={z1 - z0} fill={'#2b2c30'} />;
}

export function PlanMap({ layout, frames, plan, planSrc, editing, onOpenFrame, onCommit, onNudge, onNudgeEnd, ...rest }: PlanMapProps) {
  const svg = useRef<SVGSVGElement>(null);
  const { view } = layout;
  const people = useMemo(() => groupPeople(layout.frames), [layout.frames]);
  const [W, H] = [MAP_SIZE.width, MAP_SIZE.height];

  const press = (e: ReactPointerEvent<SVGSVGElement>) => {
    if (!editing || !plan || !svg.current) return;
    beginPlanDrag(e, { svg: svg.current, pose: poseOf(plan), view, commit: onCommit });
  };

  return (
    <div className="tw:relative tw:mx-auto tw:w-full" {...rest}>
      <svg ref={svg} viewBox={`0 0 ${W} ${H}`} className="tw:block tw:h-auto tw:w-full tw:rounded-md" role={editing ? 'group' : 'img'} aria-label="Floor plan with camera positions" onPointerDown={press}>
        <rect width={W} height={H} fill="#1c1d1f" />
        {plan ? <PlanGroup plan={plan} view={view} src={planSrc} editing={editing} onNudge={onNudge} onNudgeEnd={onNudgeEnd} /> : <DefaultRoom view={view} />}
        <g pointerEvents={editing ? 'none' : undefined}>
          {layout.frames.map((f, i) => {
            const apex = view.toMap(...f.camera);
            const aim = view.toMap(...f.aim);
            const wedge = cameraWedge(apex, aim, frames[i]?.lens ?? 35, WEDGE_LENGTH_BIG);
            return <polygon key={frames[i]?.id ?? i} points={wedge.map((p) => p.join(',')).join(' ')} fill={HANDLE} opacity={0.5} />;
          })}
          {people.map((g, i) => {
            const [x, y] = view.toMap(...g.at);
            const left = isLabelOnLeft(people, i);
            return (
              <g key={`${g.name}${i}`}>
                <circle cx={x} cy={y} r={6} fill="#c9cad0" stroke="#1c1d1f" />
                {g.label && (
                  <text x={left ? x - 9 : x + 9} y={y - 5} fontSize={5} fill="#fff" textAnchor={left ? 'end' : undefined}>
                    {g.label}
                  </text>
                )}
              </g>
            );
          })}
        </g>
      </svg>
      {layout.frames.map((f, i) => {
        const [a, b] = view.toMap(...f.camera);
        const id = frames[i]?.id;
        if (id === undefined) return null;
        return (
          <Button
            key={id}
            small
            className="tw:absolute tw:-translate-1/2"
            style={{ left: `${(a / W) * 100}%`, top: `${(b / H) * 100}%` }}
            data-pk="frame"
            data-id={id}
            aria-label={`Frame ${f.number}`}
            onClick={() => onOpenFrame(id)}
          >
            {f.number}
          </Button>
        );
      })}
    </div>
  );
}
