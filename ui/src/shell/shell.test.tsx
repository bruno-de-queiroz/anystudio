// @vitest-environment jsdom
import { act } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { todoPrompts, type Prompts } from '../make/tools';
import { oldFilm } from '../model/sample';
import { $, click, go, name, press, router, server, settle, start, stored, text, title, type, until, usePage } from './test-page';

const draws = vi.hoisted(() => ({}) as Record<string, number>);

vi.mock('./Header', async (load) => {
  const { createElement, memo, Profiler } = await import('react');
  const module = await load<typeof import('./Header')>();
  const count = () => void (draws.header = (draws.header ?? 0) + 1);
  return { ...module, Header: memo(() => createElement(Profiler, { id: 'header', onRender: count }, createElement(module.Header))) };
});
vi.mock('../screens/timeline', async () => {
  const { memo } = await import('react');
  return { TimelineScreen: memo(() => ((draws.timeline = (draws.timeline ?? 0) + 1), (<div />))) };
});
vi.mock('../screens/asset', () => ({
  AssetScreen: ({ state, onClose }: { state?: string; onClose: () => void }) => (
    <button data-a="close" data-state={state} data-place="asset" onClick={onClose} />
  ),
}));
vi.mock('../screens/frame', async () => {
  const { useFilmActions, useFrame } = await import('../state');
  return {
    FrameScreen: ({ id: frame }: { id: number }) => {
      const film = useFilmActions();
      const action = (useFrame(frame)?.action as string | undefined) ?? '';
      return (
        <div data-own-keys="">
          <textarea data-typed="" value={action} onChange={(e) => film.editFrame(frame, { action: e.target.value }, { merge: 'a' })} />
        </div>
      );
    },
  };
});

usePage();

