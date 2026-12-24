import { afterEach, describe, expect, test, vi } from 'vitest';
import { migrate } from '../model/migrate';
import { oldFilm } from '../model/sample';
import { ApiError, loadFilm, saveFilm, upload } from '.';

function answers(body: unknown, status = 200) {
  const fetch = vi.fn(async (_url: string, _init?: RequestInit) => new Response(JSON.stringify(body), { status }));
  vi.stubGlobal('fetch', fetch);
  return fetch;
}

afterEach(() => vi.unstubAllGlobals());

describe('api', () => {
  test('a film of the old format comes in as the new one, with its revision', async () => {
    answers({ ...oldFilm(), rev: 7 });
    const { project, rev } = await loadFilm('a-film');
    expect(rev).toBe(7);
    const { rev: _old, ...film } = migrate(oldFilm());
    expect(project).toEqual(film);
  });

  test('saving sends the revision and gives the next one', async () => {
    const fetch = answers({ rev: 8 });
    expect(await saveFilm('a-film', migrate(oldFilm()), 7)).toBe(8);
    const [url, init] = fetch.mock.calls[0]!;
    expect([url, init!.method, JSON.parse(init!.body as string).rev]).toEqual(['/anystudio/project/a-film', 'PUT', 7]);
  });

  test('a refusal carries its text and status', async () => {
    answers({ error: 'This film was changed in another window' }, 409);
    await expect(saveFilm('a-film', migrate(oldFilm()), 1)).rejects.toMatchObject({ status: 409, message: 'This film was changed in another window' });
  });

  test('no answer and a wrong answer are errors too', async () => {
    vi.stubGlobal('fetch', async () => { throw new TypeError('down'); });
    await expect(loadFilm('a')).rejects.toThrow('ComfyUI is not answering');
    answers({ nothing: 1 });
    await expect(upload('a', 'frames', new Blob(['x']), 'a.png')).rejects.toBeInstanceOf(ApiError);
  });
});
