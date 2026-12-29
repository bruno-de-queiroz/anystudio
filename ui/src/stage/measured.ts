import { lensOf, type Vec3 } from '../lib/poses';
import { resized, sizeOf, type Who } from '../lib/stage';
import { formatSize, type Id, type Project, type State, type View } from '../model';
import { backgroundOf, roomOf, stageResolved, type Cam, type Room, type StageData, type StageFrame } from './scene';

const roomIn = (p: Project, asset: Id, state: Id) => roomOf(p.assets.find((a) => a.id === asset)?.states.find((s) => s.id === state));
const round = (v: number, digits = 2) => +v.toFixed(digits);

/** From the old measure of a photo to the new one. Both see the same photo, so what is behind a pixel stays behind it. */
function between(was: Room, now: Room, W: number, H: number) {
  const [from, to] = [lensOf(was.cam, W, H), lensOf(now.cam, W, H)];
  const far = (eye: Vec3, p: number[]) => Math.hypot(...eye.map((v, i) => p[i]! / 100 - v));
  const grown = was.geo.p.flatMap((p, i) => (p && now.geo.p[i] ? [far(to.eye, now.geo.p[i]) / far(from.eye, p)] : []));
  const scale = grown.sort((a, b) => a - b)[grown.length >> 1] ?? 1;
  const point = (p: Vec3) => p.map((v, i) => to.eye[i]! + scale * (v - from.eye[i]!)) as Vec3;

  const camera = (cam: Cam): Cam => {
    if (JSON.stringify(cam) === JSON.stringify(was.cam)) return { ...now.cam };
    const [tx, ty, tz] = point([cam.tx ?? 0, cam.ty ?? 0.95, cam.tz ?? 0]);
    return { ...cam, dist: round(cam.dist * scale), tx: round(tx, 3), ty: round(ty, 3), tz: round(tz, 3) };
  };
  const spot = (f: { x: number; y?: number; z: number }) => {
    const [x, y, z] = point([f.x, f.y ?? 0, f.z]);
    if (f.y) return { x: round(x), y: round(Math.max(0, y)), z: round(z) };
    const [sx, sy, depth] = from.toScreen([f.x, 0, f.z]);
    const floor = depth > 0 ? to.toFloor(sx, sy) : null;
    return { x: round(floor?.[0] ?? x), z: round(floor?.[1] ?? z) };
  };
  const people = (who: Who): Who =>
    Object.fromEntries(
      Object.entries(who).map(([id, f]) => {
        const first = f.was && spot({ x: f.was[0], y: f.y, z: f.was[1] });
        return [id, { ...f, ...spot(f), ...(first && { was: [first.x, first.z, f.was![2]] }) }];
      }),
    );
  return { camera, people };
}

/** A place was measured anew: in its frames and its other views every camera keeps its view, everybody stays where they stand in the photo, and a round place stays round. */
export function fitPlace(before: Project, after: Project, asset: Id, state: Id): Project {
  const [was, now] = [roomIn(before, asset, state), roomIn(after, asset, state)];
  if (!was || !now || was === now) return after;
  const { camera, people } = between(was, now, ...formatSize((after.film as { format?: string }).format));
  const inside = <T extends { cam?: Cam; stage?: StageData }>(f: T): T =>
    f.stage?.n !== asset ? f : { ...f, ...(f.cam && { cam: camera(f.cam) }), stage: { ...f.stage, who: people(f.stage.who) } };
  const frames = (after.frames as StageFrame[]).map((f) => {
    if (f.stage?.n !== asset || backgroundOf(stageResolved(after, f.id))?.state.id !== state) return f;
    return {
      ...inside(f),
      ...(f.at && { at: { ...f.at, cam: camera(f.at.cam) } }),
      ...(f.shots && { shots: Object.fromEntries(Object.entries(f.shots).map(([img, shot]) => [img, inside(shot)])) }),
      ...(f.img && { old: true }),
    };
  });
  const { ball, loop } = was.geo.box ?? {};
  const room = (ball || loop) && now.geo.box ? { ...now, geo: { ...now.geo, box: { ...resized(now.geo.box, now.cam, sizeOf(was.geo.box!, was.cam)), ...(loop && { loop: [] }) } } } : now;
  const view = (v: View): View => {
    const from = v.made?.camera as { cam?: Cam; i?: string } | undefined;
    return from?.cam && from.i === now.i ? { ...v, made: { ...v.made, camera: { ...from, cam: camera(from.cam) } } } : v;
  };
  const fitted = (s: State): State => ({ ...s, room: { ...room }, views: s.views.map(view), ...(s.props && { props: people(s.props) }) });
  const assets = after.assets.map((a) => (a.id !== asset ? a : { ...a, states: a.states.map((s) => (s.id === state ? fitted(s) : s)) }));
  return { ...after, assets, frames };
}
