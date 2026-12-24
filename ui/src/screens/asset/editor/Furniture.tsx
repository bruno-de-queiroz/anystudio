import { memo, useState } from 'react';
import { IconButton, Input } from '../../../components';
import type { Furniture as Piece } from '../../../lib/rooms';

interface Props {
  index: number;
  piece: Piece;
  onChange: (index: number, piece: Piece) => void;
  onRemove: (index: number) => void;
}

export const Furniture = memo(({ index, piece, onChange, onRemove }: Props) => {
  const [typed, setTyped] = useState<string | null>(null);
  return (
    <div className="tw:flex tw:items-center tw:gap-8 tw:text-sm">
      <b className="tw:w-16">{index + 1}</b>
      <Input
        small
        className="tw:min-w-0 tw:flex-1"
        value={piece.n}
        maxLength={60}
        placeholder="Name it: kitchen island"
        aria-label={`Name of piece ${index + 1}`}
        onChange={(e) => onChange(index, { ...piece, n: e.target.value })}
        data-rb={index}
      />
      <Input
        small
        type="number"
        className="tw:w-76! tw:flex-none"
        min={0.2}
        max={2.5}
        step={0.05}
        value={typed ?? piece.h}
        aria-label={`Height of piece ${index + 1} in metres`}
        onChange={(e) => {
          setTyped(e.target.value);
          onChange(index, { ...piece, h: Math.max(0.2, Math.min(2.5, Number(e.target.value) || 0.9)) });
        }}
        onBlur={() => setTyped(null)}
        data-rh={index}
      />
      <span className="tw:text-dim">m high</span>
      <IconButton icon="x" label={`Remove piece ${index + 1}`} onClick={() => onRemove(index)} data-a="roomOut" data-n={index} />
    </div>
  );
});