describe('the shell', () => {
  it('opens a film in the old format and saves it as format 2', async () => {
    await start('/', { old: { ...oldFilm(), name: 'Old one', rev: 1 } });
    await until(() => expect(name()).toBe('Old one'));
    expect([location.search, document.title]).toEqual(['?film=old', 'Old one']);
    await go('/frame/1');
    await type('[data-typed]', 'She turns');
    await until(() => expect(server.films.old.v).toBe(2));
  });

  it('shows what the address says, and the film for what is not there', async () => {
    await start('/frame/2');
    await until(() => expect(title()).toBe('Frame 2'));
    await go('/scene/1');
    expect(title()).toBe('Scene 1');
    for (const bad of ['/frame/99', '/frame/x', '/scene/9', '/asset/none', '/no/such/page']) {
      await go(bad);
      await until(() => expect([router.state.location.pathname, title()]).toEqual(['/', 'Whole film']));
    }
  });

  it('leaves the asset open when its state is gone', async () => {
    await start('/frame/2');
    await go('/asset/kitchen/night');
    await until(() => expect($('[data-place=asset]')).not.toBeNull());
    await go('/asset/kitchen/none');
    await until(() => expect(router.state.location.pathname).toBe('/asset/kitchen'));
    expect($('[data-place=asset]')).not.toBeNull();
  });

  it('names the scene beside the title, and deletes from there after asking', async () => {
    await start('/frame/2');
    await until(() => expect(title()).toBe('Frame 2'));
    await click('[data-a=del]');
    await click('[data-answer=yes]');
    await until(() => expect(title()).toBe('Scene 1'));
    expect(text()).toContain('Frame 2 deleted');
    expect($<HTMLButtonElement>('[data-a=delS]').disabled).toBe(true);
  });

  it('closes the sheet until something is opened, also the same', async () => {
    await start('/frame/2');
    const open = () => act(() => router.navigate({ to: '/frame/$frame', params: { frame: 2 } }));
    await until(() => expect(title()).toBe('Frame 2'));
    await click('[data-a=shut]');
    expect($('[data-panel]')).toBeNull();
    await open();
    expect(title()).toBe('Frame 2');
    await click('[data-a=shut]');
    expect($('[data-panel]')).toBeNull();
    await open();
    expect(title()).toBe('Frame 2');
  });

  it('lays the asset over the frame, and goes back to it', async () => {
    await start('/frame/2');
    await go('/asset/kitchen/night');
    await until(() => expect($('[data-place=asset]').getAttribute('data-state')).toBe('night'));
    expect(title()).toBe('Frame 2');
    await click('[data-place=asset]');
    expect(router.state.location.pathname).toBe('/frame/2');
  });

  it('undoes and redoes, with buttons and keys, but not out of a text field or what has its own', async () => {
    await start('/frame/1');
    await type('[data-typed]', 'A');
    const value = () => $<HTMLTextAreaElement>('[data-typed]').value;
    await press($('[data-typed]'), 'z');
    await press($('[data-own-keys]'), 'z');
    expect(value()).toBe('A');
    await press(document.body, 'z');
    expect(value()).toBe('');
    await press(document.body, 'Z', true);
    expect(value()).toBe('A');
    await click('[data-a=undo]');
    expect(value()).toBe('');
    await click('[data-a=redo]');
    expect(value()).toBe('A');
  });

  it('keeps what another window wrote, and loads it on request', async () => {
    await start('/frame/1');
    await until(() => expect(name()).toBe('One'));
    server.films.one = { ...server.films.one, rev: 9, name: 'Theirs' };
    await type('[data-typed]', 'mine');
    await until(() => expect(text()).toContain('Your changes are not being saved'));
    expect(server.films.one.name).toBe('Theirs');
    await click('[data-dialog=confirm] [data-answer=no]');
    await click('[data-a=reload]');
    await until(() => expect(name()).toBe('Theirs'));
    expect($<HTMLTextAreaElement>('[data-typed]').value).toBe('');
  });

  it('offers to make a film when there is none', async () => {
    await start('/', {});
    await until(() => expect(text()).toContain('No films yet.'));
  });

  it('lists, makes and deletes films; the open one stops its jobs and is not saved again', async () => {
    stored.set('storyboard.jobs.one', JSON.stringify([{ uid: 'a', kind: 'pic', f: 1, id: 'job-9' }]));
    await start();
    server.queued.push('job-9');
    await click('[data-a=films]');
    await type('[data-new-film]', 'Second film');
    await click('[data-a=createFilm]');
    expect(text()).toContain('Choose a format for the film.');
    expect(server.films['second-film']).toBeUndefined();
    await click('[data-a=fmt]');
    await click('[data-value="9:16"]');
    await click('[data-a=createFilm]');
    await until(() => expect(name()).toBe('Second film'));
    expect(server.films['second-film']).toMatchObject({ v: 2, film: { format: '9:16' }, frames: [] });
    expect($('[data-dialog=films]')).toBeNull();

    await click('[data-a=films]');
    await click('[data-a=openFilm][data-id=one]');
    await until(() => expect(name()).toBe('One'));

    await click('[data-a=films]');
    await click('[data-a=delFilm][data-id=one]');
    expect(text()).toContain('Something is still being made for this film.');
    server.history['job-9'] = { outputs: {}, status: { status_str: 'interrupted', messages: [] } };
    await until(() => expect($('[data-now]').textContent).toBe(''));

    await click('[data-a=delFilm][data-id=one]');
    await until(() => expect(text()).toContain('its storyboard, 2 pictures and sounds and 1 clip (2.5 MB)'));
    await click('[data-dialog=confirm] [data-answer=yes]');
    await until(() => expect(name()).toBe('Second film'));
    expect(server.films.one).toBeUndefined();
    expect(server.asked.slice(server.asked.indexOf('DELETE /anystudio/project/one') + 1)).not.toContain('PUT /anystudio/project/one');
  });

  it('runs what is planned, and stops it', async () => {
    const prompts: Prompts = {
      ...todoPrompts,
      clip: (_film, frame) => ({ body: {}, frame, key: 'k' }),
      plan: () => ({ label: 'Run 1 clip', says: '1 of 1 clips to render', pictures: [], previews: [], clips: [1], join: false }),
    };
    await start('/', undefined, prompts);
    await until(() => expect(name()).toBe('One'));
    await click('[data-a=run]');
    await until(() => expect($('[data-now]').textContent).toBe('Frame 1: Rendering clip, waiting'));
    expect($('[data-will]').textContent).toBe('Rendering clip 1 of 1');
    await act(async () => server.sockets[0]!.say({ type: 'execution_start', data: { prompt_id: 'job-1' } }));
    expect($('[data-now]').textContent).toBe('Frame 1: Rendering clip, starting');
    await click('[data-a=stop]');
    expect([server.queued, $('[data-a=stop]'), $('[data-will]').textContent]).toEqual([[], null, '1 of 1 clips to render']);
  });

  it('draws only the place that is typed into', async () => {
    await start('/frame/1');
    await until(() => expect(name()).toBe('One'));
    delete draws.timeline;
    await type('[data-typed]', 'S');
    await settle(400);
    delete draws.header;
    await type('[data-typed]', 'Sh');
    await type('[data-typed]', 'She');
    await settle(800);
    await until(() => expect(server.films.one.frames[0].action).toBe('She'));
    expect([draws.header, draws.timeline]).toEqual([undefined, undefined]);
  });
});
