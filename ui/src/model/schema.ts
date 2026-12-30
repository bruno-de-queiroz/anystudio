/**
 * The data of a film, format 2. See docs/STRUCTURE.md for the rules. The TypeScript types in types.ts and project.ts
 * come from here. Every object keeps the fields it does not know, so a film never fails to load because of one.
 */
import { z } from 'zod';
import { STRENGTH } from './knobs';

const obj = <S extends z.ZodRawShape>(shape: S): z.ZodType<z.output<z.ZodObject<S>>> =>
  z.looseObject(shape) as unknown as z.ZodType<z.output<z.ZodObject<S>>>;

export const idSchema = z.string();
export const assetTypeSchema = z.enum(['Character', 'Background', 'Prop', 'Style', 'Light', 'Sound', 'Map', 'Other']);
export const levelSchema = z.enum(['film', 'scene', 'frame']);

export const recipeSchema = z.looseObject({
  prompt: z.string().optional(),
  seed: z.number().optional(),
  pm: z.string().optional(),
  mp: z.number().optional(),
  pics: z.array(obj({ i: z.string(), use: z.string(), as: z.enum(['look', 'prop', '']).optional().catch(undefined) })).optional(),
  real: z.boolean().optional(),
  faces: z.boolean().optional(),
  loras: z.record(z.string(), z.array(obj({ name: z.string(), on: z.boolean(), strength: z.number() }))).optional(),
  control: z.number().optional(),
  layout: z.enum(['single', 'grid', 'turntable']).optional(),
  forms: z.string().optional(),
  camera: z.unknown().optional(),
});

const size = {
  tall: z.number().optional(),
  wide: z.number().optional(),
  kg: z.number().optional(),
};

export const viewSchema = obj({
  id: idSchema,
  n: z.string(),
  i: z.string(),
  multi: z.enum(['body', 'face', '']).optional(),
  say: z.string().optional(),
  made: recipeSchema.optional(),
});

export const versionSchema = obj({
  look: z.string().optional(),
  wear: z.string().optional(),
  views: z.array(viewSchema),
});

const pinSchema = obj({ x: z.number(), y: z.number().optional(), z: z.number(), t: z.number().optional(), h: z.number(), form: obj({ i: z.string(), wide: z.number(), deep: z.number() }).optional() });

const foundSchema = obj({
  img: z.string(),
  busy: z.string().optional(),
  eye: z.number().nullish(),
  items: z.array(obj({ t: assetTypeSchema, n: z.string(), keep: z.boolean().optional(), look: z.string().optional(), b: z.tuple([z.number(), z.number(), z.number(), z.number()]), z: z.number().optional() })),
});

export const stateSchema = obj({
  ...size,
  id: idSchema,
  n: z.string(),
  wear: z.string().optional(),
  note: z.string().optional(),
  look: z.string().optional(),
  views: z.array(viewSchema),
  vers: z.array(versionSchema).optional(),
  room: z.looseObject({ i: z.string() }).optional(),
  body: z.looseObject({ i: z.string() }).optional(),
  props: z.record(idSchema, pinSchema).optional(), // where the props of a scenario stand in it
  found: foundSchema.optional(), // what was seen in its picture, until it is used or dismissed
});

export const assetSchema = obj({
  ...size,
  id: idSchema,
  t: assetTypeSchema,
  n: z.string(),
  look: z.string().optional(),
  how: z.string().optional(),
  ownStyle: z.boolean().optional(), // its pictures do not get the visual style of the film
  states: z.array(stateSchema).min(1),
});

export const linkSchema = obj({
  a: idSchema,
  s: idSchema,
  how: z.string().optional(),
});

export const loraSchema = obj({
  name: z.string(),
  on: z.boolean(),
  strength: z.number().min(STRENGTH.min).max(STRENGTH.max),
});
export type LoraSetting = z.infer<typeof loraSchema>;

const holder = {
  links: z.array(linkSchema),
  how: z.record(z.string(), z.string()).optional(),
};

export const holderSchema = z.looseObject(holder);
export const filmSchema = z.looseObject({
  ...holder,
  seed: z.number().optional(),
  random: z.boolean().optional(), // every picture and clip draws a new seed
  control: z.number().min(STRENGTH.min).max(STRENGTH.max).optional(),
  loras: z.record(z.string(), z.array(loraSchema)).optional(),
});

export const sceneSchema = z.looseObject({ ...holder, id: z.number() });
export const frameSchema = z.looseObject({
  ...holder,
  id: z.number(),
  sc: z.number(),
});

export const projectSchema = z.looseObject({
  v: z.literal(2),
  name: z.string().optional(),
  film: filmSchema,
  scenes: z.array(sceneSchema),
  frames: z.array(frameSchema),
  assets: z.array(assetSchema),
  /** The number of the next new id, so that an id is never used twice. */
  nextId: z.number(),
});
