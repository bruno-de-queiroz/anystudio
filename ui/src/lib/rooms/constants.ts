/* What each pixel of a floor plan is. Open floor is 0. */
export const WALL = 1;
export const GLASS = 2;
export const DOOR = 3;

/* Heights in metres. A room is as high as its wall, a door is shorter, and the camera's eye is at the eye height. */
export const WALL_HEIGHT_M = 2.55;
export const DOOR_HEIGHT_M = 2.1;
export const EYE_HEIGHT_M = 1.55;

/* A plain wall of this thickness is the scale when the user gives no width. */
export const STANDARD_WALL_M = 0.25;
