import { createMemoryHistory } from '@tanstack/react-router';
import { expect, test } from 'vitest';
import { createAppRouter } from './routes';

const at = async (path: string) => {
  const router = createAppRouter(undefined, createMemoryHistory({ initialEntries: [path] }));
  await router.load();
  const match = router.state.matches.at(-1)!;
  return [match.routeId, match.params];
};

test('each place has its address', async () => {
  expect(await at('/')).toEqual(['/', {}]);
  expect(await at('/scene/2')).toEqual(['/scene/$scene', { scene: 2 }]);
  expect(await at('/frame/14')).toEqual(['/frame/$frame', { frame: 14 }]);
  expect(await at('/asset/a1')).toEqual(['/asset/$asset', { asset: 'a1' }]);
  expect(await at('/asset/a1/s2')).toEqual(['/asset/$asset/$state', { asset: 'a1', state: 's2' }]);
});
