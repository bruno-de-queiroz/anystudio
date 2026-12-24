import { Select } from './Select';

export interface PictureModel {
  id: string;
  name: string;
}

export interface ModelSelectProps {
  models: PictureModel[];
  value: string;
  onChange: (id: string) => void;
  /** Models that can follow the figures; the others can't be chosen. */
  only?: string[];
}

/** With one model there is nothing to choose, so nothing shows. */
export function ModelSelect({ models, value, onChange, only }: ModelSelectProps) {
  if (models.length < 2) return null;
  return (
    <Select
      data-pm=""
      aria-label="Picture model"
      title="Picture model"
      options={models.map((m) => {
        const off = !!only && !only.includes(m.id);
        return { value: m.id, label: m.name, disabled: off, title: off ? 'It cannot follow the figures' : undefined };
      })}
      value={value}
      onChange={onChange}
    />
  );
}
