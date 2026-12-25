import type { GenerateValues } from '../../components/organisms';
import type { ViewDraft } from '../../make';
import type { Film } from '../../make/tools';
import type { Id, Project } from '../../model';
import type { AssetShot, MakeInput, ModelInfo, PictureRequest, SceneFacts } from './picture';

export type Wanted = { frame: number; knobs: GenerateValues; read?: boolean } | { asset: Id; state: Id; draft: ViewDraft };

export type Shot = Pick<AssetShot, 'studio' | 'moved'>;

export interface Drawn {
  scene?: SceneFacts;
  models?: ModelInfo[];
  project?: Project;
  shot?(form: MakeInput, size: [number, number]): Promise<Shot>;
  fill(request: PictureRequest): Promise<PictureRequest>;
}

export type Draw = (film: Film, wanted: Wanted) => Promise<Drawn>;
