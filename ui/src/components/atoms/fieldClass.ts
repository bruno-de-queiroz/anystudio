/*
 * Two utilities for the same property don't win in the order they are written, so each look is complete here, and
 * whoever changes one from outside marks the class with ! at its end.
 */

/** The box of a text field, a number and a list. */
const BOX = 'tw:rounded-md tw:border tw:border-line tw:bg-field tw:text-ink tw:caret-acc';

/** small: under a tile, beside a slider. */
export const fieldClass = (small?: boolean) => `${BOX} ${small ? 'tw:min-h-28 tw:px-8 tw:py-3 tw:text-sm' : 'tw:px-9 tw:py-7'}`;
