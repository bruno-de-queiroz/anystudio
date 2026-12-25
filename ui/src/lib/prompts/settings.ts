import type { GenerateValues } from '../../components/organisms';
import { seedOfFilm, type Project } from '../../model';

interface Kept {
  pm?: string;
  fmp?: number;
  seed?: number;
  random?: boolean;
  noFaces?: boolean;
  control?: number;
  loras?: GenerateValues['loras'];
}

export function pictureSettings(p: Project, usual: GenerateValues['loras'] = {}): GenerateValues {
  const film = p.film as Kept;
  return {
    model: film.pm ?? 'qwen',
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
