/** What the interface says about each type of asset, the same texts as in app.js. */
import type { AssetType, State, View, Asset } from './types';

export const ASSET_TYPES: AssetType[] = ['Character', 'Background', 'Prop', 'Style', 'Light', 'Sound', 'Map', 'Other'];

export const CATEGORY: Record<AssetType, string> = {
  Character: 'Characters',
  Background: 'Backgrounds',
  Prop: 'Props',
  Style: 'Styles',
  Light: 'Light',
  Sound: 'Sounds',
  Map: 'Maps',
  Other: 'Other',
};

/** The types a picture model can make; the others only have an upload. */
export type MadeType = 'Character' | 'Prop' | 'Background';

export interface TypeTexts {
  noun: string;
  go: string;
  again: string;
  busy: string;
  hint?: string;
  /** What a state can change in words: clothes, or light and weather. A prop has none. */
  wear?: string;
  description: string;
  shows: string;
  use: string;
  /** Chips for what a further view shows: name, words, multi. */
  views: [string, string, View['multi']?][];
}

const side = 'Seen exactly from its side, turned by 90 degrees';

export const MADE: Record<MadeType, TypeTexts> = {
  Character: {
    noun: 'character',
    go: 'Make character sheet',
    again: 'Make the sheet again',
    busy: 'Making the character sheet',
    wear: 'Wardrobe',
    description: 'Face, hair and body',
    shows: 'The whole body from the front, the side and the back',
    use: 'How to use it: only the jacket',
    views: [
      ['The face', 'A close portrait of the face, looking at the camera'],
      ['The back', 'The whole body seen from behind'],
      ['The side', 'The whole body seen from the side'],
      ['Sitting', 'Sitting on a plain stool, the whole body is seen'],
      ['Face close-ups', 'Eight portraits of the face, from all sides', 'face'],
      ['All angles', 'Six views of the whole body, turning step by step', 'body'],
    ],
  },
  Prop: {
    noun: 'prop',
    go: 'Make prop sheet',
    again: 'Make the sheet again',
    busy: 'Making the prop sheet',
    hint: 'From four sides, and in its other forms.',
    description: 'Shape, material, colour, age and details',
    shows: 'Four sides, and other forms below',
    use: 'How to use it: only the handle',
    views: [
      ['From the side', side],
      ['From the back', 'Seen from behind, turned by 180 degrees, so that the side that was hidden is seen'],
      ['From above', 'Seen straight from above, looking down on it'],
    ],
  },
  Background: {
    noun: 'background',
    go: 'Make background',
    again: 'Make it again',
    busy: 'Making the background',
    hint: 'The empty place, in the format of the film.',
    wear: 'Time of day, weather and light',
    description: 'The place, its walls or landscape, and what stands in it',
    shows: 'The whole place',
    use: 'How to use it: only the boat',
    views: [
      ['The other way', 'Seen from the opposite end of the place, looking back'],
      ['From above', 'Seen from high up in a corner, looking down'],
      ['A detail', 'A close look at one corner of the place'],
    ],
  },
};

export const madeType = (t: AssetType): MadeType | undefined => (t in MADE ? (t as MadeType) : undefined);

/** Sizes of the form: centimetres and kilograms. */
export const DIMENSIONS: Partial<Record<AssetType, ('cm' | 'w' | 'kg')[]>> = {
  Character: ['cm', 'kg'],
  Prop: ['cm', 'w', 'kg'],
};

/** A state holds at most this many views. */
export const MAX_VIEWS = 4;
export const MAX_REFERENCES = 6;

export const isPropSheet = (t: AssetType, v: View | undefined) =>
  t === 'Prop' && !!(v?.made as { sheet?: unknown } | undefined)?.sheet;

/** What a view is called when it has no name. */
export function viewName(asset: Pick<Asset, 't'>, state: Pick<State, 'views'>, index: number): string {
  const v = state.views[index];
  if (v?.n) return v.n;
  if (index) return `View ${index + 1}`;
  if (asset.t === 'Character') return v?.multi === '' ? 'The picture' : 'Character sheet';
  return isPropSheet(asset.t, v) ? 'Prop sheet' : 'The picture';
}
