import type { PersonFacts, SceneFacts } from '../lib/prompts/picture';
import { JOINT, jointsOf, len, lensOf, sub, type Joints } from '../lib/poses';
import { castOf, seenAs, skeletonIn, type Resources, type Spot, type StageScene } from '../lib/stage';

const LEG_SEGMENTS = [[JOINT.rightHip, JOINT.rightKnee], [JOINT.leftHip, JOINT.leftKnee]] as const;

function liftsClothes(J: Joints): boolean {
  const legUp = LEG_SEGMENTS.some(([hip, knee]) => J[hip]![1] - J[knee]![1] < 0.8 * len(sub(J[hip]!, J[knee]!)));
  return legUp || [JOINT.rightHand, JOINT.leftHand].some((hand) => J[hand]![1] > J[JOINT.neck]![1] - 0.12);
}

const CHILD_M = 1.35;

function personFacts(scene: StageScene, q: Spot, W: number, H: number, faces: string[]): PersonFacts {
  const seen = seenAs(scene.camera, q.p);
  return {
    id: q.a.name,
    centreX: (q.x + q.w / 2) / W,
    turnDeg: seen.angle,
    looks: seen.left ? 'left' : 'right',
    face: faces.includes(q.a.name),
    tall: (q.p.h * lensOf(scene.camera, W, H).scale) / q.z / H,
    child: q.p.h < CHILD_M,
    liftsClothes: liftsClothes(jointsOf(q.p)),
  };
}

export interface FactsInput {
  scene: StageScene;
  res: Resources;
  width: number;
  height: number;
  place: string;
  faces: string[];
}

export function factsOf({ scene, res, width: W, height: H, place, faces }: FactsInput): SceneFacts {
  const cast = castOf(scene, res, W, H);
  return {
    place,
    people: cast.P.map((q) => personFacts(scene, q, W, H, faces)),
    things: [...cast.big, ...cast.small].map((q) => ({ id: q.a.name, tiny: cast.small.includes(q) })),
    joints: skeletonIn(scene, res, cast.P, W, H),
  };
}
