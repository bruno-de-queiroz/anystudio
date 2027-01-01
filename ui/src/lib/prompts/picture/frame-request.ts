import { faceRefs, framePicture, type FrameText } from './frame';
import { hasModel, type ModelInfo } from './models';
import { castOf, type Cast } from './place/common';
import type { SceneFacts } from './place/facts';
import { frontText, placeText } from './place/guided';
import { peopleOf } from './place/people';
import { wholeText } from './place/whole';
import { pictureRequest, type FilmFacts } from './request';
import { frameMegapixels, sizeAt } from './size';
import { formatSize } from '../../../model/formats';
import { seedOfFilm } from '../../../model/seed';
import type { FrameInput, PictureRequest, UsedPicture } from './types';

export interface Stage {
  facts: SceneFacts;
  models: ModelInfo[];
}

export type FrameWay = 'plain' | 'whole' | 'empty' | 'cast';

export function frameWay(f: Pick<FrameInput, 'model'>, stage?: Stage): FrameWay {
  if (!stage) return 'plain';
  if (f.model === 'h3image' && stage.facts.around) return 'whole';
  return stage.facts.people.length || stage.facts.things.length ? 'cast' : 'empty';
}

const castIn = (f: FrameInput, stage?: Stage): Cast => castOf(f, stage!.facts);

function textOf(f: FrameInput, stage?: Stage): FrameText {
  if (!stage) return framePicture(f);
  return frameWay(f, stage) === 'whole' ? wholeText(f, castIn(f, stage), stage.facts) : placeText(f, castIn(f, stage));
}

const withPictures = (text: string, pictures: string[]) => text + (pictures.length ? '\n\n' + pictures.map((n, i) => `<image${i + 1}>  ${n}`).join('\n') : '');

export function frameAsk(f: FrameInput, stage?: Stage): string {
  const q = textOf(f, stage);
  const cast = frameWay(f, stage) === 'cast' ? castIn(f, stage) : undefined;
  const people = cast ? peopleOf(cast, f.art.wardrobe) : [];
  if (!cast && !q.text) return 'The place from this camera, as it is. Nothing is added to it.';
  return [
    q.text && withPictures(q.text, q.images.map((x) => x.n)),
    ...people.map(({ words }, k) => {
      const { n } = cast!.people[k]!.a;
      return `${n}\n${withPictures(words.replace('{pose}', '(The pose of the figure, in one sentence.)'), ['The part of the picture around them', n, 'The pose, as lines'])}`;
    }),
    cast && frontText(cast) && withPictures(frontText(cast), ['The picture with the people, and the things in front of them']),
  ].filter(Boolean).join('\n\n\n');
}

/** The pictures of the film that a frame is made from. The 3D view of a place counts as its background. */
export function framePictures(f: FrameInput, stage?: Stage): UsedPicture[] {
  const way = frameWay(f, stage);
  const sent = textOf(f, stage).images.flatMap(({ i, n }) => (typeof i === 'string' ? [{ i, n }] : i.grid.map((x) => ({ i: x, n }))));
  const main = (id: string) => f.assets.find((a) => a.id === id)!.i;
  const { people, things } = way === 'cast' || way === 'whole' ? castIn(f, stage) : { people: [], things: [] };
  const all = [
    ...[...people, ...things].map(({ a }) => ({ i: a.i, n: a.n })),
    ...sent.map(({ i, n }) => ({ i: /^@one\w*:/.test(i) ? main(i.split(':')[1]!) : i.replace('@paint:', ''), n })),
    ...(way === 'plain' ? faceRefs(f).map((x) => ({ i: x.image, n: x.name })) : f.assets.filter((a) => a.t === 'Background' && a.i).map(({ i, n }) => ({ i, n }))),
  ];
  return all.filter((x, k) => !x.i.startsWith('@') && all.findIndex((y) => y.i === x.i) === k);
}

export function frameRequest(f: FrameInput, film: FilmFacts, stage?: Stage): PictureRequest {
  const way = frameWay(f, stage);
  const size = sizeAt(formatSize(film.format), frameMegapixels(f.model, film.megapixels));
  if (way === 'whole') {
    const { text, images } = textOf(f, stage);
    return { ...pictureRequest({ model: f.model, prompt: text, images: images.map((x) => x.i), size, seed: seedOfFilm(film) }), ...(/\{(made|things)/.test(text) && { surfaces: '@panorama' }) };
  }
  const text = stage ? placeText(f, castIn(f, stage)) : { ...framePicture(f), whole: false };
  const images = text.images.map((x) => (x.i === '@stage' ? stage!.facts.place : x.i));
  const base = {
    model: f.model,
    prompt: text.text,
    size,
    seed: seedOfFilm(film),
  };
  if (way === 'plain') return pictureRequest({ ...base, images, faces: faceRefs(f) });
  if (way === 'empty' && text.text && f.model !== 'qwen') return pictureRequest({ ...base, images });
  if (way === 'empty') return { ...pictureRequest({ ...base, model: 'qwen', images: images.slice(1) }), place: '@stage' };
  if (!hasModel(stage!.models, 'qwen')) throw new Error('People and things are painted into a place by Qwen Image 2.1, and its files are not there.');
  const cast = castIn(f, stage);
  const behind = cast.things.some((x) => !x.front);
  const front = frontText(cast);
  return {
    ...pictureRequest({ ...base, model: 'qwen', images: images.slice(1) }),
    place: behind ? '@cast' : '@stage',
    ...(behind && !text.whole && { spots: '@spots' }),
    ...(cast.people.length && { people: peopleOf(cast, f.art.wardrobe) }),
    ...(front && { front: '@front', front_spots: '@frontSpots', front_words: front }),
  };
}
