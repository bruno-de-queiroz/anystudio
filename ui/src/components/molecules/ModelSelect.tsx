import { Select, type DataProps } from '../atoms';
import { NO_FIGURES } from '../../model/knobs';

export interface PictureModel {
  id: string;
  name: string;
}

export interface ModelSelectProps extends DataProps {
  models: PictureModel[];
  value: string;
  onChange: (id: string) => void;
  only?: string[];
  label?: string;
  className?: string;
}

export function ModelSelect({ models, value, onChange, only, label = 'Picture model', ...rest }: ModelSelectProps) {
  if (models.length < 2) return null;
  return (
    <Select
      data-pm=""
      aria-label={label}
      title={label}
      options={models.map((m) => {
        const off = !!only && !only.includes(m.id);
        return { value: m.id, label: m.name, disabled: off, title: off ? NO_FIGURES : undefined };
      })}
      value={value}
      onChange={onChange}
      {...rest}
    />
  );
}
