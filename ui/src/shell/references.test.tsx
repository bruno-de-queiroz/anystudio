// @vitest-environment jsdom
/** The real frame screen on the page: an asset it opens can be closed again. */
import { describe, expect, it, vi } from 'vitest';
import { $, click, router, start, until, usePage } from './test-page';

vi.mock('../screens/timeline', () => ({ TimelineScreen: () => null }));
vi.mock('../screens/asset', () => ({
  AssetScreen: ({ onClose }: { onClose: () => void }) => <button data-a="close" data-place="asset" onClick={onClose} />,
}));

usePage();

describe('an asset opened from a frame', () => {
  it('is in the address, and closes back to the frame', async () => {
    await start('/frame/1');
    await click('[data-type=Background] button[title="Look closer"]');
    await until(() => expect(router.state.location.pathname).toMatch(/^\/asset\//));
    await click('[data-place=asset]');
    await until(() => expect([router.state.location.pathname, $('[data-place=asset]')]).toEqual(['/frame/1', null]));
  });
});
