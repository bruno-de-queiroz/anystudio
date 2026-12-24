import type { Point, Size } from '../rooms/geometry';
import { fitPlanView, type PlanView } from './view';
import { cameraSpot } from './camera';
import { personSpot, type PlacedFrame } from './people';
import type { CameraPose, Joints } from './types';

/* Puts the cameras and people of the frames on the map, and fits the map around them. */

/** A figure in a frame: its name, and its joints (null when it has none, then it stands at the middle). */
export interface LayoutFigure {
  readonly name: string;
  readonly joints: Joints | null;
}

/** A frame as it is set: its number, camera pose and figures. toShared moves the frame's metres onto the shared floor, in metres. */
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

/** Place every frame on the map, and fit the map to the fixed area and all the markers. */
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
