/** A floor plan picture laid on the map: its centre x and y, width w in metres, a = height / width, r in degrees. */
export interface PlacedPlan {
  readonly i: string;
  readonly x: number;
  readonly y: number;
  readonly w: number;
  readonly a: number;
  readonly r: number;
}

/** Joints of one figure, each as [x, y, z]. */
export type Joints = readonly (readonly number[])[];

/** Where a camera is: yaw and pitch in degrees, dist from the middle, ty optional. */
export interface CameraPose {
  readonly yaw: number;
  readonly dist: number;
  readonly pitch: number;
  readonly ty?: number | null;
}

/** The parts of a scene that the plan needs: its id, its plan, and the set it is in. */
export interface PlanScene {
  readonly id: number;
  readonly plan?: PlacedPlan;
  readonly d: { readonly art?: { readonly set?: string } };
}

/** The parts of an asset that the plan needs: its name, and whether it has a 3D set. */
export interface PlanAsset {
  readonly n: string;
  readonly d3?: unknown;
}
