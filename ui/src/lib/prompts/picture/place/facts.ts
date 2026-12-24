import type { SkeletonFigure } from '../../../poses/skeleton';

export interface PersonFacts {
  id: string;
  heightM: number;
  centreX: number;
  depthM: number;
  floor: [number, number];
  standDepthM: number;
  turnDeg: number;
  looks: 'left' | 'right';
  liftsClothes: boolean;
  hidden: 'none' | 'legs' | 'hips';
  onFloor: boolean;
  seen: { middleX: number; topY: number; bottomY: number };
  span: [number, number];
  pose: string;
  head: {
    neckDeg: number;
    awayDeg: number;
    elevationDeg: number;
  };
}

export interface ThingFacts {
  id: string;
  heightM: number;
  centreX: number;
  centreY: number;
  tiny: boolean;
  heldBy?: string;
}

export interface SceneFacts {
  place: string;
  people: PersonFacts[];
  things: ThingFacts[];
  around?: Record<string, string>;
  joints: SkeletonFigure[];
}
