import { cx, IconButton, Popover, TextArea, type DataProps } from '../atoms';

export interface NoteButtonProps {
  label: string;
  value: string;
  onChange: (value: string) => void;
  inherited?: string;
  placeholder?: string;
  disabled?: boolean;
  props?: DataProps;
}

export function NoteButton({ label, value, onChange, inherited, placeholder = 'How to use it', disabled, props }: NoteButtonProps) {
  const note = value.trim() || inherited;
  return (
    <Popover
      label={label}
      side="bottom"
      align="end"
      className="tw:w-[min(280px,92vw)]"
      trigger={<IconButton icon="note" look="over" label={label} tip={note || 'How to use it'} disabled={disabled} className={cx('tw:focus-visible:outline-ink!', note && 'tw:bg-acc! tw:text-on!')} data-noted={note ? '' : undefined} {...props} />}
    >
      <TextArea
        autoFocus
        className="tw:text-sm"
        rows={3}
        aria-label={label}
        maxLength={200}
        placeholder={inherited || placeholder}
        disabled={disabled}
        value={value}
        onChange={(e) => onChange(e.target.value)}
      />
    </Popover>
  );
}
