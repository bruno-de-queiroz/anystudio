import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { SAMPLE_GESTURE_PLAN, SAMPLE_GESTURES, SAMPLE_LAYOUTS, SAMPLE_LOOKUP } from '../../../scripts/sample-inputs.mjs';
import type { Point } from '../rooms/geometry';
import {
  DEFAULT_AREA_M,
  LABEL_OFFSET,
  MAP_HEIGHT_BIG,
  MAP_HEIGHT_SMALL,
  MAP_WIDTH,
  WEDGE_LENGTH_BIG,
  WEDGE_LENGTH_SMALL,
  arrowStep,
  cameraWedge,
  dragPlan,
  groupPeople,
  hasMap,
  hasRealSet,
  isLabelOnLeft,
  layoutFrames,
  planCorners,
  planOf,
  planSceneOf,
  screenToMetres,
  type LayoutFrame,
  type PlacedFrame,
  type PlanAsset,
  type PlanScene,
  type CameraPose,
  type PlacedPlan,
  type PlanHandle,
} from './index';

/* The new code must give the same results as the old app/plan.js, on the same made-up scenes. */

interface SampleFrame {
  readonly id: string;
  readonly sc: number;
  readonly cam: CameraPose & { readonly lens: number };
  readonly figs: { readonly n: string; readonly j: number[][] }[];
  readonly geo?: { readonly s: number; readonly dx: number; readonly dz: number };
}

interface SampleLayout {
  readonly name: string;
  readonly big: boolean;
  readonly sceneId: number;
  readonly scenes: PlanScene[];
  readonly assets: PlanAsset[];
  readonly frames: SampleFrame[];
}

interface OldPlan {
  readonly corners: { input: PlacedPlan; expect: { corners: Point[] } }[];
  readonly lookup: {
    input: { scene: number };
    expect: { planSceneId: number | null; planPicture: string | null; realSet: boolean; hasMap: boolean };
  }[];
  readonly layouts: {
    input: { name: string };
    expect: {
      k: number;
      px: Point[];
      back: Point[];
      frames: { number: number; cam: Point; aim: Point; who: { n: string; at: Point }[] }[];
      people: { n: string; at: Point; F: number[]; t: string }[];
      markup: { wedges: string[]; labels: { x: string; y: string; end: boolean; text: string }[] };
    };
  }[];
  readonly gestures: {
    input: { gesture: PlanHandle; start: number[]; end: number[] };
    expect: { x: number; y: number; w: number; r: number };
  }[];
  readonly keys: { input: { keys: string[] }; expect: { states: { key: string; x: number; y: number }[] } }[];
}

const old = JSON.parse(readFileSync(new URL('./old-results.json', import.meta.url), 'utf8')) as OldPlan;

/** One decimal place, as the old SVG text is written. */
const oneDecimal = (value: number): string => value.toFixed(1);

/** Turns a point list into the path text the old code wrote for a camera wedge. */
function wedgeText(points: readonly [Point, Point, Point]): string {
  const [apex, left, right] = points;
  const pair = (p: Point) => `${oneDecimal(p[0])} ${oneDecimal(p[1])}`;
  return `M${pair(apex)}L${pair(left)}L${pair(right)}Z`;
}

describe('planCorners matches the old code', () => {
  for (const c of old.corners) {
    it(`placement ${c.input.i}`, () => {
      expect(planCorners(c.input)).toEqual(c.expect.corners);
    });
  }
});

describe('scene lookups match the old code', () => {
  for (const c of old.lookup) {
    it(`scene ${c.input.scene}`, () => {
      const scenes = SAMPLE_LOOKUP.scenes as PlanScene[];
      const assets = SAMPLE_LOOKUP.assets as PlanAsset[];
      const scene = scenes.find((s) => s.id === c.input.scene) ?? null;
      expect({
        planSceneId: planSceneOf(scene, scenes)?.id ?? null,
        planPicture: planOf(scene, scenes)?.i ?? null,
        realSet: hasRealSet(scene, assets),
        hasMap: hasMap(scene, assets, scenes),
      }).toEqual(c.expect);
    });
  }
});

