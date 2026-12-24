/* Which picture models a frame can use. Figures in a real place need a model that follows their poses. */
import { NO_FIGURES } from '../../../model/knobs';
import type { Model } from './types';

/** The three picture models, in the order they are offered. */
export const MODELS: Model[] = ['qwen', 'klein', 'pimage'];

/** A model as /anystudio/models lists it: posed means its pose ControlNet is installed. */
export interface ModelInfo {
  id: Model;
  name?: string;
  posed?: boolean;
}

/** What decides about the models of a frame. */
export interface FigureFacts {
  /** The frame's background has a 3D shape the camera can move in. */
  inPlace: boolean;
  /** Characters of the frame that can stand there. */
  characters: number;
  /** A character can stand there, or a prop has been put there. */
  figures: boolean;
}

export interface OfferedModel {
  id: Model;
  /** Why it is greyed out. */
  off?: string;
}

/** H3 needs somebody whose pose it can follow, and mixes up more than eight people. */
export const H3_PEOPLE = 'It follows the poses of one to eight people';

export const isPosed = (models: ModelInfo[], id: Model): boolean => !!models.find((m) => m.id === id)?.posed;

export const h3Fits = (people: number): boolean => people > 0 && people < 9;

/** Every model, with the reason when it cannot paint this frame. Without Qwen's ControlNet all are offered. */
export function frameModels(models: ModelInfo[], stage?: FigureFacts): OfferedModel[] {
  const limited = !!stage && isPosed(models, 'qwen') && stage.inPlace && stage.figures;
  return models.map(({ id, posed }) => {
    if (!limited) return { id };
    if (!posed) return { id, off: NO_FIGURES };
    return id === 'pimage' && !h3Fits(stage.characters) ? { id, off: H3_PEOPLE } : { id };
  });
}

/** The model that paints: the chosen one, or Qwen when that one is greyed out. */
export const frameModel = (chosen: Model, offered: OfferedModel[]): Model => (offered.some((m) => m.id === chosen && m.off) ? 'qwen' : chosen);
