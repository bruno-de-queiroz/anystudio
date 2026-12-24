/** The picture models this computer can run. */
import { z } from 'zod';
import { get } from './http';

const model = z.looseObject({
  id: z.string(),
  name: z.string(),
  /** Its pose ControlNet is there. */
  posed: z.boolean().default(false),
});
export type ModelInfo = z.infer<typeof model>;

export const listModels = () => get(z.array(model), '/anystudio/models');
