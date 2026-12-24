/** Save and Discard while something is changed, else the way back from the last save. */
import { Button } from '../../components';

interface Props {
  changed: boolean;
  /** The change shows in the pictures. */
  again: boolean;
  busy: boolean;
  error: string;
  onSave: () => void;
  onDiscard: () => void;
  onUndo?: () => void;
}

export function SaveRow({ changed, again, busy, error, onSave, onDiscard, onUndo }: Props) {
  return (
    <>
      <p className="tw:m-0 tw:text-bad tw:empty:hidden" role="alert">
        {error}
      </p>
      <div className="tw:flex tw:flex-wrap tw:gap-8 tw:empty:hidden">
        {changed && (
          <>
            <Button variant="go" disabled={busy} onClick={onSave} data-a="keepS">
              {again ? 'Save and regenerate views' : 'Save'}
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
