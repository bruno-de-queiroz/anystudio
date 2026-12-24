export interface PlacedPlan {
  readonly i: string;
  readonly x: number;
  readonly y: number;
  readonly w: number;
  readonly a: number;
  readonly r: number;
}

export type Joints = readonly (readonly number[])[];

export interface CameraPose {
  readonly yaw: number;
  readonly dist: number;
  readonly pitch: number;
  readonly ty?: number | null;
}

export interface PlanScene {
  readonly id: number;
  readonly plan?: PlacedPlan;
  readonly d: { readonly art?: { readonly set?: string } };
}

export interface PlanAsset {
  readonly n: string;
  readonly d3?: unknown;
}
