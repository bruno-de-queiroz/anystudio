export interface PersonFacts {
  id: string;
  turnDeg: number;
  looks: 'left' | 'right';
  at: [x: number, y: number, width: number, height: number]; // the part of the picture around them
  cut: '' | 'legs' | 'chest'; // where the lower edge of the picture cuts them off
  child: boolean;
  liftsClothes: boolean;
}

export interface ThingFacts {
  id: string;
  tiny: boolean;
  front?: boolean; // it covers a part of a person
  held?: boolean;
}

export interface SceneFacts {
  place: string;
  people: PersonFacts[]; // far to near
  things: ThingFacts[];
}
