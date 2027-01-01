import type { PersonFacts, SceneFacts, ThingFacts } from '../lib/prompts/picture';
import { dot, figureWords, JOINT, jointsOf, len, lensOf, placeFigure, sub, type Joints, type Vec3 } from '../lib/poses';
import { castOf, closedRoom, propsSeen, seenAs, seesWindow, skeletonIn, surfacesSeen, type Resources, type Spot, type StageScene } from '../lib/stage';

const LEG_SEGMENTS = [[JOINT.rightHip, JOINT.rightKnee], [JOINT.leftHip, JOINT.leftKnee]] as const;

function liftsClothes(J: Joints): boolean {
  const legUp = LEG_SEGMENTS.some(([hip, knee]) => J[hip]![1] - J[knee]![1] < 0.8 * len(sub(J[hip]!, J[knee]!)));
  return legUp || [JOINT.rightHand, JOINT.leftHand].some((hand) => J[hand]![1] > J[JOINT.neck]![1] - 0.12);
}

const CHILD_M = 1.35;

function cutOff(scene: StageScene, q: Spot, W: number, H: number): PersonFacts['cut'] {
  const lens = lensOf(scene.camera, W, H);
  const J = jointsOf(q.p).map(placeFigure(q.p)).map(lens.toScreen);
  const below = (...points: number[]) => points.every((i) => J[i]![2] < 0.15 || J[i]![1] > H);
  if (below(JOINT.rightHip, JOINT.leftHip)) return 'chest';
  return below(JOINT.rightAnkle, JOINT.leftAnkle) ? 'legs' : '';
}

/* the lines of the pose with enough of the place around them for hair, coat and shadow */
function partOf(scene: StageScene, res: Resources, q: Spot, W: number, H: number): PersonFacts['at'] {
  const [figure] = skeletonIn(scene, res, [q], W, H);
  const points = figure!.to.filter((_, i) => !figure!.hide.includes(i));
  const inside = (i: 0 | 1, size: number) => points.map((v) => Math.min(size, Math.max(0, v[i])));
  const [X, Y] = [inside(0, W), inside(1, H)];
  if (!points.length) return [0, 0, W, H];
  const [top, bottom] = [Math.min(...Y), Math.max(...Y)];
  const room = Math.max(0.22 * (bottom - top), W / 32);
  const high = bottom - top + 2 * room;
  const middle = (Math.min(...X) + Math.max(...X)) / 2;
  const wide = Math.max(Math.max(...X) - Math.min(...X) + 2.4 * room, 0.75 * high);
  const [x, y] = [Math.max(0, middle - wide / 2), Math.max(0, top - room)].map(Math.floor) as [number, number];
  return [x, y, Math.min(W, Math.ceil(middle + wide / 2)) - x, Math.min(H, Math.ceil(bottom + room)) - y];
}

function personFacts(scene: StageScene, res: Resources, q: Spot, W: number, H: number): PersonFacts {
  const seen = seenAs(scene.camera, q.p);
  const cut = cutOff(scene, q, W, H);
  return {
    id: q.a.name,
    turnDeg: seen.angle,
    looks: seen.left ? 'left' : 'right',
    at: cut === 'chest' ? [0, 0, W, H] : partOf(scene, res, q, W, H),
    cut,
    child: q.p.h < CHILD_M,
    liftsClothes: liftsClothes(jointsOf(q.p)),
    pose: cut === 'chest' ? '' : figureWords(q.p, lensOf(scene.camera, W, H)),
  };
}

const REACH_M = 0.25;
const DEEP_M = 0.5; // toward the camera and away from it, where nobody sees that the hand is beside it

/* whose hands are at the thing, somewhere between its foot and its top */
function heldBy(people: Spot[], thing: Spot, forward: Vec3): ThingFacts['held'] {
  for (const person of people) {
    const [right, left] = [JOINT.rightHand, JOINT.leftHand].map((hand) => isAt(person, hand, thing, forward));
    if (right || left) return { by: person.a.name, hand: right && left ? 'hands' : right ? 'right hand' : 'left hand' };
  }
  return undefined;
}

function isAt(person: Spot, hand: number, { p }: Spot, forward: Vec3): boolean {
  const [x, y, z] = placeFigure(person.p)(jointsOf(person.p)[hand]!);
  const foot = p.y || 0;
  const off: Vec3 = [x - p.x, y - Math.min(foot + p.h, Math.max(foot, y)), z - p.z];
  const deep = dot(off, forward);
  const beside = Math.sqrt(Math.max(0, len(off) ** 2 - deep ** 2));
  return len(off) < REACH_M || (foot > 0 && beside < REACH_M && Math.abs(deep) < DEEP_M);
}

export async function factsOf(scene: StageScene, res: Resources, W: number, H: number, place: string): Promise<SceneFacts> {
  await res.ready(scene);
  const cast = castOf(scene, res, W, H);
  const geo = scene.place?.geo;
  const { forward } = lensOf(scene.camera, W, H);
  return {
    place,
    ...(geo && closedRoom(geo) && { around: geo.box!.ball ? ('open' as const) : ('room' as const), surfaces: surfacesSeen(geo.box!, scene.camera, W / H) }),
    ...(geo && closedRoom(geo) && !geo.box!.ball && { window: seesWindow(scene, res, W / H), furnished: !scene.place!.apart?.length }),
    props: [...new Set(propsSeen(scene, res, W, H).map(({ prop }) => prop.name.replace(/ \d+$/, '')))],
    people: cast.P.map((q) => personFacts(scene, res, q, W, H)),
    things: [...cast.big, ...cast.small].map((q) => ({
      id: q.a.name,
      tiny: cast.small.includes(q),
      ...(cast.front.includes(q) && { front: true, held: heldBy(cast.P, q, forward) }),
    })),
  };
}
