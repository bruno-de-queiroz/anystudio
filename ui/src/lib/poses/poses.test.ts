import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import * as P from './index';
import type { Camera, Figure, Joints, Vec3 } from './index';
import { JOINT } from './index';

interface Case<I, O> {
  input: I;
  output: O;
}

const old = JSON.parse(readFileSync(new URL('./old-results.json', import.meta.url), 'utf8')) as {
  defaultFigure: Joints;
  library: Record<string, { name: string; words: string; joints: Joints }>;
  human: Case<Joints, Joints>[];
  placed: Case<Figure, { joints: Joints; limbs: unknown[]; words: string }>[];
  moves: Case<{ pose: string; i: number; T: Vec3 }, Joints>[];
  ownPoses: Case<Figure, { joints: Joints; limbs: unknown[]; words: string }>[];
  headOf: Case<Joints, { az: number; el: number }>[];
  turnHead: Case<{ J: Joints; az: number; el: number }, Joints>[];
  ownJoints: Case<Joints, Joints>[];
  bendTo: Case<{ a: Vec3; b: Vec3; c: Vec3; T: Vec3 }, [Vec3, Vec3]>[];
  swing: Case<{ a: Vec3; b: Vec3; c: Vec3; p: Vec3; max: number }, Vec3>[];
  lens: Case<{ cam: Camera; W: number; H: number; points: Vec3[]; floors: [number, number, number][] }, {
    e: Vec3; r: Vec3; u: Vec3; f: Vec3; k: number; px: Vec3[]; floor: ([number, number] | null)[];
  }>[];
  grips: Case<{ person: Figure; selectedIsCharacter: boolean; cam: Camera; W: number; H: number }, unknown[]>[];
  skeleton: Case<{ cam: Camera; P: { p: Figure; z: number }[]; W: number; H: number }, unknown[]>[];
  drawSkeleton: Case<{ skeleton: P.SkeletonFigure[]; t: number }, unknown[][]>[];
  sizeWords: Case<{ wide?: number; kg?: number }, string>[];
  tallOf: Case<{ tall?: number; t?: string; look?: string; wear?: string }, number>[];
  undo: {
    ops: { op: string; name?: string; key?: string; value?: number; person?: Figure }[];
    history: {
      op: unknown;
      stage: { who: Record<string, Figure>; out: Record<string, number>; sel: string };
      steps: string[];
      now: string;
      tall: [string, number][];
    }[];
  };
};

const TOLERANCE = 1e-9;

function expectSame(actual: unknown, expected: unknown, path = 'result'): void {
  if (typeof expected === 'number') {
    expect(typeof actual, path).toBe('number');
    expect(Math.abs((actual as number) - expected), path).toBeLessThanOrEqual(TOLERANCE);
    return;
  }
  if (Array.isArray(expected)) {
    expect(Array.isArray(actual), path).toBe(true);
    expect((actual as unknown[]).length, path).toBe(expected.length);
    expected.forEach((item, i) => expectSame((actual as unknown[])[i], item, `${path}[${i}]`));
    return;
  }
  if (expected !== null && typeof expected === 'object') {
    expect(Object.keys(actual as object).sort(), path).toEqual(Object.keys(expected).sort());
    for (const key of Object.keys(expected)) {
      expectSame((actual as Record<string, unknown>)[key], (expected as Record<string, unknown>)[key], `${path}.${key}`);
    }
    return;
  }
  expect(actual, path).toEqual(expected);
}

function oldLimb(limb: P.Limb): unknown[] {
  const colour = limb.shade === 'base' ? 'BASE' : `BASE|${P.SHADE_FACTOR[limb.shade]}`;
  return [limb.from, limb.to, limb.radius, colour];
}

const poseJoints = (key: string): Joints => P.POSE_LIBRARY[key as P.PoseKey].joints;

describe('pose library', () => {
  it('has the same poses, names and words in the same order', () => {
    expect(P.POSE_KEYS).toEqual(Object.keys(old.library));
    for (const key of P.POSE_KEYS) {
      expect(P.POSE_LIBRARY[key].name).toBe(old.library[key].name);
      expect(P.POSE_LIBRARY[key].words).toBe(old.library[key].words);
      expectSame(P.POSE_LIBRARY[key].joints, old.library[key].joints, `library.${key}`);
    }
  });

  it('has the default figure of the room', () => {
    expectSame(P.DEFAULT_FIGURE_JOINTS, old.defaultFigure, 'defaultFigure');
  });

  it('writes the words of every pose from its joints, as the old code does', () => {
    for (const c of old.placed) expect(P.poseWords(P.jointsOf(c.input))).toBe(c.output.words);
  });
});

