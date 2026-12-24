import type { DataProps } from '../atoms';

export interface FactProps extends DataProps {
  label: string;
  value?: string;
}

/** A fact to read, where Edit would show a field. */
export function Fact({ label, value, ...rest }: FactProps) {
  return (
    <div {...rest}>
      <span className="tw:mb-3 tw:block tw:text-sm tw:text-dim">{label}</span>
      <p className="tw:m-0 tw:wrap-anywhere">{value || <span className="tw:text-dim">Not written</span>}</p>
    </div>
  );
}
