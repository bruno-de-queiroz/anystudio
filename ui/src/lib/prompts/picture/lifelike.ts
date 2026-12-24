import { isMain } from '../shared';
import type { ModelInfo } from './models';
import type { Lifelike, MakeInput, Model } from './types';

const KINDS: Record<MakeInput['t'], Lifelike> = { Character: 'people', Prop: 'object', Background: 'place' };

const DRAWN = /draw|paint|anim|cartoon|comic|illustrat|water ?colou?r|sketch|manga|graphic novel|pixel|clay|puppet|storybook|cel[- ]shad|low[- ]poly|stop[- ]motion|\b(ink|2d|3d|cgi|oil|vector)\b/i;

export const isDrawn = (style: string | undefined, hasStyleAsset: boolean | undefined): boolean => DRAWN.test(style || '') || !!hasStyleAsset;

const ALIVE =
  'natural skin with visible, uneven pores and slightly uneven colour, a few messy strands and flyaway hairs, some small moles, one faint small scar, a face that is not perfectly symmetric, lint and creases in the clothes';
const MARKS = 'a few messy strands and flyaway hairs, slightly uneven skin colour, some small moles or freckles, one small old scar, a face that is not perfectly symmetric, and creases in the clothes';
const RAGS = /\b(worn|weathered|ragged|rags|torn|shabby|scruffy|dirty|homeless|battered|threadbare|patched|stained|muddy)\b|\bold(?! (man|woman|boy|girl|lady|person|toddler|child))\b/i;
const STYLED = 'all of it rendered only in the art style of the picture, with its own kind of lines, shapes, colours and shading. Not a photograph';

const ageSay = (c: MakeInput) => `exactly as old as ${isMain(c.pics) ? 'in <image1>, with no more lines, wrinkles or grey hair than there' : 'described, and looking young for that age'}`;

const rags = (c: MakeInput) =>
  c.t === 'Character' && (RAGS.test(c.wear || '') || /\b(weathered|ragged|shabby|scruffy|homeless)\b/i.test(c.look || ''))
    ? ', with stains, loose threads and a small mended tear, because they are old'
    : '';

function livedAsk(c: MakeInput, drawn: boolean): string {
  if (drawn) return `The person looks like somebody real, ${ageSay(c)}: ${MARKS}${rags(c)}, ${STYLED}. Every mark stays at the same place in all views.`;
  const skin = isMain(c.pics) ? ALIVE : ALIVE.replace('natural skin with visible, uneven pores and slightly uneven colour', 'natural skin texture');
  return `This is an unretouched photograph of somebody real, ${ageSay(c)}: ${skin}${rags(c)}. Every mark stays at the same place in all views. No smoothing, no beauty filter, no 3D render.`;
}

export interface Lively {
  words: string;
  after: Lifelike;
}

export function lively(c: MakeInput, model: Model, models: ModelInfo[] | undefined, drawn: boolean): Lively {
  const on = c.t === 'Background' ? c.real === true : (c.real ?? true);
  if (!on) return { words: '', after: 'off' };
  const qwen = models ? models.some((m) => m.id === 'qwen') : true;
  if (qwen && (c.t !== 'Character' || model !== 'qwen')) return { words: '', after: KINDS[c.t] };
  return { words: c.t === 'Background' ? '' : livedAsk(c, drawn), after: 'off' };
}
