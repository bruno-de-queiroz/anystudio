import { Select, type DataProps } from '../atoms';
import { megapixels, sizeAt } from '../../model/sizes';

export interface MegapixelSelectProps extends DataProps {
  model: string;
  /** The picture's size at one megapixel. */
  size: [number, number];
  value: number;
  onChange: (mp: number) => void;
  className?: string;
}

export function MegapixelSelect({ model, size, value, onChange, ...rest }: MegapixelSelectProps) {
  const list = megapixels(model);
  return (
    <Select
      aria-label="Megapixels"
      title="More megapixels show finer detail and take longer"
      options={list.map((mp) => ({ value: String(mp), label: `${mp} MP, ${sizeAt(size, mp).join(' × ')}` }))}
      value={String(Math.min(value, list.at(-1)!))}
      onChange={(v) => onChange(Number(v))}
      {...rest}
    />
  );
}
