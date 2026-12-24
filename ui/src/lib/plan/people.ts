import type { Point } from '../rooms/geometry';
import { LABEL_REACH_M, LABEL_ROW_M, PERSON_JOINTS, SAME_PERSON_M } from './constants';
import type { Joints } from './types';

/* People on the map: where each one stands, and which frames they are in. */

export interface PlacedPerson {
  readonly name: string;
  readonly at: Point;
}

/** One frame on the map: its number (0 when it is not in the film), its camera, its aim and its people. */
export interface PlacedFrame {
  readonly number: number;
  readonly camera: Point;
  readonly aim: Point;
  readonly people: readonly PlacedPerson[];
}

/** A dot on the map for a person who stands in one or more frames. */
export interface MapPerson extends PlacedPerson {
  readonly frames: readonly number[];
  readonly label: string;
}

/** Where a figure stands: the middle of its two joints, in metres (x and z). */
export function personSpot(joints: Joints): Point {
  const [a, b] = PERSON_JOINTS;
  return [(joints[a][0] + joints[b][0]) / 2, (joints[a][2] + joints[b][2]) / 2];
}

interface Group {
  readonly name: string;
  readonly at: Point;
  readonly frames: number[];
}

/** The label of a person: the name, and the frame numbers when the name shows more than once. */
function labelOf(group: Group, groups: readonly Group[]): string {
  const sameName = groups.filter((other) => other.name === group.name).length;
  if (group.name && sameName > 1 && group.frames.length) {
    return `${group.name} ${group.frames.join(', ')}`;
  }
  return group.name;
}

/** One dot per person who stays in place, and one for each other place where a frame has them. */
export function groupPeople(frames: readonly PlacedFrame[]): MapPerson[] {
  const groups: Group[] = [];
  for (const frame of frames) {
    for (const person of frame.people) {
      const same = groups.find(
        (group) =>
          group.name === person.name &&
          Math.hypot(group.at[0] - person.at[0], group.at[1] - person.at[1]) < SAME_PERSON_M,
      );
      if (same) {
        if (frame.number) same.frames.push(frame.number);
      } else {
        groups.push({ name: person.name, at: person.at, frames: frame.number ? [frame.number] : [] });
      }
    }
  }
  return groups.map((group) => ({ ...group, label: labelOf(group, groups) }));
}

/** Is the label of this person put on the left? Yes when another person stands just to its right. */
export function isLabelOnLeft(people: readonly MapPerson[], index: number): boolean {
  const me = people[index];
  return people.some(
    (other, i) =>
      i !== index &&
      other.at[0] >= me.at[0] &&
      other.at[0] - me.at[0] < LABEL_REACH_M &&
      Math.abs(other.at[1] - me.at[1]) < LABEL_ROW_M,
  );
}
