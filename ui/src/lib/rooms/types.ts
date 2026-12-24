export interface RoomPlan {
  readonly width: number;
  readonly height: number;
  readonly grey: Uint8Array;
  readonly labels: Uint8Array;
  readonly metresPerPixel: number;
  readonly left: number;
  readonly right: number;
  readonly wallsFound: boolean;
}

export interface RoomCamera {
  readonly x: number;
  readonly y: number;
  readonly a: number;
  readonly mm: number;
}

export type RoomBox = readonly [number, number, number, number, number];

export interface BoxSeen {
  readonly share: number;
  readonly x: number;
}
