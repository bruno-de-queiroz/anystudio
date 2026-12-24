/* The settings a film keeps for its pictures, as the Generate panel and Run both use them. */
import type { GenerateValues } from '../../components/organisms';
import type { Project } from '../../model';
import { DEFAULT_SEED } from './picture/size';

interface Kept {
  pm?: string;
  fmp?: number;
  seed?: number;
  noFaces?: boolean;
  control?: number;
  loras?: GenerateValues['loras'];
}

/** `usual` are the LoRAs of each model when the film has chosen none. Without them the node takes its own. */
export function pictureSettings(p: Project, usual: GenerateValues['loras'] = {}): GenerateValues {
  const film = p.film as Kept;
  return {
    model: film.pm ?? 'qwen',
    mp: Number(film.fmp) || 2,
    seed: film.seed ?? DEFAULT_SEED,
    layout: 'single',
    lifelike: false,
    faces: !film.noFaces,
    control: film.control ?? 1,
    loras: { ...usual, ...film.loras },
  };
}
