/* The 3D stage as the app uses it: the camera views, the jobs that read and place, and the pictures of a request */
import { createStageTools } from './tools';

export { StageView, type StageHandle, type StageViewProps } from './StageView';
export { FrameStage } from './FrameStage';
export { AssetStage, turnOf, type AssetPose, type AssetStageProps } from './AssetStage';
export { createStageTools, knownFor, type StageToolsOptions } from './tools';
export { createFiller, type Drawn, type FillContext } from './fill';
export { drawThumbnail } from './thumbnail';
export { paintPlate, plateRequest, nameSpots, type PlaceText } from './jobs';
export { sceneOfFrame } from './scene';
export { serverApi, stageResources, type StageApi, type StageContext } from './context';

/* the picture node writes the words for an empty place itself, as the old app left it to it */
export const stage = createStageTools({ placeText: () => '' });
