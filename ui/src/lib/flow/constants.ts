/* Every number of the flow has one meaning and one name here. */

/* a curve value of 2 is four times the speed, -2 a quarter */
export const MAX_DOUBLINGS = 2;
/* curve values are kept this close to 0 to count as flat */
export const FLAT_TOLERANCE = 0.01;
/* a point dragged this close to the middle line snaps onto it */
export const SNAP_TO_FLAT = 0.06;
/* points keep this gap to their neighbours, so the curve never folds */
export const MIN_POINT_GAP = 0.02;
/* a handle reaches at least this far along the scene */
export const MIN_HANDLE_REACH = 0.01;
/* a new point's handles reach half way to its neighbours */
export const NEW_HANDLE_SHARE = 0.5;
/* step used to measure the slope of the curve at a new point */
export const DERIVATIVE_STEP = 0.01;
/* the slope window is twice the step, one step each side */
export const SLOPE_WINDOW = 0.02;
/* a curve has this many points per bezier segment */
export const SEGMENT_STEPS = 32;
/* the share of the scene's length is worked out on this many samples */
export const PACE_SAMPLES = 600;
/* sharing out the length uses this many samples of the curve */
export const SHARE_SAMPLES = 1200;
/* a clip's speed is sampled this often per second of film */
export const SAMPLES_PER_SECOND = 12;
/* the curve is drawn with this many samples */
export const PLOT_SAMPLES = 160;
/* the plot keeps this much empty space at the top and bottom, in pixels */
export const PLOT_PADDING_PX = 9;

/* lengths are whole tenths of a second */
export const TENTHS_PER_SECOND = 10;
/* so a frame is at least this many tenths long, half a second */
export const MIN_FRAME_TENTHS = 5;
export const MIN_FRAME_SECONDS = 0.5;
export const MAX_SCENE_SECONDS = 600;
/* durations are kept to milliseconds, the same as the speed values */
export const MILLI = 1000;

/* transitions: how short a film effect or a join can be, and the longest film effect */
export const MIN_TRANSITION_SECONDS = 0.2;
export const MAX_FX_SECONDS = 5;
export const DEFAULT_TRANSITION_SECONDS = 1;
/* a film effect never takes more than this share of the clip on either side */
export const MAX_FX_CLIP_DIVISOR = 2;
/* two film effects overlap the next scene, so their time is taken off the film */
export const OVERLAP_FX_KINDS = ['dissolve', 'wipe'] as const;

/* pointer gestures, in pixels and milliseconds */
export const CLICK_PX = 4;
export const DRAG_PX = 12;
export const CLICK_MS = 350;
/* a point removed a moment ago cannot be added again yet */
export const REMOVE_LOCK_MS = 450;
/* a point just added is not removed by the click that added it */
export const ADD_GRACE_MS = 450;
/* the x range a point or handle can move in */
export const MIN_X = 0.02;
export const MAX_X = 0.98;

/* keyboard nudges */
export const ARROW_X_STEP = 0.02;
export const ARROW_Y_STEP = 0.1;

/* the Length field and the plot labels */
export const MIN_COLUMN_PX = 110;
export const PX_PER_FRAME = 36;
export const MB_BYTES = 1000000;
export const MEGABYTE_DECIMALS_BELOW = 10;
