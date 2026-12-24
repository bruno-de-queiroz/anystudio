import { expect, test } from 'vitest';
import { migrate } from './migrate';
import { oldFilm } from './sample';
import { projectSchema } from './schema';

test('a moved film is valid, and fields nobody knows stay where they are', () => {
  const film = migrate(oldFilm());
  expect(projectSchema.parse(film)).toEqual(film);

  const more = structuredClone(film) as Record<string, any>;
  more.later = 1;
  more.assets[0].later = 2;
  more.assets[0].states[0].later = 3;
  more.assets[0].states[0].views[0].later = 4;
  more.frames[0].links[0].later = 5;
  expect(projectSchema.parse(more)).toEqual(more);
});

test('a film without what it needs is not one', () => {
  const film = migrate(oldFilm());
  expect(projectSchema.safeParse({ ...film, frames: undefined }).success).toBe(false);
});

test('a reference that was a floor plan loads as a plain picture', () => {
  const film = migrate(oldFilm());
  const view = film.assets[0]!.states[0]!.views[0]!;
  view.made = { pics: [{ i: 'plan.png', use: '', as: 'plan' as never }] };
  const read = projectSchema.parse(film).assets[0]!.states[0]!.views[0]!;
  expect(read.made!.pics![0]!.as).toBeUndefined();
});
