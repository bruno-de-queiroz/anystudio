import type { SkeletonFigure } from '../../../poses/skeleton';

export interface PersonFacts {
  id: string;
  centreX: number;
  turnDeg: number;
  looks: 'left' | 'right';
  face: boolean; // it is seen, not hidden by a hand or turned away
  tall: number; // standing, as a share of the height of the picture
  child: boolean;
  liftsClothes: boolean;
}

export interface ThingFacts {
  id: string;
  tiny: boolean;
}

export interface SceneFacts {
  place: string;
  people: PersonFacts[];
  things: ThingFacts[];
  joints: SkeletonFigure[];
}
