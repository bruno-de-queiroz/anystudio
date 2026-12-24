import { Select, type DataProps } from '../atoms';

export interface StateChoice {
  id: string;
  n: string;
}

export interface StateSelectProps extends DataProps {
  name: string;
  states: StateChoice[];
  value: string;
  onChange: (stateId: string) => void;
  showName?: boolean;
  disabled?: boolean;
  small?: boolean;
  className?: string;
}

export function StateSelect({ name, states, value, onChange, showName, ...rest }: StateSelectProps) {
  const list = (
    <Select
      aria-label={`State of ${name}`}
      data-state=""
      options={states.map((s) => ({ value: s.id, label: s.n }))}
      value={value}
      onChange={onChange}
      {...rest}
    />
  );
  if (!showName) return list;
  return (
    <span className="tw:flex tw:items-center tw:gap-8">
      <span>{name}</span>
      {list}
    </span>
  );
}
