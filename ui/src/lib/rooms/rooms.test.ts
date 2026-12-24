import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import {
  SAMPLE_BOX_SETS,
  SAMPLE_CAMERAS,
  SAMPLE_RUBS,
  hashOf,
  sampleMask,
  samplePlans,
} from '../../../scripts/sample-inputs.mjs';
import { boxFilter, drawRoomView, firstCamera, readPlan, rubPlan, type RoomBox } from './index';

/* The new code must give the same results as the old app/rooms.js on the same made-up inputs. */

interface OldCase<I, E> {
  readonly input: I;
  readonly expect: E;
}

interface OldRooms {
  readonly readPlan: OldCase<
    { plan: string; width: number | null },
    {
      W: number;
      H: number;
      M: number;
      left: number;
      right: number;
      ok: boolean;
      greyHash: string;
      labelsHash: string;
      labelCounts: number[];
    }
  >[];
  readonly roomView: OldCase<
    { plan: string; camera: number; boxes: number; size: [number, number] },
    { hash: string; seen: { share: number; x: number }[] }
  >[];
  readonly rubPlan: OldCase<{ plan: string; rubs: number }, { labelsHash: string; same: boolean }>[];
  readonly firstCamera: OldCase<{ plan: string }, { x: number; y: number; a: number; mm: number }>[];
  readonly boxFilter: OldCase<
    { seed: number; boxWidth: number; boxHeight: number; grow: boolean },
    { hash: string }
  >[];
}

const old = JSON.parse(readFileSync(new URL('./old-results.json', import.meta.url), 'utf8')) as OldRooms;
const plans = samplePlans();

function picture(name: string) {
  return plans[name];
}

/** The sample box set with the given index, as room boxes. */
function boxesOf(index: number): RoomBox[] {
  return SAMPLE_BOX_SETS[index].map(([x0, y0, x1, y1, height]) => [x0, y0, x1, y1, height] as const);
}

describe('readPlan matches the old code', () => {
  for (const c of old.readPlan) {
    it(`${c.input.plan}, width ${c.input.width}`, () => {
      const p = picture(c.input.plan);
      const plan = readPlan(p.pixels, p.width, p.height, c.input.width ?? undefined);
      expect({
        width: plan.width,
        height: plan.height,
        metres: plan.metresPerPixel,
        left: plan.left,
        right: plan.right,
        wallsFound: plan.wallsFound,
      }).toEqual({
        width: c.expect.W,
        height: c.expect.H,
        metres: c.expect.M,
        left: c.expect.left,
        right: c.expect.right,
        wallsFound: c.expect.ok,
      });
      expect(hashOf(plan.grey)).toBe(c.expect.greyHash);
      expect(hashOf(plan.labels)).toBe(c.expect.labelsHash);
      expect([1, 2, 3].map((value) => plan.labels.filter((label) => label === value).length)).toEqual(
        c.expect.labelCounts,
      );
    });
  }
});

describe('drawRoomView matches the old code', () => {
  for (const c of old.roomView) {
    it(`${c.input.plan}, camera ${c.input.camera}, boxes ${c.input.boxes}, size ${c.input.size.join('x')}`, () => {
      const p = picture(c.input.plan);
      const plan = readPlan(p.pixels, p.width, p.height);
      const [width, height] = c.input.size;
      const view = drawRoomView(plan, SAMPLE_CAMERAS[c.input.camera], boxesOf(c.input.boxes), width, height);
      expect(hashOf(view.pixels)).toBe(c.expect.hash);
      expect(view.seen.map((s) => ({ share: s.share, x: s.x }))).toEqual(c.expect.seen);
    });
  }
});

describe('rubPlan matches the old code', () => {
  for (const c of old.rubPlan) {
    it(`${c.input.plan}, rubs ${c.input.rubs}`, () => {
      const p = picture(c.input.plan);
      const plan = readPlan(p.pixels, p.width, p.height);
      const rubbed = rubPlan(plan, SAMPLE_RUBS[c.input.rubs]);
      expect(hashOf(rubbed.labels)).toBe(c.expect.labelsHash);
      expect(rubbed === plan).toBe(c.expect.same);
    });
  }
});

describe('firstCamera matches the old code', () => {
  for (const c of old.firstCamera) {
    it(c.input.plan, () => {
      const p = picture(c.input.plan);
      const plan = readPlan(p.pixels, p.width, p.height);
      const { x, y, a, mm } = firstCamera(plan);
      expect({ x, y, a, mm }).toEqual(c.expect);
    });
  }
});

describe('boxFilter matches the old boxed()', () => {
  for (const c of old.boxFilter) {
    it(`seed ${c.input.seed}, box ${c.input.boxWidth}x${c.input.boxHeight}, grow ${c.input.grow}`, () => {
      const mask = sampleMask(c.input.seed);
      const out = boxFilter(mask, { width: 40, height: 30 }, c.input.boxWidth, c.input.boxHeight, c.input.grow);
      expect(hashOf(out)).toBe(c.expect.hash);
    });
  }
});
