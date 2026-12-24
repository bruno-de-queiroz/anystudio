import type { PersonFacts, SceneFacts, ThingFacts } from '../lib/prompts/picture';
import {
  armWords, headOf, JOINT, jointsOf, lensOf, len, placeFigure, poseOf, poseWords, sub, type Figure, type Joints, type Vec3,
} from '../lib/poses';
import { castOf, headSeen, hiddenBy, legsHidden, onFloor, seenAs, skeletonIn, type Resources, type Spot, type StageScene } from '../lib/stage';

const IN_FRONT = 0.15;
const HAND_REACH_M = 0.3;

const LEG_SEGMENTS = [[JOINT.rightHip, JOINT.rightKnee], [JOINT.leftHip, JOINT.leftKnee]] as const;

function liftsClothes(J: Joints): boolean {
  const legUp = LEG_SEGMENTS.some(([hip, knee]) => J[hip]![1] - J[knee]![1] < 0.8 * len(sub(J[hip]!, J[knee]!)));
  return legUp || [JOINT.rightHand, JOINT.leftHand].some((hand) => J[hand]![1] > J[JOINT.neck]![1] - 0.12);
}

function poseSeen(scene: StageScene, p: Figure & { say?: string }): string {
  const said = p.say?.replace(/[.\s]+$/, '');
  const own = p.j ? poseWords(jointsOf(p)) : poseOf(p.ps).words;
  const tail = p.j && said ? `. The pose in words: ${said}` : '';
  const lens = lensOf(scene.camera, 16, 9);
  const place = placeFigure(p);
  const x = (joint: number) => lens.toScreen(place(jointsOf(p)[joint]!));
  const left = x(JOINT.leftShoulder);
  const right = x(JOINT.rightShoulder);
  if (Math.abs(left[0] - right[0]) < (0.04 * p.h * lens.scale) / left[2]) return own + tail;
  const sided = own.replace(/\bthe (left|right) (arm|hand|leg|knee|foot)\b/g, (_m, side: string, part: string) => {
    const shown = (side === 'left') === left[0] > right[0] ? 'right' : 'left';
    return `the ${part} on the ${shown} side of the picture`;
  });
  return sided + tail;
}

function poseText(scene: StageScene, p: Figure): string {
  const words = poseSeen(scene, p);
  if (!p.j) return words;
  const lens = lensOf(scene.camera, 16, 9);
  const place = placeFigure(p);
  const J = jointsOf(p);
  const x = (joint: number) => lens.toScreen(place(J[joint]!))[0];
  const rightmost = x(JOINT.rightHand) > x(JOINT.leftHand) ? JOINT.rightHand : JOINT.leftHand;
  const arms = armWords(J, (hand) => `the arm on the ${JOINT[hand] === rightmost ? 'right' : 'left'} side of the picture`);
  const plain = words.replace(/, with (the arm on the \w+ side of the picture|the \w+ arm|both arms) raised/, '');
  return plain + (arms ? `; ${arms}` : '');
}

function personFacts(scene: StageScene, res: Resources, q: Spot, W: number, H: number): PersonFacts {
  const p = q.p;
  const lens = lensOf(scene.camera, W, H);
  const J = jointsOf(p);
  const screen = J.map((v) => lens.toScreen(placeFigure(p)(v)));
  const cover = hiddenBy(scene, res, p, W, H);
  const front = screen.filter((c) => c[2] > IN_FRONT);
  const shown = screen.filter((c, i) => c[2] > IN_FRONT && !cover.has(i));
  const xs = shown.map((c) => c[0] / W);
  const ys = shown.map((c) => c[1] / H);
  const across = front.map((c) => c[0] / W);
  const seen = seenAs(scene.camera, p);
  const hips = cover.has(JOINT.rightHip) && cover.has(JOINT.leftHip);
  return {
    id: q.a.name,
    heightM: p.h,
    centreX: (q.x + q.w / 2) / W,
    depthM: q.z,
    floor: [p.x, p.z],
    standDepthM: lens.toScreen([p.x, (p.y || 0) + 0.5, p.z])[2],
    turnDeg: seen.angle,
    looks: seen.left ? 'left' : 'right',
    liftsClothes: liftsClothes(J),
    hidden: legsHidden(cover) ? (hips ? 'hips' : 'legs') : 'none',
    onFloor: onFloor(scene, res, p, W, H),
    seen: { middleX: xs.reduce((a, b) => a + b, 0) / xs.length, topY: Math.min(...ys), bottomY: Math.max(...ys) },
    span: [Math.min(...across), Math.max(...across)],
    pose: poseText(scene, p),
    head: { neckDeg: headOf(J).az, awayDeg: headSeen(scene.camera, p).toCamera, elevationDeg: headOf(J).el },
  };
}

function holder(people: Spot[], thing: Spot): string | undefined {
  const at: Vec3 = [thing.p.x, (thing.p.y || 0) + thing.p.h / 2, thing.p.z];
  const hands = people.flatMap((o) =>
    [JOINT.rightHand, JOINT.leftHand].map((hand) => ({ id: o.a.name, d: len(sub(placeFigure(o.p)(jointsOf(o.p)[hand]!), at)) })),
  );
  const near = hands.sort((a, b) => a.d - b.d)[0];
  return near && near.d < HAND_REACH_M ? near.id : undefined;
}

export interface FactsInput {
  scene: StageScene;
  res: Resources;
  width: number;
  height: number;
  place: string;
  around?: Record<string, string>;
}

export function factsOf({ scene, res, width: W, height: H, place, around }: FactsInput): SceneFacts {
  const cast = castOf(scene, res, W, H);
  const things = [...cast.big, ...cast.small].map((q): ThingFacts => {
    const heldBy = holder(cast.P, q);
    return {
      id: q.a.name,
      heightM: q.p.h,
      centreX: (q.x + q.w / 2) / W,
      centreY: (q.y + q.h / 2) / H,
      tiny: cast.small.includes(q),
      ...(heldBy && { heldBy }),
    };
  });
  return {
    place,
    people: cast.P.map((q) => personFacts(scene, res, q, W, H)),
    things,
    around,
    joints: skeletonIn(scene, res, cast.P, W, H),
  };
}
