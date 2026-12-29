/* The corners of a room on its plan, in centimetres, as somebody inside sees its walls from left to right. Wall k goes from corner k to the next one. */
export type Corner = [x: number, z: number];

const STEP = 5; // what is dragged stands on every so many centimetres
const NEAR = 12; // and in line with the corners beside it when it is so close to that
const SAME = 2;
const NOTCH = 50; // how deep a new step in a wall is
export const FEWEST = 4;

const next = (loop: Corner[], k: number) => loop[(k + 1) % loop.length]!;
const last = (loop: Corner[], k: number) => loop[(k + loop.length - 1) % loop.length]!;
const minus = ([a, b]: Corner, [c, d]: Corner): Corner => [a - c, b - d];
const cross = ([a, b]: Corner, [c, d]: Corner) => a * d - b * c;
const steady = (v: number) => Math.round(v / STEP) * STEP;

export const wallLength = (loop: Corner[], k: number): number => Math.hypot(...minus(next(loop, k), loop[k]!));

/** The way into the room from a wall. */
export function inward(loop: Corner[], k: number): Corner {
  const [x, z] = minus(next(loop, k), loop[k]!);
  const long = Math.hypot(x, z) || 1;
  return [-z / long || 0, x / long || 0];
}

const shifted = (loop: Corner[], which: number[], [x, z]: Corner): Corner[] => {
  const own = which.map((k) => k % loop.length);
  return loop.map(([a, b], k) => (own.includes(k) ? [Math.round(a + x), Math.round(b + z)] : [a, b]));
};

/** A wall moved to or away from the others. The walls beside it get longer or shorter. */
export function moveWall(loop: Corner[], k: number, by: Corner): Corner[] {
  const [x, z] = inward(loop, k);
  const at = loop[k]![0] * x + loop[k]![1] * z;
  const far = steady(at + by[0] * x + by[1] * z) - at;
  return shifted(loop, [k, k + 1], [x * far, z * far]);
}

export function moveCorner(loop: Corner[], k: number, by: Corner): Corner[] {
  const to = loop[k]!.map((v, axis) => {
    const at = v + by[axis]!;
    const beside = [last(loop, k), next(loop, k)].map((q) => q[axis]!).sort((a, b) => Math.abs(a - at) - Math.abs(b - at))[0]!;
    return Math.abs(beside - at) < NEAR ? beside : steady(at);
  }) as Corner;
  return loop.map((q, i) => (i === k ? to : q));
}

/** A wall as long as somebody measured it. The next wall moves along. */
export function setLength(loop: Corner[], k: number, long: number): Corner[] {
  const [x, z] = minus(next(loop, k), loop[k]!);
  const more = long / wallLength(loop, k) - 1;
  return shifted(loop, [k + 1, k + 2], [x * more, z * more]);
}

/** A step in the middle of a wall: its second half stands further in the room. */
export function addStep(loop: Corner[], k: number): Corner[] {
  const [a, b, into] = [loop[k]!, next(loop, k), inward(loop, k)];
  const middle: Corner = [steady((a[0] + b[0]) / 2), steady((a[1] + b[1]) / 2)];
  const way = minus(b, a);
  const along = ((middle[0] - a[0]) * way[0] + (middle[1] - a[1]) * way[1]) / wallLength(loop, k) ** 2;
  const at: Corner = [Math.round(a[0] + way[0] * along), Math.round(a[1] + way[1] * along)];
  const in_ = ([x, z]: Corner): Corner => [Math.round(x + into[0] * NOTCH), Math.round(z + into[1] * NOTCH)];
  return shifted(loop, [k + 1], [into[0] * NOTCH, into[1] * NOTCH]).flatMap((q, i) => (i === k ? [q, at, in_(at)] : [q]));
}

export const takeCorner = (loop: Corner[], k: number): Corner[] => loop.filter((_, i) => i !== k);

/** The corners without those where no wall ends: two in the same place, or one in the middle of a wall. */
export function tidy(loop: Corner[]): Corner[] {
  const k = loop.findIndex((q, i) => {
    const [a, b] = [minus(q, last(loop, i)), minus(next(loop, i), q)];
    return Math.hypot(...a) < SAME || Math.abs(cross(a, b)) < SAME * Math.hypot(...minus(next(loop, i), last(loop, i)));
  });
  return k < 0 || loop.length <= FEWEST ? loop : tidy(takeCorner(loop, k));
}

/** Whether they are the corners of a box. */
export const isSquare = (loop: Corner[]): boolean => loop.length === FEWEST && loop.every((_, k) => inward(loop, k).includes(0));

/** Whether walls around these corners make a room: none crosses another one, and the room is inside. */
export function isRoom(loop: Corner[]): boolean {
  const crossed = loop.some((a, i) =>
    loop.some((c, j) => {
      if (j <= i || j === i + 1 || (i + loop.length - 1) % loop.length === j) return false;
      const [b, d] = [next(loop, i), next(loop, j)];
      const [ab, cd] = [minus(b, a), minus(d, c)];
      return cross(ab, minus(c, a)) * cross(ab, minus(d, a)) <= 0 && cross(cd, minus(a, c)) * cross(cd, minus(b, c)) <= 0;
    }),
  );
  return !crossed && loop.length >= FEWEST && loop.every((_, k) => wallLength(loop, k) >= STEP) && loop.reduce((sum, q, k) => sum + cross(q, next(loop, k)), 0) > 0;
}
