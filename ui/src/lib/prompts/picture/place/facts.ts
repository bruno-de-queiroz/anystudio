/*
 * What the 3D stage measures about a frame in a real place. The texts never look at geometry: they
 * only read this. Shares are parts of the picture's width (x) or height (y), 0 at the left or top;
 * lengths are metres. All of it is for the frame's camera and the format of the film.
 */
import type { SkeletonFigure } from '../../../poses/skeleton';

/** A person who is seen. Somebody covered by a nearer one, or outside the picture, is left out. */
export interface PersonFacts {
  /** Asset id. */
  id: string;
  heightM: number;
  /** Middle of the body's outline. People are told from left to right by this. */
  centreX: number;
  /** Mean depth of the body from the camera. */
  depthM: number;
  /** Where the person stands on the floor: x and z. */
  floor: [number, number];
  /** Depth from the camera of the point half a metre above where the person stands. */
  standDepthM: number;
  /** How far the body is turned from the camera: 0 faces it, 180 is the back. */
  turnDeg: number;
  /** The side of the picture the person is turned to. */
  looks: 'left' | 'right';
  /** A leg or an arm is up, so a dress or a skirt would lift. */
  liftsClothes: boolean;
  /** What the place has in front: nothing, the legs, or the legs and the hips. */
  hidden: 'none' | 'legs' | 'hips';
  /** The feet are on the floor and seen. */
  onFloor: boolean;
  /** Over the joints that are in front of the camera and not hidden: mean x, highest and lowest y. */
  seen: { middleX: number; topY: number; bottomY: number };
  /** Leftmost and rightmost joint in front of the camera, hidden or not. */
  span: [number, number];
  /** The pose in words, with the sides as the picture shows them ("stands, with ... raised"). May be empty. */
  pose: string;
  head: {
    /** How far the head is turned on the neck, to the person's left. */
    neckDeg: number;
    /** Where the head looks, seen from the camera: 0 at it, positive to the picture's left. */
    awayDeg: number;
    /** How high the chin is: 45 looks straight ahead. */
    elevationDeg: number;
  };
}

/** A prop that stands in the view. */
export interface ThingFacts {
  id: string;
  heightM: number;
  /** Middle of its outline. */
  centreX: number;
  centreY: number;
  /** Too small in the picture to be described as standing somewhere. */
  tiny: boolean;
  /** Asset id of the person whose hand is within 30 cm of it. */
  heldBy?: string;
}

export interface SceneFacts {
  /** The picture of the place from this camera: the background itself, or the finished plate, or '@plate'. */
  place: string;
  /** People and things are listed from far to near. */
  people: PersonFacts[];
  things: ThingFacts[];
  /** What is around each person (by asset id), when the vision model has named it for these positions. */
  around?: Record<string, string>;
  /** The skeleton of each person, which MiniMax H3 gets instead of a drawn picture. */
  joints: SkeletonFigure[];
}
