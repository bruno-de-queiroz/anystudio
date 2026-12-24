/* The shapes the clip texts read: format 2 (see model/) plus the fields of frames, scenes and the film that the
   clip code uses. Anything else in a project is left alone. */
import type { Asset, Frame, Holder, Id, Project, Scene } from '../../../model';

/** The quality of a clip: a draft is quick, a final one takes every step. */
export type Quality = 'Draft' | 'Final';

/** The notes of a role: art, photography or sound. Keys are the note names, such as "wardrobe". */
export type Role = 'art' | 'photo' | 'sound';
export type NoteMap = Partial<Record<string, string>>;

/** The camera of a frame, as the 3D view keeps it. ty, tx and tz are only set when the camera was moved. */
export interface Camera {
  yaw: number;
  pitch: number;
  dist: number;
  lens: number;
  ty?: number;
  tx?: number;
  tz?: number;
}

/** The last picture of a frame, with the seed and take that made it, so that the next clip can follow it. */
export interface EndPicture {
  i: string;
  seed?: number;
  pt?: number;
  raw?: string;
  to?: number;
}

/** The effect that leaves a frame and the text H3 is given for it. */
export interface Transition {
  text: string;
  len: number;
  k?: string;
}

/** Transitions by frame id. A frame with one is joined to the next, so both are in one clip. */
export type Trans = Record<number, Transition | undefined>;

/** A frame as the clip texts read it. */
export interface ClipFrame extends Frame {
  dur: number;
  cam: Camera;
  img?: string;
  end?: EndPicture;
  action?: string;
  says?: string;
  script?: string;
  d?: Partial<Record<Role | 'director', NoteMap>>;
  stage?: { n?: Id; who?: Record<Id, unknown> };
}

export interface ClipScene extends Scene {
  d?: Partial<Record<Role | 'director', NoteMap>>;
}

/** The film holder with the settings and the renders of the film. */
export interface ClipFilm extends Holder {
  /** A key of the FORMATS table in common.ts. */
  format: string;
  q: Quality;
  /** How many times each clip was made again, by key. */
  takes: Record<string, number>;
  /** The rendered file of each clip, by key. */
  renders: Record<string, string>;
  /** Files that were moved: the key uses the new name. */
  moved?: Record<string, string>;
  noFaces?: boolean;
  art?: NoteMap;
  photo?: NoteMap;
  sound?: NoteMap;
}

/** The project that the clip code reads. */
export interface ClipProject extends Project {
  film: ClipFilm;
  frames: ClipFrame[];
  scenes: ClipScene[];
  assets: Asset[];
  trans?: Trans;
}

/** A clip is a run of frames that H3 makes in one go. */
export type Clip = ClipFrame[];

/** Options that change what is sent: the quality, the flat form of the references, and the two flags the old code kept in globals. */
export interface Ctx {
  /** Real sizes of people and props go into the text. Off when the key is made. */
  sizes: boolean;
  /** The small draft size, used to find older keys. */
  small: boolean;
}

export const DEFAULT_CTX: Ctx = { sizes: true, small: false };

/** A keyframe: the picture that is pinned at a second of the clip. */
export interface Keyframe {
  image: string;
  at: number;
}

/** A reference picture, or a grid of them, numbered in the picture. */
export type Ref = string | { grid: string[] };

export interface VideoRef {
  file: string;
  seconds: number;
}

/** A finished preview that is laid into the clip at a second. */
export interface PinRef {
  file: string;
  at: number;
}

/** A face that is painted again from its picture, over the whole clip. */
export interface FaceRef {
  name: string;
  what: string;
  image: string;
}

/** The text and the references of a clip, as the clip is sent. */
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

/** The body of POST /anystudio/clip/{id}. */
export interface ClipRequest extends ClipSpec {
  seed: number;
  faces: FaceRef[];
}
