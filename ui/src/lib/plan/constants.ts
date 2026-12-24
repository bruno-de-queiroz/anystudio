import type { Point } from '../rooms/geometry';

/* Size of the map in its own drawing units. The big map is taller. */
export const MAP_WIDTH = 204;
export const MAP_HEIGHT_SMALL = 127.5;
export const MAP_HEIGHT_BIG = 236;

/* Space around everything on the map, in metres, so nothing sits on the edge. */
export const MAP_MARGIN_M = 0.6;
/* Each camera or person is a little square of this half size, in metres, that the map must show. */
export const MARKER_HALF_M = 0.1;

/* The built-in set when a scene has no floor plan: two opposite corners, in metres. */
export const DEFAULT_AREA_M: readonly Point[] = [
  [-4, -4],
  [5, 6.5],
];

/* A camera without a ty value sits at this share of its distance along x (the old default). */
export const UNSET_TY_SHARE = 0.93;

/* Length of a camera's view on the map, in map units: the big map draws it longer. */
export const WEDGE_LENGTH_BIG = 46;
export const WEDGE_LENGTH_SMALL = 34;

/* Names: a label sits this far from its person, and goes left when another person is within reach. */
export const LABEL_OFFSET = 9;
export const LABEL_REACH_M = 1.8;
export const LABEL_ROW_M = 0.7;

/* Two people with the same name closer than this (metres) are the same person in different frames. */
export const SAME_PERSON_M = 0.4;
/* A person stands at the middle of these two joints. */
export const PERSON_JOINTS: readonly [number, number] = [2, 5];

/* Dragging: a plan is between these widths in metres; a size drag never divides by less than this. */
export const PLAN_MIN_WIDTH_M = 1;
export const PLAN_MAX_WIDTH_M = 60;
export const MIN_DRAG_SPAN_M = 0.05;
/* Arrow keys move the plan this far, in metres. */
export const ARROW_STEP_M = 0.1;
/* A turn snaps to this many degrees when it is within the snap range. */
export const TURN_SNAP_DEG = 90;
export const TURN_SNAP_RANGE_DEG = 3;
