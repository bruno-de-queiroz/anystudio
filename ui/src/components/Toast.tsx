import type { ReactNode } from 'react';

/** The message at the bottom, with the button that takes it back. */
export function Toast({ message, action }: { message?: ReactNode; action?: { label: string; onClick: () => void } }) {
  return (
    <div id="note" role="status" hidden={!message}>
      {message ? <span>{message}</span> : null}
      {message && action ? (
        <button type="button" onClick={action.onClick}>
          {action.label}
        </button>
      ) : null}
    </div>
  );
}
