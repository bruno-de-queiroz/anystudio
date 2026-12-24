/* The scene of the 3D stage as plain data: the place, the camera, who stands in it. No drawing here */
import type { Camera, Figure, Vec3 } from '../poses';
import type { Size } from '../shared';

export type { Camera, Figure, Size, Vec3 };

/** The box and blocks of a room, in centimetres. a: how far it is turned, in degrees. */
export interface RoomBoxGeo {
  a?: number;
  x: [number, number];
  z: [number, number];
  h: number;
  c?: string[]; // mean colours of floor, walls and ceiling, without '#'
  open?: boolean; // no walls, only the floor
}

export type BlockKind = 'furniture' | 'window' | 'door' | 'bar';
/** kind, x0, x1, y0, y1, z0, z1 in centimetres. */
export type RoomBlock = [BlockKind, number, number, number, number, number, number];

export interface Tone {
  floor: string;
  top: string;
  walls: string[];
}

export interface PlainGeo {
  box?: RoomBoxGeo;
  blocks?: RoomBlock[];
  tone?: Tone;
}

/** What was read from the picture of a place, besides the fine shape. */
export interface PlaceGeo extends PlainGeo {
  w: number; // the points are a grid of (w + 1) x (h + 1), in centimetres
  h: number;
  p: (number[] | null)[];
}

/** A background with its 3D shape. */
export interface ScenePlace {
  id: string; // the file of the picture: it names the place in a plate key
  url: string; // the picture
  shapeUrl: string; // the fine surface, as made by the server
  cam: Camera; // the camera of the picture itself
  geo: PlaceGeo;
}

/** A figure with the marks of who set it: the user (hand), a pose by hand (ph), the vision model (said). */
export interface StageFigure extends Figure {
  hand?: number;
  said?: number;
  ph?: number;
  away?: number;
}

export type Who = Record<string, StageFigure>;

export interface PropViews {
  above?: string;
  back?: string;
  side?: string;
}

/** Somebody or something that can stand in the place. The order of the cast sets the colour of each figure. */
export interface Stander {
  name: string;
  /** What the name tag says, when the name is an id. */
  label?: string;
  kind: 'Character' | 'Prop';
  picture?: string; // url: the cut-outs of a prop are made from it
  sheet?: boolean; // the picture is a prop sheet with several sides
  views?: PropViews; // urls of single views of a prop
}

export interface StageScene {
  place: ScenePlace | null; // null: a plain room
  camera: Camera;
  format: Size; // the film picture: the view has its aspect
  cast: Stander[];
  who: Who;
  /** A character who is being made: a plain studio with one person, who is the only one. */
  studio?: boolean;
  /** Plain room without a shape: what is known of it (read from the frame's own picture). */
  geo?: PlainGeo;
  /** Plain room with no geo: the standard set of walls instead of an open floor. */
  standardSet?: boolean;
}

export interface Layers {
  texture: boolean; // off: the bare shapes, like clay
  controlNet: boolean; // the pose lines over the view
}
