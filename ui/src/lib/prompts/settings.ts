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
