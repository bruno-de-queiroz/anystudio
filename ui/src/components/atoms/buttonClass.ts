import { cx } from './cx';

/** plain has a line, go starts work, bare has none, danger deletes, link is a word in a label row. */
export type ButtonVariant = 'plain' | 'go' | 'bare' | 'danger' | 'link' | 'icon' | 'over';

export interface ButtonLook {
  variant?: ButtonVariant;
  small?: boolean;
  /** With an icon beside the text. */
  icon?: boolean;
}

const BASE =
  'tw:cursor-pointer tw:rounded-md tw:transition-colors tw:duration-100 tw:active:brightness-[.94] tw:disabled:pointer-events-none tw:disabled:cursor-default tw:disabled:opacity-45';

const LOOKS: Record<ButtonVariant, string> = {
  plain: 'tw:border tw:border-line tw:bg-transparent tw:text-ink tw:hover:bg-field',
  go: 'tw:border tw:border-acc tw:bg-acc tw:font-semibold tw:text-on tw:hover:border-acc2 tw:hover:bg-acc2',
  bare: 'tw:border-0 tw:bg-transparent tw:text-dim tw:hover:bg-field tw:hover:text-ink',
  danger: 'tw:border tw:border-bad tw:bg-bad tw:text-bg tw:hover:bg-bad tw:hover:brightness-110',
  link: 'tw:border-0 tw:bg-transparent tw:text-xs tw:text-acc tw:hover:text-acc2 tw:hover:bg-transparent',
  icon: 'tw:border tw:border-transparent tw:bg-transparent tw:text-dim tw:leading-0 tw:hover:bg-hover tw:hover:text-ink',
  over: 'tw:border tw:border-transparent tw:bg-over tw:text-white tw:leading-0 tw:hover:bg-edge tw:aria-expanded:bg-edge',
};

/** The look of a button, also for what is one only to the eye, like the label of a file input. */
export function buttonClass({ variant = 'plain', small, icon }: ButtonLook = {}, more?: string): string {
  const padding =
    variant === 'icon' || variant === 'over' ? 'tw:p-7' : variant === 'link' ? 'tw:p-0' : small ? 'tw:px-10 tw:py-4 tw:text-sm' : variant === 'bare' ? 'tw:px-8 tw:py-4' : 'tw:px-12 tw:py-6';
  return cx(BASE, LOOKS[variant], padding, icon && 'tw:inline-flex tw:items-center tw:gap-8', more)!;
}
