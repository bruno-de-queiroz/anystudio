/* The 3D stage: the scene as data, its drawing, its gestures and the pictures for the picture node. No React */
export * from './types';
export { hash } from './hash';
export { viewSize, aspectOf, homeCam, atHome, plateKey, orbit, slide, zoom, aimAt } from './camera';
export { facing, floorNear, freeSpot, putOn, putAll, turnFigure, takeOut, flatFigures } from './placing';
export { Resources, retainResources, releaseResources } from './resources';
export { drawStage, drawCameraOutline, type DrawOptions } from './draw';
export { drawRoom, toneOf, type Blocked } from './backdrop';
export { spotsOf, spotAt, gripsIn, drawOne, placed, type Spot } from './spots';
export { seenFrom, seenAs, headSeen, type Seen, type HeadSeen } from './seen';
export { castOf, depthOf, hiddenBy, legsHidden, onFloor, inOrder, sceneFacts, type Cast, type PersonFacts } from './facts';
export {
  nodePictures,
  poseMap,
  spotsMask,
  emptyView,
  drawPoseView,
  skeletonIn,
  onePicture,
  type NodePictures,
} from './pictures';
export { ME, studioScene, studioHome, studioPose, dollsOf, drawTurntable, type StudioInput, type TurnMode } from './studio';
export { createStage, type Stage, type StageOptions, type StageProps } from './controller';
