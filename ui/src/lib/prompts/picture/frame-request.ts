import { faceRefs, framePicture, type FrameText } from './frame';
import { h3Fits, isPosed, type ModelInfo } from './models';
import { emptyText } from './place/empty';
import { guidedText } from './place/guided';
import { posedText } from './place/h3';
import type { SceneFacts } from './place/facts';
import { pictureRequest, type FilmFacts } from './request';
import { frameMegapixels, seedOf, sizeAt } from './size';
import { formatSize } from '../../../model/formats';
import type { FrameInput, PictureRequest } from './types';

export interface Stage {
  facts: SceneFacts;
  models: ModelInfo[];
}

export type FrameWay = 'plain' | 'empty' | 'h3' | 'qwen' | 'reference';

export function frameWay(f: FrameInput, stage?: Stage): FrameWay {
  if (!stage) return 'plain';
  const { facts, models } = stage;
  if (!facts.people.length && !facts.things.length) return 'empty';
  if (f.model === 'pimage' && h3Fits(facts.people.length) && isPosed(models, 'pimage')) return 'h3';
  return isPosed(models, 'qwen') ? 'qwen' : 'reference';
}

function textOf(f: FrameInput, way: FrameWay, stage?: Stage): FrameText {
  switch (way) {
    case 'plain':
      return framePicture(f);
    case 'empty':
      return emptyText(f);
    case 'h3':
      return posedText(f, stage!.facts);
    default:
      return guidedText(f, stage!.facts, way === 'reference');
  }
}

export function frameAsk(f: FrameInput, stage?: Stage): string {
  const q = textOf(f, frameWay(f, stage), stage);
  return q.text + (q.images.length ? '\n\n' + q.images.map((x, i) => `<image${i + 1}>  ${x.n}`).join('\n') : '');
}

function refsOf(text: FrameText, facts: SceneFacts): FrameText['images'][number]['i'][] {
  const map = facts.things.length ? '@map' : '@poses';
  return text.images.map((x) => (x.i === '@stage' ? facts.place : x.i === '@map' ? map : x.i));
}

export function frameRequest(f: FrameInput, film: FilmFacts, stage?: Stage): PictureRequest {
  const way = frameWay(f, stage);
  const text = textOf(f, way, stage);
  const base = {
    model: f.model,
    prompt: text.text,
    size: sizeAt(formatSize(film.format), frameMegapixels(f.model, film.megapixels)),
    seed: seedOf(film.seed),
  };
  if (way === 'plain') return pictureRequest({ ...base, images: text.images.map((x) => x.i), faces: faceRefs(f) });
  const { facts } = stage!;
  const images = refsOf(text, facts);
  const faces = faceRefs(f);
  switch (way) {
    case 'empty':
      return pictureRequest({ ...base, images });
    case 'h3':
      return { ...pictureRequest({ ...base, images: images.slice(1), faces }), place: facts.place, poses: facts.joints };
    case 'qwen':
      return { ...pictureRequest({ ...base, model: 'qwen', images, faces }), place: facts.place, poses: '@poses', spots: '@spots' };
    default:
      return pictureRequest({ ...base, images, faces, drawn_pose: true });
  }
}
