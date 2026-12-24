import { cx } from './cx';
import { Icon } from './Icon';
import { Tooltip } from './Tooltip';

export const WARNED = 'tw:outline-2 tw:-outline-offset-2 tw:outline-old';

export function Warning({ text, className }: { text: string; className?: string }) {
  return (
    <Tooltip text={text}>
      <span
        tabIndex={0}
        role="img"
        aria-label={text}
        data-warning=""
        className={cx('tw:absolute tw:top-3 tw:left-3 tw:grid tw:cursor-help tw:rounded-md tw:bg-over tw:p-7 tw:leading-0 tw:text-old', className)}
      >
        <Icon name="info" />
      </span>
    </Tooltip>
  );
}
