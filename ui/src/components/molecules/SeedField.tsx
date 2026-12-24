import { useState } from 'react';
import { IconButton, Input, type DataProps } from '../atoms';

export const isSeed = (n: number) => Number.isInteger(n) && n >= 0 && n <= 999999;

export interface SeedFieldProps extends DataProps {
  value: number;
  onChange: (seed: number) => void;
  onRoll: () => void;
  /** What the seed does here; follows "Seed. " in the tooltip. */
  tip: string;
}

/** The number that paints a picture, and a button that rolls a new one. */
export function SeedField({ value, onChange, onRoll, tip, ...rest }: SeedFieldProps) {
  const [typed, setTyped] = useState<string | null>(null);
  // taken when the field is left or Enter is pressed; anything that is no seed is dropped
  const take = () => {
    if (typed === null) return;
    const n = Math.round(Number(typed));
    if (typed !== '' && isSeed(n) && n !== value) onChange(n);
    setTyped(null);
  };
  return (
    <span className="tw:flex tw:flex-none tw:items-center tw:gap-6 tw:text-sm tw:text-dim">
      <label title={`Seed. ${tip}`}>
        <Input
          type="number"
          aria-label="Seed"
          min={0}
          max={999999}
          step={1}
          value={typed ?? value}
          onChange={(e) => setTyped(e.target.value)}
          onBlur={take}
          onKeyDown={(e) => e.key === 'Enter' && take()}
          className="tw:w-98! tw:text-dim!"
          {...rest}
        />
      </label>
      <IconButton
        icon="dice"
        label="New seed"
        onClick={() => {
          setTyped(null);
          onRoll();
        }}
      />
    </span>
  );
}
