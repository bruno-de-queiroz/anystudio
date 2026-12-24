import type { Point } from '../shared';

export const MAP_WIDTH = 204;
export const MAP_HEIGHT_SMALL = 127.5;
export const MAP_HEIGHT_BIG = 236;

export const MAP_MARGIN_M = 0.6;
export const MARKER_HALF_M = 0.1;

export const DEFAULT_AREA_M: readonly Point[] = [
  [-4, -4],
  [5, 6.5],
];

/* A camera without a ty value sits at this share of its distance along x (the old default). */
export const UNSET_TY_SHARE = 0.93;

export const WEDGE_LENGTH_BIG = 46;
export const WEDGE_LENGTH_SMALL = 34;

export const LABEL_OFFSET = 9;
export const LABEL_REACH_M = 1.8;
export const LABEL_ROW_M = 0.7;

export const SAME_PERSON_M = 0.4;
export const PERSON_JOINTS: readonly [number, number] = [2, 5];

export const PLAN_MIN_WIDTH_M = 1;
export const PLAN_MAX_WIDTH_M = 60;
export const MIN_DRAG_SPAN_M = 0.05;
export const ARROW_STEP_M = 0.1;
export const TURN_SNAP_DEG = 90;
export const TURN_SNAP_RANGE_DEG = 3;
