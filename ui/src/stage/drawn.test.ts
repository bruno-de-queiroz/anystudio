import { describe, expect, it } from 'vitest';
import { migrate } from '../model/migrate';
import { oldFilm } from '../model/sample';
import { createDraw } from './drawn';

const knobs = { model: 'qwen', mp: 1, seed: 1, layout: 'single' as const, lifelike: false, faces: true, control: 1, loras: {} };

describe('createDraw', () => {
  it('leaves a frame without a real place to the filler', async () => {
    const project = migrate(oldFilm());
    const draw = createDraw({ resources: () => ({}) as never, models: async () => [{ id: 'qwen', name: 'Qwen', posed: true }] });
    const got = await draw({ id: 'film', project }, { frame: project.frames[0]!.id, knobs });
    expect(got.scene).toBeUndefined();
    expect(got.models).toHaveLength(1);
    const request = { model: 'qwen' as const, prompt: '', images: ['a.png'], width: 8, height: 8 };
    await expect(got.fill(request as never)).resolves.toMatchObject({ images: ['a.png'] });
  });
});
