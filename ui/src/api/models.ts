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

const loraFiles = z.looseObject({
  files: z.array(z.string()),
  /** What each picture model comes with. */
  models: z.record(z.string(), z.array(z.looseObject({ name: z.string(), role: z.string().optional(), strength: z.number().default(1), there: z.boolean().default(true) }))),
});
export type LoraFiles = z.infer<typeof loraFiles>;

export const listLoras = () => get(loraFiles, '/anystudio/loras');