describe('figure in the place', () => {
  it('moves the library joints like the old human() does', () => {
    for (const c of old.human) expectSame(P.human(c.input), c.output, 'human');
  });

  it('places each pose with its height and turn', () => {
    for (const c of old.placed) {
      expectSame(P.jointsOf(c.input), c.output.joints, 'joints');
      expectSame(P.bodyLimbs(c.input).map(oldLimb), c.output.limbs, 'limbs');
    }
  });

  it('places poses that were moved by hand, with their own joints', () => {
    for (const c of old.ownPoses) {
      expectSame(P.jointsOf(c.input), c.output.joints, 'joints');
      expectSame(P.bodyLimbs(c.input).map(oldLimb), c.output.limbs, 'limbs');
      expect(P.poseWords(P.jointsOf(c.input))).toBe(c.output.words);
    }
  });

  it('keeps the head size of children as the old code does', () => {
    expect(P.headScale(1.7)).toBe(1);
    expectSame(P.headScale(1.2), 1 + Math.min(0.45, (1.45 - 1.2) * 0.7));
  });
});

describe('moving joints', () => {
  it('moves one joint with the bones kept, as moveJoint() does', () => {
    for (const c of old.moves) expectSame(P.moveJoint(poseJoints(c.input.pose), c.input.i, c.input.T), c.output, 'moved');
  });

  it('bends an arm to a hand target like bendTo()', () => {
    for (const c of old.bendTo) {
      const { a, b, c: hand, T } = c.input;
      expectSame(P.bendTo(a, b, hand, T), c.output, 'bendTo');
    }
  });

  it('swings a limb like swing()', () => {
    for (const c of old.swing) {
      const { a, b, c: hand, p, max } = c.input;
      expectSame(P.swing(a, b, hand, p, max), c.output, 'swing');
    }
  });

  it('turns the head like turnHead() and reads it like headOf()', () => {
    for (const c of old.turnHead) expectSame(P.turnHead(c.input.J, c.input.az, c.input.el), c.output, 'turnHead');
    for (const c of old.headOf) expectSame(P.headOf(c.input), c.output, 'headOf');
  });
});

describe('words and own joints', () => {
  it('says what a figure does and where each arm goes, as the camera sees it', () => {
    const front = { right: [1, 0, 0] as Vec3, forward: [0, 0, -1] as Vec3 };
    const behind = { right: [-1, 0, 0] as Vec3, forward: [0, 0, 1] as Vec3 };
    const say = (ps: string, lens = front, j?: Joints) => P.figureWords({ x: 0, z: 0, h: 1.7, ps, ...(j && { j }) }, lens);
    expect(say('stand')).toBe('The person stands. The right arm hangs straight down. The left arm hangs straight down.');
    expect(say('walk')).toMatch(/^The person walks\./);
    expect(say('run')).toMatch(/^The person runs\./);
    expect(say('sit')).toContain('sits with bent knees, not standing. The right arm is bent, with the hand on the right thigh.');
    expect(say('point')).toContain('The right arm is stretched out straight towards the camera.');
    expect(say('point', behind)).toContain('The right arm is stretched out straight away from the camera.');
    expect(say('cheer')).toContain('The left arm is stretched out straight up and to the right of the picture.');
    expect(say('cheer', behind)).toContain('The left arm is stretched out straight up and to the left of the picture.');
    const short = P.POSE_LIBRARY.stand.joints.map(([x, y, z]): Vec3 => [x, y > 0.9 ? y - 0.35 : y * 0.6, z]);
    expect(P.figureWords({ x: 0, z: 0, h: 1.7, ps: 'crouch', b: short }, front)).toMatch(/^The person crouches low/);
    const waves = P.POSE_LIBRARY.stand.joints.map((q, i): Vec3 => (i === JOINT.rightElbow ? [-0.37, 1.27, 0.08] : i === JOINT.rightHand ? [-0.46, 1.5, 0.15] : q));
    expect(say('stand', front, waves)).toContain('The right arm is bent at the elbow and held out to the left of the picture, with the hand up beside the head, away from the body.');
  });

  it('turns read joints into the own measures like ownJoints()', () => {
    for (const c of old.ownJoints) expectSame(P.ownJoints(c.input), c.output, 'ownJoints');
  });

  it('writes the words of a height and a weight like the old wideSay()', () => {
    for (const c of old.sizeWords) expect(P.sizeWords(c.input)).toBe(c.output);
  });

  it('reads the height of an asset like tallOf()', () => {
    for (const c of old.tallOf) expect(P.tallOf(c.input)).toBe(c.output);
  });
});

