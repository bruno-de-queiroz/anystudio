import { Button, cx } from '../../components';

interface Props {
  changed: boolean;
  again: boolean;
  busy: boolean;
  error: string;
  onSave: () => void;
  onDiscard: () => void;
  onUndo?: () => void;
  className?: string;
}

export function SaveRow({ changed, again, busy, error, onSave, onDiscard, onUndo, className = 'tw:justify-end' }: Props) {
  return (
    <>
      <p className="tw:m-0 tw:text-bad tw:empty:hidden" role="alert">
        {error}
      </p>
      <div className={cx('tw:flex tw:flex-wrap tw:gap-8 tw:empty:hidden', className)}>
        {changed && (
          <>
            <Button variant="go" disabled={busy} onClick={onSave} data-a="keepS">
              {again ? 'Save and regenerate assets' : 'Save'}
            </Button>
            <Button onClick={onDiscard} data-a="dropS">
              Discard
            </Button>
          </>
        )}
        {!changed && !busy && onUndo && (
          <Button variant="bare" icon="undo" onClick={onUndo} data-a="undoS">
            Undo the last change
          </Button>
        )}
      </div>
    </>
  );
}
