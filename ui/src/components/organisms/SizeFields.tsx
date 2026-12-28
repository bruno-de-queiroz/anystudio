import { useState } from 'react';
import type { RoomSize } from '../../lib/stage';
import { NumberField, Segmented } from '../molecules';

export interface SizeFieldsProps {
  size: RoomSize;
  busy?: boolean;
  onSize: (size: RoomSize) => void;
}

const SHAPES = [
  { id: 'box', label: 'Box', title: 'A room with four walls and a ceiling' },
  { id: 'loop', label: 'Any walls', title: 'A room with more than four walls, like an L or a T, or with a slanted one. Give the longest width and depth: its corners are found in its pictures' },
  { id: 'ball', label: 'Sphere', title: 'A place outdoors, or a round one: the ground, and what is all around' },
];
const BOX = [
  ['wide', 'Width'],
  ['deep', 'Depth'],
  ['high', 'Height'],
] as const;
const BALL = [['radius', 'Radius']] as const;

/** The shape and the size of a scenario. What is typed counts when the fields are left, or with Enter. */
export function SizeFields({ size, busy, onSize }: SizeFieldsProps) {
  const [typed, setTyped] = useState<Partial<RoomSize>>({});
  const next = { ...size, ...typed };
  const done = () => {
    setTyped({});
    if (JSON.stringify(next) !== JSON.stringify(size)) onSize(next);
  };
  return (
    <form
      className="tw:mt-10 tw:flex tw:flex-wrap tw:items-center tw:justify-center tw:gap-16"
      aria-label="Size of the place"
      data-size=""
      noValidate // a measured size is no whole step
      onSubmit={(e) => {
        e.preventDefault();
        e.stopPropagation();
        done();
      }}
      onBlur={(e) => !e.currentTarget.contains(e.relatedTarget) && done()}
    >
      <Segmented label="Shape" look="tools" segments={SHAPES} value={size.shape} disabled={busy} onChange={(id) => id !== size.shape && onSize({ ...next, shape: id as RoomSize['shape'] })} />
      {(size.shape === 'ball' ? BALL : BOX).map(([key, label]) => (
        <NumberField key={key} inline label={label} unit="m" min={1} max={500} step={0.1} disabled={busy} value={Number(next[key].toFixed(2))} onChange={(m) => setTyped(({ [key]: _, ...rest }) => (m ? { ...rest, [key]: m } : rest))} data-sz={key} />
      ))}
      <button type="submit" hidden />
    </form>
  );
}
