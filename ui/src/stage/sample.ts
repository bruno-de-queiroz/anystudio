import { vi } from 'vitest';
import type { Project } from '../model';
import type { StageApi } from './context';

export const ROOM_CAM = { yaw: 0, pitch: 8, dist: 5, lens: 35 };

const GEO = {
  w: 8,
  h: 8,
  p: Array.from({ length: 81 }, (_, i) => [((i % 9) - 4) * 75, 0, (Math.floor(i / 9) - 4) * 75]),
};
export const ROOM = { i: 'room.png', cam: ROOM_CAM, geo: GEO, shape: 'shape.png' };

const asset = (id: string, t: string, n: string, state: object = {}, view: object = {}) => ({
  id,
  t,
  n,
  states: [{ id: `${id}s`, n: 'Default', views: [{ id: `${id}v`, n: '', i: `${n.toLowerCase()}.png`, ...view }], ...state }],
});

export const stageFilm = (frame: object = {}, film: object = {}) =>
  ({
    v: 2,
    film: { links: [], format: '16:9', ...film },
    scenes: [{ id: 1, links: [] }],
    frames: [
      {
        id: 1,
        sc: 1,
        ask: 'Mara waits by the door.',
        cam: { ...ROOM_CAM },
        links: [{ a: 'room', s: 'rooms' }, { a: 'mara', s: 'maras' }],
        ...frame,
      },
    ],
    assets: [asset('room', 'Background', 'Room', { room: ROOM }), asset('mara', 'Character', 'Mara', { tall: 1.6 }, { multi: '' })],
    nextId: 50,
  }) as unknown as Project;

export const figure = (more: object = {}) => ({ x: 0, z: 0, y: 0, t: 0, h: 1.6, ps: 'stand', ...more });

export function fakeApi() {
  const graph = () => vi.fn(async () => ({}));
  return {
    extractGraph: graph(),
    bodyGraph: graph(),
    solidGraph: graph(),
    seatProps: vi.fn(async () => ({})),
    planOf: vi.fn(async () => 'camera/plan.png'),
    depthGraph: graph(),
    outlinesGraph: graph(),
    roomGraph: graph(),
    poseGraph: graph(),
    sharpGraph: graph(),
    pictureGraph: graph(),
    upload: vi.fn(async (_film: string, folder: string, _data: Blob, name: string) => `${folder}/${name}`),
    fileSrc: (_film: string, path: string | undefined) => path ?? '',
  } satisfies StageApi;
}

export function fakeCanvas() {
  const context = new Proxy(
    {
      getImageData: (_x: number, _y: number, w: number, h: number) => ({ data: new Uint8ClampedArray(w * h * 4) }),
      createImageData: (w: number, h: number) => ({ data: new Uint8ClampedArray(w * h * 4) }),
      measureText: () => ({ width: 1 }),
    } as Record<string, unknown>,
    { get: (at, key: string) => at[key] ?? (() => {}), set: () => true },
  );
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(context as never);
  vi.spyOn(HTMLCanvasElement.prototype, 'toBlob').mockImplementation((done) => done(new Blob(['x'])));
  vi.spyOn(HTMLCanvasElement.prototype, 'toDataURL').mockImplementation(function (this: HTMLCanvasElement) {
    return `data:${this.width}x${this.height}`;
  });
}
