/* Floor plans as rooms: reading the walls, windows and doors, the view from a camera, rubbing out, the first camera. */
export * from './constants';
export * from './geometry';
export * from './types';
export { boxFilter, closeMask, openMask } from './morphology';
export { readPlan } from './readPlan';
export { drawRoomView, type RoomViewResult } from './roomView';
export { rubPlan, type Rub } from './rubPlan';
export { firstCamera } from './firstCamera';
