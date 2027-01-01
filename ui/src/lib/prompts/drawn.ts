import type { GenerateValues } from '../../components/organisms';
import type { ViewDraft } from '../../make';
import type { Film } from '../../make/tools';
import type { Id, Project } from '../../model';
import type { AssetShot, MakeInput, Model, ModelInfo, PictureRequest, SceneFacts } from './picture';

export type Wanted = { frame: number; knobs: GenerateValues; read?: boolean } | { asset: Id; state: Id; draft: ViewDraft };

export type Shot = Pick<AssetShot, 'studio' | 'moved'>;

export interface Drawn {
  scene?: SceneFacts;
  model?: Model; // what paints this frame, when it is not the one that was asked for
  models?: ModelInfo[];
  project?: Project;
  shot?(form: MakeInput, size: [number, number]): Promise<Shot>;
  fill(request: PictureRequest): Promise<PictureRequest>;
}

export type Draw = (film: Film, wanted: Wanted) => Promise<Drawn>;
