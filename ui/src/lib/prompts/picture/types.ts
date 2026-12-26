export type Model = 'qwen' | 'klein' | 'pimage';
export type Layout = 'single' | 'grid' | 'turntable';
export type Lifelike = 'off' | 'people' | 'object' | 'place';
export type Wardrobe = 'picture' | 'words';
export type ImageRef = string | { grid: string[] };

export interface PictureRequest {
  model: Model;
  prompt: string;
  images: ImageRef[];
  width: number;
  height: number;
  seed: number;
  faces: FaceRef[];
  layout: Layout;
  lifelike: Lifelike;
  control: number;
  loras: LoraSetting[];
  drawn: boolean;
  drawn_pose: boolean;
  poses?: string;
  depth?: string;
  room?: string; // with depth: where {made} and {outside} are read from. Else it is the second picture
  first_words?: string; // with depth: said of the first picture alone, next to the prompt
  late_words?: string; // said of the others alone, once everything has its place
  place?: string;
  spots?: string;
  view?: string;
  soft?: boolean; // the greys of the spots say how long a part is kept
  people?: PersonRequest[]; // painted into the place one after the other
  front?: string; // things that are laid over the people
  front_spots?: string;
  front_words?: string;
}

export interface PersonRequest {
  look: string;
  lines: string;
  body?: string;
  at: [number, number, number, number];
  words: string;
  without?: string; // the words without the look on the face
  strength?: number;
}

export interface FaceRef {
  name: string;
  what: string;
  image: string;
}

export interface LoraSetting {
  name: string;
  on: boolean;
  strength: number;
}

export interface Camera {
  lens: number;
  dist?: number;
  yaw: number;
  pitch: number;
  ty?: number;
}

export interface LookWords {
  feature?: string;
  dressing?: string;
  wardrobe?: string;
  style?: string;
  palette?: string;
  world?: string;
}

export interface LightWords {
  light?: string;
  temp?: string;
}

export interface SourceView {
  i: string;
  n: string;
  multi?: 'body' | 'face' | '';
}

export interface PictureSource {
  id: string;
  t: string;
  n: string;
  i: string;
  vn: string;
  one: boolean;
  sheet: boolean;
  look: string;
  wear: string;
  how: string;
  mood?: string; // the look on the face in this frame
  strong?: number; // how strong that look is
  tall?: number;
  wide?: number;
  kg?: number;
  vs: SourceView[];
}

export interface LikeSource {
  id: number;
  number: number;
  img: string;
  how?: string;
}

export interface UsedPicture {
  i: string;
  n: string;
}

export interface BlockedFacts {
  figures: string[];
  otherBlocks: boolean;
}

export interface FrameInput {
  id: number;

  number: number;
  ask: string; // of old films: it only tells whether their pictures are up to date
  cam: Camera;
  aspect: number;
  art: LookWords;
  photo: LightWords;
  assets: PictureSource[];
  characters: string[];
  likes: LikeSource[];
  turns: Record<string, number>;
  blocked?: BlockedFacts;
  faces: PictureSource[];
  noFaces: boolean;
  model: Model;
}

export interface MakePicture {
  i: string;
  use: string;
  as?: 'look' | 'prop' | '';
}

export interface MakeInput {
  t: 'Character' | 'Prop' | 'Background';
  n: string;
  look: string;
  wear: string;
  how: string;
  cm: number;
  w: number;
  kg: number;
  forms?: string;
  say?: string;
  pm?: string;
  mp?: number;
  multi?: 'body' | 'face' | '';
  pics: MakePicture[];
  vn?: string;
  real?: boolean;
  remake?: boolean;
  wardrobe?: Wardrobe;
  view?: ViewOf;
}

export interface ViewOf {
  asset: string;
  t: 'Character' | 'Prop' | 'Background';
  look: string;
  wear: string;
  tall?: number;
  wide?: number;
  kg?: number;
  how?: string;
  id?: string;
  main?: string;
  one?: boolean;
}

/** A closed room from a camera: how far everything is, a draft of what is seen, and the good pictures that show it. */
export interface RoomSeen {
  round?: boolean; // no room: a place that goes on all around
  depth: string;
  draft: string;
  images: string[];
  photo?: string; // when none of the pictures shows this side
  windows?: boolean; // the camera sees one
  small?: { n: string; look?: string; at: number }[]; // what is seen of the props besides, mostly too small for its sheet
  props?: { i: string; n: string; at: number }[]; // what is seen from another side than in the pictures, as its sheet, and where it is from left to right, 0 to 1
}

export type RoomWords = Required<Pick<PictureRequest, 'prompt' | 'first_words' | 'late_words'>>;

/** What is said of a room besides: what it is made of, and what is new in a view of it */
export interface RoomMore {
  props?: RoomSeen['props'];
  small?: RoomSeen['small'];
  windows?: boolean;
  round?: boolean;
  said?: string;
  pics?: MakePicture[];
  wear?: string;
}
