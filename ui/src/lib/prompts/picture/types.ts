export type Model = 'qwen' | 'klein' | 'pimage' | 'h3image';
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
  room?: string; // with depth: where {inside}, {there} and {outside} are read from
  surfaces?: string; // the panorama of a place: what it is made of is read from it and the last picture, for {made} in the prompt
  late_words?: string; // with depth: what is said of the pictures. The prompt is said without them while everything finds its place
  place?: string;
  spots?: string;
  view?: string;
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
  ownPalette?: string; // said of this frame
  world?: string;
}

export interface LightWords {
  light?: string;
  temp?: string;
  own?: boolean; // said of this frame, not of its scene or the film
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
  place?: string; // its place without the people
  light?: string; // what only that frame says of its light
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
  standing: { id: string; n: string; how: string }[]; // the props of its scenario, which are in the picture of the place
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
  without?: string[]; // stands on it, and is a prop of its own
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

/** A prop that a camera sees. at: where, from left to right, 0 to 1. cut: the edge of the picture that cuts it off */
export interface PropSeen {
  n: string;
  look?: string;
  at: number;
  cut?: string;
}

/** A known place from a camera: how far everything is, what it is made of, and the good pictures that show it. Never what the panorama has there: it would be painted as it is. */
export interface RoomSeen {
  round?: boolean; // no room: a place that goes on all around
  depth: string;
  look: string; // what the panorama has there, which only the words are read from
  wall?: string; // of a room, straight from the front
  floor?: string; // when the camera sees it: straight from above, with what is far from the camera on top
  images: string[];
  photo?: string; // of a round place, when none of the pictures shows this side
  horizon?: number; // where it is then, 0 on top to 1
  windows?: string[]; // the camera sees one, and the edges of the picture where it goes on
  small?: PropSeen[]; // what is seen of the props besides, mostly too small for its sheet
  props?: (PropSeen & { i: string })[]; // what is seen from another side than in the pictures, as its sheet
}

export type RoomWords = Required<Pick<PictureRequest, 'prompt' | 'late_words'>>;

/** What is said of a room besides: what it is made of, and what is new in a view of it */
export interface RoomMore {
  props?: RoomSeen['props'];
  small?: RoomSeen['small'];
  windows?: string[];
  round?: boolean;
  horizon?: number;
  wall?: boolean; // it is among the pictures
  floor?: boolean;
  behind?: boolean; // only the photo of another side is
  said?: string;
  pics?: MakePicture[];
  wear?: string;
}