describe('camera and grips', () => {
  it('projects the place onto the picture like lensOf()', () => {
    for (const c of old.lens) {
      const lens = P.lensOf(c.input.cam, c.input.W, c.input.H);
      expectSame({ e: lens.eye, r: lens.right, u: lens.up, f: lens.forward, k: lens.scale }, {
        e: c.output.e, r: c.output.r, u: c.output.u, f: c.output.f, k: c.output.k,
      }, 'lens');
      expectSame(c.input.points.map((q) => lens.toScreen(q)), c.output.px, 'px');
      expectSame(c.input.floors.map(([x, y, h]) => lens.toFloor(x, y, h)), c.output.floor, 'floor');
    }
  });

  it('finds the points that can be taken like gripsOf()', () => {
    for (const c of old.grips) {
      const { person, selectedIsCharacter, cam, W, H } = c.input;
      const grips = P.gripsOf(person, selectedIsCharacter, cam, W, H).map((g) => ({
        i: g.index, n: g.label, w: g.world, x: g.x, y: g.y, z: g.depth,
      }));
      expectSame(grips, c.output, 'grips');
    }
  });
});

describe('skeleton for the picture model', () => {
  it('places the skeleton of each person like skeletonOf()', () => {
    for (const c of old.skeleton) {
      const { cam, P: people, W, H } = c.input;
      expectSame(P.skeletonOf(cam, people, W, H, () => new Set()), c.output, 'skeleton');
    }
  });

  it('draws the skeleton with the same canvas calls as netLines()', () => {
    for (const c of old.drawSkeleton) {
      const calls: unknown[][] = [];
      let fill = '';
      const canvas: P.SkeletonCanvas = {
        get fillStyle() { return fill; },
        set fillStyle(value: string) { fill = value; calls.push(['set', 'fillStyle', value]); },
        beginPath: () => { calls.push(['beginPath']); },
        ellipse: (...args) => { calls.push(['ellipse', ...args]); },
        arc: (...args) => { calls.push(['arc', ...args]); },
        fill: () => { calls.push(['fill']); },
      };
      P.drawSkeleton(canvas, c.input.skeleton, c.input.t);
      expectSame(calls, c.output, 'draw');
    }
  });
});

describe('undo of the figures', () => {
  it('goes back the same way as the old dollBack()', () => {
    let stage: P.StageFigures = {
      who: { A: { x: 0, z: 0, y: 0, t: 0, h: 1.7, ps: 'stand' } },
      sel: 'A',
      out: {},
    };
    let place = '';
    let log: P.UndoLog | null = null;
    old.undo.ops.forEach((op, step) => {
      let tall: [string, number][] = [];
      switch (op.op) {
        case 'begin':
          log = P.beginUndo(log, place, stage);
          break;
        case 'set':
          stage = { ...stage, who: { ...stage.who, [op.name as string]: { ...stage.who[op.name as string], [op.key as string]: op.value } } };
          break;
        case 'add':
          stage = { ...stage, who: { ...stage.who, [op.name as string]: op.person as Figure } };
          break;
        case 'select':
          stage = { ...stage, sel: op.name as string };
          break;
        case 'keep':
          log = P.keepUndo(log, place, stage);
          break;
        case 'back': {
          const result = P.backUndo(log, place, stage, { isMe: false, isAsset: () => true });
          log = result.log;
          if (result.stage) stage = result.stage;
          tall = result.tall;
          break;
        }
        case 'place':
          place = op.name as string;
          break;
        default:
          throw new Error(`unknown op ${op.op}`);
      }
      const shown = P.logFor(log, place, stage);
      const expected = old.undo.history[step];
      expect(expected.op).toEqual(op);
      expectSame({ who: stage.who, out: stage.out, sel: stage.sel }, expected.stage, `stage ${step}`);
      expect(shown.steps).toEqual(expected.steps);
      expect(shown.now).toBe(expected.now);
      expect(tall).toEqual(expected.tall);
    });
  });
});
