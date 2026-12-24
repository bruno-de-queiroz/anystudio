const BOX = 'tw:rounded-md tw:border tw:border-line tw:bg-field tw:text-ink tw:caret-acc';

export const fieldClass = (small?: boolean) => `${BOX} ${small ? 'tw:min-h-28 tw:px-8 tw:py-3 tw:text-sm' : 'tw:px-9 tw:py-7'}`;