describe('layouts, people and markup match the old code', () => {
  for (const c of old.layouts) {
    const layout = (SAMPLE_LAYOUTS as unknown as SampleLayout[]).find((l) => l.name === c.input.name);
    if (!layout) throw new Error(`no sample layout ${c.input.name}`);
    it(c.input.name, () => {
      const { scenes, assets, frames, big } = layout;
      const scene = scenes.find((s) => s.id === layout.sceneId) ?? null;
      const hasRealPicture = hasRealSet(scene, assets);
      const plan = planOf(scene, scenes);
      const inScene = frames.map((f, index) => ({ f, number: index + 1 })).filter(({ f }) => f.sc === layout.sceneId);
      const layoutFramesIn: LayoutFrame[] = inScene.map(({ f, number }) => ({
        number,
        cam: f.cam,
        figures: f.figs.map((fig) => ({ name: fig.n, joints: fig.j })),
        toShared:
          (hasRealPicture || plan) && f.geo
            ? (x: number, z: number): Point => [x * f.geo!.s + f.geo!.dx, z * f.geo!.s + f.geo!.dz]
            : undefined,
      }));
      const size = { width: MAP_WIDTH, height: big ? MAP_HEIGHT_BIG : MAP_HEIGHT_SMALL };
      const { view, frames: placed } = layoutFrames(layoutFramesIn, plan ? planCorners(plan) : DEFAULT_AREA_M, size);
      expect(view.scale).toBe(c.expect.k);
      expect([[0, 0], [3, -2], [-4, 6]].map(([x, z]) => view.toMap(x, z))).toEqual(c.expect.px);
      expect([[10, 20], [150, 100]].map(([a, b]) => view.toMetres(a, b))).toEqual(c.expect.back);

      expect(placed.map((p) => ({ number: p.number, cam: p.camera, aim: p.aim, who: p.people.map((w) => ({ n: w.name, at: w.at })) }))).toEqual(
        c.expect.frames,
      );
      const people = groupPeople(placed);
      expect(people.map((g) => ({ n: g.name, at: g.at, F: [...g.frames], t: g.label }))).toEqual(c.expect.people);

      const wedges = inScene.map(({ f }, index) => {
        const placedFrame: PlacedFrame = placed[index];
        return wedgeText(
          cameraWedge(
            view.toMap(...placedFrame.camera),
            view.toMap(...placedFrame.aim),
            f.cam.lens,
            big ? WEDGE_LENGTH_BIG : WEDGE_LENGTH_SMALL,
          ),
        );
      });
      expect(wedges).toEqual(c.expect.markup.wedges);

      const labels = big
        ? people
            .map((g, i) => ({ g, i }))
            .filter(({ g }) => g.label)
            .map(({ g, i }) => {
              const onLeft = isLabelOnLeft(people, i);
              const [mapX, mapY] = view.toMap(...g.at);
              return {
                x: oneDecimal(mapX + (onLeft ? -LABEL_OFFSET : LABEL_OFFSET)),
                y: oneDecimal(mapY - 5),
                end: onLeft,
                text: g.label,
              };
            })
        : [];
      expect(labels).toEqual(c.expect.markup.labels);
    });
  }
});

describe('dragging a plan matches the old code', () => {
  for (const c of old.gestures) {
    it(`${c.input.gesture} from ${c.input.start.join(',')} to ${c.input.end.join(',')}`, () => {
      const gesture = SAMPLE_GESTURES.find(
        (g) =>
          g.handle === c.input.gesture &&
          g.start.join() === c.input.start.join() &&
          g.end.join() === c.input.end.join(),
      );
      if (!gesture) throw new Error('gesture not in the sample inputs');
      const origin = SAMPLE_GESTURE_PLAN;
      const view = layoutFrames([], planCorners(origin), { width: MAP_WIDTH, height: MAP_HEIGHT_BIG }).view;
      const mapSize = { width: MAP_WIDTH, height: MAP_HEIGHT_BIG };
      const start = screenToMetres(gesture.start[0], gesture.start[1], gesture.box, mapSize, view);
      const now = screenToMetres(gesture.end[0], gesture.end[1], gesture.box, mapSize, view);
      const patch = dragPlan(c.input.gesture, origin, start, now);
      /* +0 turns a minus zero into zero: the recording stores it as 0 */
      expect({
        x: (patch.x ?? origin.x) + 0,
        y: (patch.y ?? origin.y) + 0,
        w: (patch.w ?? origin.w) + 0,
        r: (patch.r ?? origin.r) + 0,
      }).toEqual(c.expect);
    });
  }
});

describe('arrow keys match the old code', () => {
  for (const c of old.keys) {
    it(c.input.keys.join(' '), () => {
      let x = SAMPLE_GESTURE_PLAN.x;
      let y = SAMPLE_GESTURE_PLAN.y;
      const states = c.input.keys.map((key) => {
        const step = arrowStep(key);
        if (step) {
          x += step[0];
          y += step[1];
        }
        return { key, x, y };
      });
      expect(states).toEqual(c.expect.states);
    });
  }
});
