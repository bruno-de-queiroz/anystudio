export interface PersonFacts {
  id: string;
  turnDeg: number;
  looks: 'left' | 'right';
  at: [x: number, y: number, width: number, height: number]; // the part of the picture around them
  cut: '' | 'legs' | 'chest'; // where the lower edge of the picture cuts them off
  child: boolean;
  liftsClothes: boolean;
  pose: string; // in words, empty when only the head and shoulders are seen
}

export interface ThingFacts {
  id: string;
  tiny: boolean;
  front?: boolean; // it covers a part of a person
  held?: { by: string; hand: 'right hand' | 'left hand' | 'hands' };
}

export interface SceneFacts {
  place: string;
  people: PersonFacts[]; // far to near
  things: ThingFacts[];
  around?: 'room' | 'open'; // its panorama is all of the place
  surfaces?: string[]; // as far as they are seen
  window?: boolean; // one is seen
  furnished?: boolean; // its things are part of its panorama, nobody has taken them out as props
  props?: string[]; // what stands in it and is seen, by name, the largest first
}
