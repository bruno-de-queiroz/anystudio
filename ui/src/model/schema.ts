/**
 * The data of a film, format 2. See docs/STRUCTURE.md for the rules. The TypeScript types in types.ts and project.ts
 * come from here. Every object keeps the fields it does not know, so a film never fails to load because of one.
 */
import { z } from 'zod';
import { STRENGTH } from './knobs';

/** Keeps unknown fields when it reads, and has only the named ones as a type, so a typo does not compile. */
const obj = <S extends z.ZodRawShape>(shape: S): z.ZodType<z.output<z.ZodObject<S>>> =>
  z.looseObject(shape) as unknown as z.ZodType<z.output<z.ZodObject<S>>>;

export const idSchema = z.string();
export const assetTypeSchema = z.enum(['Character', 'Background', 'Prop', 'Style', 'Light', 'Sound', 'Map', 'Other']);
export const levelSchema = z.enum(['film', 'scene', 'frame']);

/** How a picture was made: enough to make it again. */
export const recipeSchema = z.looseObject({
  prompt: z.string().optional(),
  seed: z.number().optional(),
  pm: z.string().optional(),
  mp: z.number().optional(),
  pics: z.array(obj({ i: z.string(), use: z.string() })).optional(),
  /** Lifelike. */
  real: z.boolean().optional(),
  faces: z.boolean().optional(),
  loras: z.record(z.string(), z.array(obj({ name: z.string(), on: z.boolean(), strength: z.number() }))).optional(),
  control: z.number().optional(),
  layout: z.enum(['single', 'grid', 'turntable']).optional(),
  forms: z.string().optional(),
  camera: z.unknown().optional(),
});

/** Sizes in metres and kilograms. */
const size = {
  tall: z.number().optional(),
  wide: z.number().optional(),
  kg: z.number().optional(),
};

/** One picture of a state. */
export const viewSchema = obj({
  id: idSchema,
  /** "All angles", "Face close-ups". Empty for a plain first picture. */
  n: z.string(),
  /** The file, inside the film's folder. */
  i: z.string(),
  /** Six views of the body, eight portraits, or one picture. */
  multi: z.enum(['body', 'face', '']).optional(),
  /** The user's words for what this view shows. */
  say: z.string().optional(),
  made: recipeSchema.optional(),
});

/** A former set of views and words of a state. */
export const versionSchema = obj({
  look: z.string().optional(),
  wear: z.string().optional(),
  views: z.array(viewSchema),
});

/** How an asset is at one time. look and size only when they differ from the asset. */
export const stateSchema = obj({
  ...size,
  id: idSchema,
  n: z.string(),
  /** Clothes of a character, light and weather of a place. */
  wear: z.string().optional(),
  note: z.string().optional(),
  look: z.string().optional(),
  /** The first one is the main view. */
  views: z.array(viewSchema),
  vers: z.array(versionSchema).optional(),
  /** The 3D scene read from the main view of a place. */
  room: z.looseObject({ i: z.string() }).optional(),
});

export const assetSchema = obj({
  ...size,
  id: idSchema,
  t: assetTypeSchema,
  /** Unique in the film. */
  n: z.string(),
  look: z.string().optional(),
  /** How to use it, for every frame. */
  how: z.string().optional(),
  /** Never empty. The first one is the default. */
  states: z.array(stateSchema).min(1),
});

/** The film, a scene or a frame uses a state of an asset. */
export const linkSchema = obj({
  a: idSchema,
  s: idSchema,
  /** How to use it here. */
  how: z.string().optional(),
});

/** One LoRA of a model: the file, on or off, how strong. The nodes read a list of these. */
export const loraSchema = obj({
  name: z.string(),
  on: z.boolean(),
  strength: z.number().min(STRENGTH.min).max(STRENGTH.max),
});
export type LoraSetting = z.infer<typeof loraSchema>;

/** The film, a scene and a frame all link to states. */
const holder = {
  links: z.array(linkSchema),
  /** Assets inherited from above that are left out here. */
  skip: z.array(idSchema).optional(),
  /** How to use an asset (by id) or another frame ("frame:4") here, when there is no own link to keep it. */
  how: z.record(z.string(), z.string()).optional(),
};

export const holderSchema = z.looseObject(holder);
/** The film's own settings beside its links. What makes its pictures is kept with it. */
export const filmSchema = z.looseObject({
  ...holder,
  /** ControlNet strength of the frame pictures. */
  control: z.number().min(STRENGTH.min).max(STRENGTH.max).optional(),
  /** Each picture model keeps its own list. */
  loras: z.record(z.string(), z.array(loraSchema)).optional(),
});

export const sceneSchema = z.looseObject({ ...holder, id: z.number() });
export const frameSchema = z.looseObject({
  ...holder,
  id: z.number(),
  /** The scene's id. */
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
