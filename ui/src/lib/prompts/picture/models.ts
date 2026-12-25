import { NO_FIGURES } from '../../../model/knobs';
import type { Model } from './types';

export const MODELS: Model[] = ['qwen', 'klein', 'pimage'];

export interface ModelInfo {
  id: Model;
  name?: string;
  posed?: boolean;
}

export interface FigureFacts {
  inPlace: boolean;
  characters: number;
  figures: boolean;
}

export interface OfferedModel {
  id: Model;
  off?: string;
}

export const H3_PEOPLE = 'It follows the poses of one to eight people';

export const isPosed = (models: ModelInfo[], id: Model): boolean => !!models.find((m) => m.id === id)?.posed;

export const hasModel = (models: ModelInfo[], id: Model): boolean => models.some((m) => m.id === id);

export const h3Fits = (people: number): boolean => people > 0 && people < 9;

export function frameModels(models: ModelInfo[], stage?: FigureFacts): OfferedModel[] {
  const limited = !!stage && hasModel(models, 'qwen') && stage.inPlace && stage.figures;
  return models.map(({ id, posed }) => {
    if (!limited || id === 'qwen') return { id };
    if (!posed) return { id, off: NO_FIGURES };
    return id === 'pimage' && !h3Fits(stage.characters) ? { id, off: H3_PEOPLE } : { id };
  });
}
