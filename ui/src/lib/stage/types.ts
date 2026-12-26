import type { Camera, Figure, Vec3 } from '../poses';
import type { Size } from '../shared';

export type { Camera, Figure, Size, Vec3 };

export interface RoomBoxGeo {
  a?: number;
  x: [number, number];
  z: [number, number];
  h: number;
  c?: string[]; // mean colours of floor, walls and ceiling, without '#'
  open?: boolean; // no walls, only the floor
}

export type BlockKind = 'furniture' | 'window' | 'door' | 'bar';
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

export interface PlaceGeo extends PlainGeo {
  w: number; // the points are a grid of (w + 1) x (h + 1), in centimetres
  h: number;
  p: (number[] | null)[];
  sizes?: [name: string, x: number, z: number, height: number][]; // things with a known height, as they were measured, in metres
}

export interface ScenePlace {
  id: string; // the file of the picture: it names the place in a plate key
  url: string; // the picture
  shapeUrl: string; // the fine surface, as made by the server
  sharp?: string; // the file that url shows, when it is not the picture itself
  pano?: string; // the file of the whole room, all around the eye of the picture
  panoUrl?: string;
  cam: Camera; // the camera of the picture itself
  geo: PlaceGeo;
  views?: PlacedView[];
  guess?: RoomBoxGeo; // the box as the photo alone gave it, where a view showed another one
  painted?: PlacedView['walls']; // where a panorama that was just painted has its walls
}

/* a view that was made of the place, and its own surface */
export interface PlacedView {
  url: string;
  shapeUrl: string;
  cam: Camera;
  walls: (number | null)[]; // where it shows the walls: x and z in the box of the room
}

export interface StageFigure extends Figure {
  hand?: number;
  ph?: number;
  away?: number;
}

export type Who = Record<string, StageFigure>;

export interface PropViews {
  above?: string;
  back?: string;
  side?: string;
}

export interface Stander {
  name: string;
  label?: string;
  kind: 'Character' | 'Prop';
  picture?: string; // url: the cut-outs of a prop are made from it
  body?: string; // url: the character's own mannequin
  sheet?: boolean; // the picture is a prop sheet with several sides
  views?: PropViews; // urls of single views of a prop
}

/** A picture on the walls of a closed room, where its camera saw them. */
export interface LaidPicture {
  url: string;
  cam: Camera;
}

export interface StageScene {
  place: ScenePlace | null; // null: a plain room
  camera: Camera;
  format: Size; // the film picture: the view has its aspect
  cast: Stander[];
  who: Who;
  studio?: boolean;
  laid?: LaidPicture;
  inside?: boolean; // dragging turns the camera on its spot in the room, not around the room
  geo?: PlainGeo;
  standardSet?: boolean;
}

export interface Layers {
  texture: boolean; // off: the bare shapes, like clay
  controlNet: boolean; // the pose lines over the view
  sizes?: boolean; // how high people and things are, in metres
}
