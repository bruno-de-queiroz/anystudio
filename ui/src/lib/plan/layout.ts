import type { Point, Size } from '../shared';
import { fitPlanView, type PlanView } from './view';
import { cameraSpot } from './camera';
import { personSpot, type PlacedFrame } from './people';
import type { CameraPose, Joints } from './types';

export interface LayoutFigure {
  readonly name: string;
  readonly joints: Joints | null;
}

export interface LayoutFrame {
  readonly number: number;
  readonly cam: CameraPose;
  readonly figures: readonly LayoutFigure[];
  readonly toShared?: (x: number, z: number) => Point;
}

export interface PlanLayout {
  readonly view: PlanView;
  readonly frames: PlacedFrame[];
}

const keepAsIs = (x: number, z: number): Point => [x, z];

export function layoutFrames(
  frames: readonly LayoutFrame[],
  fixedArea: readonly Point[],
  size: Size,
): PlanLayout {
  const placed: PlacedFrame[] = frames.map((frame) => {
    const toShared = frame.toShared ?? keepAsIs;
    return {
      number: frame.number,
      camera: toShared(...cameraSpot(frame.cam)),
      aim: toShared(0, 0),
      people: frame.figures.map((figure) => ({
        name: figure.name,
        at: figure.joints ? toShared(...personSpot(figure.joints)) : toShared(0, 0),
      })),
    };
  });
  const markers = placed.flatMap((frame) => [frame.camera, ...frame.people.map((person) => person.at)]);
  return { view: fitPlanView(fixedArea, markers, size), frames: placed };
}
