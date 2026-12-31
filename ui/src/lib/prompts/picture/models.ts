import { NO_FIGURES } from '../../../model/knobs';
import type { Model } from './types';

export const MODELS: Model[] = ['qwen', 'klein', 'pimage', 'h3image'];

export interface ModelInfo {
  id: Model;
  name?: string;
  posed?: boolean;
}

export interface FigureFacts {
  inPlace: boolean;
  figures: boolean;
  around: boolean; // it has a panorama, or gets one
}

export interface OfferedModel {
  id: Model;
  off?: string;
}

export const hasModel = (models: ModelInfo[], id: Model): boolean => models.some((m) => m.id === id);

export function frameModels(models: ModelInfo[], stage?: FigureFacts): OfferedModel[] {
  const limited = !!stage && hasModel(models, 'qwen') && stage.inPlace && stage.figures;
  return models.map(({ id }) => (limited && id !== 'qwen' && !(id === 'h3image' && stage.around) ? { id, off: NO_FIGURES } : { id }));
}
