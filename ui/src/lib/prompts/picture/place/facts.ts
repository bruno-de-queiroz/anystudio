import type { SkeletonFigure } from '../../../poses/skeleton';

export interface PersonFacts {
  id: string;
  centreX: number;
  turnDeg: number;
  looks: 'left' | 'right';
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
