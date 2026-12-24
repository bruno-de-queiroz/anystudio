/** A floor plan read from a picture. */
export interface RoomPlan {
  readonly width: number;
  readonly height: number;
  /** Grey level of every pixel; notes and paper are 255. */
  readonly grey: Uint8Array;
  /** What each pixel is: 0 open floor, or WALL, GLASS, DOOR. */
  readonly labels: Uint8Array;
  /** Pixels per metre. */
  readonly metresPerPixel: number;
  /** First and last column of the building. */
  readonly left: number;
  readonly right: number;
  /** True when the outer walls are thick enough to trust the scale. */
  readonly wallsFound: boolean;
}

/** A camera: x and y in plan pixels, a the direction in degrees (0 to the right, 90 down the page), mm the lens. */
export interface RoomCamera {
  readonly x: number;
  readonly y: number;
  readonly a: number;
  readonly mm: number;
}

/** A box in the room, [x0, y0, x1, y1] in plan pixels and its height in metres. */
export type RoomBox = readonly [number, number, number, number, number];

/** How much of the picture one box fills (share) and where its middle is (x: 0 at the left, 1 at the right). */
export interface BoxSeen {
  readonly share: number;
  readonly x: number;
}
