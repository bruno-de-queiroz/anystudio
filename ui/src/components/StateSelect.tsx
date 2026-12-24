import { Select } from './Select';

export interface StateChoice {
  id: string;
  n: string;
}

export interface StateSelectProps {
  /** The asset. */
  name: string;
  states: StateChoice[];
  value: string;
  onChange: (stateId: string) => void;
  /** Show the asset's name before the list, where the tile does not. */
  showName?: boolean;
  disabled?: boolean;
}

export function StateSelect({ name, states, value, onChange, showName, disabled }: StateSelectProps) {
  const list = (
    <Select
      aria-label={`State of ${name}`}
      data-state=""
      options={states.map((s) => ({ value: s.id, label: s.n }))}
      value={value}
      onChange={onChange}
      disabled={disabled}
    />
  );
  if (!showName) return list;
  return (
    <span className="row">
      <span>{name}</span>
      {list}
    </span>
  );
}
