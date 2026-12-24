import { afterEach, describe, expect, it, vi } from 'vitest';
import { oldFilm } from '../model/sample';
import { fakeServer } from './fake-server';
import { clientId, serverBackend } from './server';

afterEach(() => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

const film = () => fakeServer({ one: { ...oldFilm(), rev: 3 } });

describe('the backend on the server', () => {
  it('loads a film of the old format as format 2, and saves it with its revision', async () => {
    const server = film();
    const backend = serverBackend('me');
    const loaded = (await backend.load('one')) as { v: number; rev: number };
    expect([loaded.v, loaded.rev]).toEqual([2, 3]);
    expect(await backend.save('one', loaded)).toEqual({ rev: 4 });
    expect(server.films.one.v).toBe(2);
    await expect(backend.save('one', loaded)).rejects.toMatchObject({ status: 409 });
  });

  it('says in plain words what went wrong', async () => {
    const server = film();
    const backend = serverBackend('me');
    server.refuse = { status: 400, body: { node_errors: { picture: { errors: [{ message: 'Value not in list', details: 'model' }] } } } };
    await expect(backend.send({})).rejects.toThrow('ComfyUI refused the job: Value not in list. model');
    server.refuse = { status: 500, body: {} };
    await expect(backend.queue()).rejects.toThrow('ComfyUI answered with error 500');
    server.down = true;
    await expect(backend.load('one')).rejects.toThrow('ComfyUI is not answering. Check that it is running.');
  });

  it('queues under its own name, follows and cancels', async () => {
    const server = film();
    const backend = serverBackend('me');
    const id = await backend.send({ a: 1 });
    expect(server.sent['POST /prompt']).toEqual({ prompt: { a: 1 }, client_id: 'me' });
    expect(await backend.queue()).toEqual([id]);
    expect(await backend.history(id)).toBeUndefined();
    server.history[id] = { outputs: {}, status: { status_str: 'success', messages: [] } };
    expect((await backend.history(id))!.status.status_str).toBe('success');
    await backend.cancel([id]);
    expect(await backend.queue()).toEqual([]);
    expect(server.sent['POST /interrupt']).toEqual({ prompt_id: id });
  });

  it('hears how far a job is, and connects again after a break', () => {
    vi.useFakeTimers();
    vi.stubGlobal('location', { protocol: 'http:', host: 'here' });
    const server = film();
    const heard: object[] = [];
    const stop = serverBackend('me').onProgress((e) => heard.push(e));
    const [first] = server.sockets;
    expect(first!.url).toBe('ws://here/ws?clientId=me');
    first!.say({ type: 'progress', data: { prompt_id: 'p', value: 2, max: 4, node: 'sample' } });
    first!.say({ type: 'status', data: {} });
    first!.say('no json');
    first!.say(new ArrayBuffer(1));
    expect(heard).toEqual([{ type: 'progress', id: 'p', value: 2, max: 4, node: 'sample' }]);
    first!.close();
    vi.advanceTimersByTime(2000);
    expect(server.sockets).toHaveLength(2);
    stop();
    vi.advanceTimersByTime(5000);
    expect([server.sockets.length, server.sockets[1]!.closed]).toEqual([2, true]);
  });

  it('keeps its name over a reload', () => {
    const map = new Map<string, string>();
    const storage = { getItem: (k: string) => map.get(k) ?? null, setItem: (k: string, v: string) => void map.set(k, v) };
    expect(clientId(storage)).toBe(clientId(storage));
  });
});
