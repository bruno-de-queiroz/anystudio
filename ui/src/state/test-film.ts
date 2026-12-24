/** A made-up film in format 2 for the tests: two frames use the kitchen by day, one by night. */
import type { Project } from '../model';

const view = (id: string, i: string) => ({ id, n: '', i });

export const testFilm = (): Project & { rev: number } => ({
  v: 2,
  rev: 1,
  film: { links: [] },
  scenes: [{ id: 1, links: [] }],
  frames: [1, 2, 3].map((id) => ({
    id,
    sc: 1,
    ask: '',
    img: `frames/${id}.png`,
    links: [{ a: 'kitchen', s: id === 3 ? 'night' : 'day' }],
  })),
  assets: [
    {
      id: 'kitchen',
      t: 'Background',
      n: 'Kitchen',
      states: [
        { id: 'day', n: 'Day', views: [view('v1', 'k/day.png')] },
        { id: 'night', n: 'Night', views: [view('v2', 'k/night.png')] },
      ],
    },
  ],
  nextId: 10,
});
