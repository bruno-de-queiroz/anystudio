/** Height, width and weight as the forms keep them: centimetres and kilograms. */
import { NumberField } from '../../components';
import { DIMENSIONS, type AssetType, type Size } from '../../model';

export interface SizeValues {
  cm: number | '';
  w: number | '';
  kg: number | '';
}

const FIELDS = {
  cm: { label: 'Height', unit: 'cm', max: 250 },
  w: { label: 'Width', unit: 'cm', max: 1000 },
  kg: { label: 'Weight', unit: 'kg', max: 500 },
};

export const sizeForm = ({ tall, wide, kg }: Size): SizeValues => ({
  cm: tall ? Math.round(tall * 100) : '',
  w: wide ? Math.round(wide * 1000) / 10 : '',
  kg: kg || '',
});

/** Back into metres. A type without a field keeps none, and an empty field takes the value away. */
export function sizeOf(type: AssetType, v: SizeValues): Size {
  const has = (k: 'cm' | 'w' | 'kg') => !!DIMENSIONS[type]?.includes(k) && Number(v[k]) > 0;
  return {
    tall: has('cm') ? Math.min(250, Number(v.cm)) / 100 : undefined,
    wide: has('w') ? Number(v.w) / 100 : undefined,
    kg: has('kg') ? Number(v.kg) : undefined,
  };
}

interface Props {
  type: AssetType;
  value: SizeValues;
  onChange: (value: SizeValues) => void;
  /** What counts while a field is empty. */
  hints?: SizeValues;
  disabled?: boolean;
}

export function SizeFields({ type, value, onChange, hints, disabled }: Props) {
  const keys = DIMENSIONS[type];
  if (!keys) return null;
  return (
    <div className="tw:grid tw:auto-cols-fr tw:grid-flow-col tw:gap-8">
      {keys.map((k) => (
        <NumberField
          key={k}
          {...FIELDS[k]}
          min={0}
          step="any"
          disabled={disabled}
          value={value[k]}
          placeholder={String(hints?.[k] ?? '')}
          onChange={(n) => onChange({ ...value, [k]: n })}
          data-as={k}
        />
      ))}
    </div>
  );
}
