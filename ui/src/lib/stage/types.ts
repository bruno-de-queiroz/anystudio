import type { Camera, Figure, Vec3 } from '../poses';
import type { Size } from '../shared';
import type { Solid } from './solid';

export type { Camera, Figure, Size, Vec3 };

export interface RoomBoxGeo {
  a?: number;
  x: [number, number];
  z: [number, number];
  h: number;
  c?: string[]; // mean colours of floor, walls and ceiling, without '#'
  open?: boolean; // no walls, only the floor
  ball?: { x: number; z: number; r: number }; // round instead: half a ball on the floor. The box is kept for when it is one again
  own?: boolean; // its size was given by hand
  loop?: [x: number, z: number][]; // any number of walls instead of four: its corners in the box, as somebody inside sees the walls from left to right. Empty: they have to be found in its pictures
}

export interface RoomSize {
  shape: 'box' | 'ball';
  wide: number; // metres, as its camera sees it
  deep: number;
  high: number;
  radius: number;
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

/** A prop that belongs to a place. Its sheet shows all its sides. */
export interface RoomProp {
  id: string; // the file of its sheet
  asset: string;
  url: string;
  name: string;
  look?: string;
  x: number;
  y?: number;
  z: number;
  t: number;
  h: number;
  was?: [x: number, z: number, t: number]; // where the photo of the place shows it
  solid?: Solid; // measured on its sheet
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
  props?: RoomProp[];
  apart?: string[]; // the props that neither the picture nor the panorama shows: they stand in the empty room
  guess?: RoomBoxGeo; // the box as the photo alone gave it, where a view showed another one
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
  was?: [x: number, z: number, t: number]; // a prop: where the photo of its place shows it
  pin?: 1; // a prop that stands in the place, and only this frame has it here
  s?: string; // the state that it has in this frame
  form?: { i: string; wide: number; deep: number }; // a prop: how wide and deep the photo of its place shows it, for its height. i: the sheet that was measured with it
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
export interface StageScene {
  place: ScenePlace | null; // null: a plain room
  camera: Camera;
  format: Size; // the film picture: the view has its aspect
  cast: Stander[];
  who: Who;
  studio?: boolean;
  fixed?: boolean; // only its camera moves
  inside?: boolean; // dragging turns the camera on its spot in the room, not around the room
  geo?: PlainGeo;
  standardSet?: boolean;
}

export interface Layers {
  texture: boolean; // off: the bare shapes, like clay
  controlNet: boolean; // the pose lines over the view
  sizes?: boolean; // how high people and things are, in metres
}
