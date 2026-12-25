import type { Asset, Drawing, Frame, Holder, Id, Project, Scene } from '../../../model';

export type Quality = 'Draft' | 'Final';

export type Role = 'art' | 'photo' | 'sound';
export type NoteMap = Partial<Record<string, string>>;

export interface Camera {
  yaw: number;
  pitch: number;
  dist: number;
  lens: number;
  ty?: number;
  tx?: number;
  tz?: number;
}

export interface EndPicture {
  i: string;
  seed?: number;
  pt?: number;
  raw?: string;
  to?: number;
}

export interface Transition {
  text: string;
  len: number;
  k?: string;
}

export type Trans = Record<number, Transition | undefined>;

export interface ClipFrame extends Frame {
  dur: number;
  cam: Camera;
  img?: string;
  end?: EndPicture;
  action?: string;
  says?: string;
  dws?: Drawing[];
  script?: string;
  d?: Partial<Record<Role | 'director', NoteMap>>;
  stage?: { n?: Id; who?: Record<Id, unknown> };
}

export interface ClipScene extends Scene {
  d?: Partial<Record<Role | 'director', NoteMap>>;
}

export interface ClipFilm extends Holder {
  format: string;
  q: Quality;
  takes: Record<string, number>;
  renders: Record<string, string>;
  seed?: number;
  seeds?: Record<string, number>; // what each render was made with
  moved?: Record<string, string>;
  noFaces?: boolean;
  art?: NoteMap;
  photo?: NoteMap;
  sound?: NoteMap;
}

export interface ClipProject extends Project {
  film: ClipFilm;
  frames: ClipFrame[];
  scenes: ClipScene[];
  assets: Asset[];
  trans?: Trans;
}

export type Clip = ClipFrame[];

export interface Ctx {
  sizes: boolean;
  small: boolean;
}

export const DEFAULT_CTX: Ctx = { sizes: true, small: false };

export interface Keyframe {
  image: string;
  at: number;
}

export type Ref = string | { grid: string[] };

export interface VideoRef {
  file: string;
  seconds: number;
}

export interface PinRef {
  file: string;
  at: number;
}

export interface FaceRef {
  name: string;
  what: string;
  image: string;
}

export interface ClipSpec {
  prompt: string;
  keyframes: Keyframe[];
  refs: Ref[];
  sounds: string[];
  seconds: number;
  width: number;
  height: number;
  fast?: true;
  videos?: VideoRef[];
  pins?: PinRef[];
}

export interface ClipRequest extends ClipSpec {
  seed: number;
  faces: FaceRef[];
}
