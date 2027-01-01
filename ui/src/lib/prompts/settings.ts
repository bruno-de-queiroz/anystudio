import type { GenerateValues } from '../../components/organisms';
import { seedOfFilm, type Project } from '../../model';
import { frameModel, type ModelInfo } from './picture';

interface Kept {
  fmp?: number;
  seed?: number;
  random?: boolean;
  noFaces?: boolean;
  control?: number;
  loras?: GenerateValues['loras'];
}

export function pictureSettings(p: Project, frame: number, models?: ModelInfo[], usual: GenerateValues['loras'] = {}): GenerateValues {
  const film = p.film as Kept;
  return {
    model: frameModel(p, frame, models),
    mp: Number(film.fmp) || 2,
    seed: seedOfFilm(film),
    random: !!film.random,
    layout: 'single',
    lifelike: false,
    faces: !film.noFaces,
    control: film.control ?? 1,
    loras: { ...usual, ...film.loras },
  };
}
