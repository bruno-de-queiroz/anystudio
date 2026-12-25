import { useState } from 'react';
import { IconButton, Input, type DataProps } from '../atoms';
import { isSeed, MAX_SEED } from '../../model/seed';

export interface SeedFieldProps extends DataProps {
  value: number;
  onChange: (seed: number) => void;
  random: boolean;
  onRandom: (random: boolean) => void;
  tip: string;
}

export function SeedField({ value, onChange, random, onRandom, tip, ...rest }: SeedFieldProps) {
  const [typed, setTyped] = useState<string | null>(null);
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
          max={MAX_SEED}
          step={1}
          value={typed ?? value}
          disabled={random}
          onChange={(e) => setTyped(e.target.value)}
          onBlur={take}
          onKeyDown={(e) => e.key === 'Enter' && take()}
          className="tw:w-98! tw:text-dim!"
          {...rest}
        />
      </label>
      <IconButton
        icon="dice"
        label="Random seed"
        tip={random ? 'Every picture gets a new number. Switch it off to keep the last one.' : 'The number stays. Switch it on to get a new one every time.'}
        aria-pressed={random}
        className="tw:aria-pressed:bg-acc tw:aria-pressed:text-on"
        onClick={() => onRandom(!random)}
      />
    </span>
  );
}
