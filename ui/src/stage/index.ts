import { createStageTools } from './tools';

export { StageView, type StageHandle, type StageViewProps } from './StageView';
export { FrameStage } from './FrameStage';
export { AssetStage, turnOf, type AssetPose, type AssetStageProps } from './AssetStage';
export { createStageTools, type StageToolsOptions } from './tools';
export { createFiller, type Drawn, type FillContext } from './fill';
export { drawThumbnail } from './thumbnail';
export { measureBody, useSolids } from './bodies';
export { FrameThumb } from './FrameThumb';
export { paintPlate, plateRequest, measureAgain, poseFrom, type PlaceText } from './jobs';
export { keepViews, paintRoom, shapeRoom } from './panorama';
export { pinProp, propIn, propOut } from './edits';
export { roomOf, sceneOfFrame, withMoves, type Moves } from './scene';
export { serverApi, stageResources, type StageApi, type StageContext } from './context';

export const stage = createStageTools({ placeText: () => '' });
