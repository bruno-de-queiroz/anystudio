import type { ButtonHTMLAttributes, MouseEvent, Ref } from 'react';
import type { DataProps } from './data';

/** What every button takes. ui-sdk hands onClick an element, not only a button. */
export interface PressableProps extends Omit<ButtonHTMLAttributes<HTMLButtonElement>, 'onClick'>, DataProps {
  onClick?: (event: MouseEvent<HTMLElement>) => void;
  ref?: Ref<HTMLButtonElement>;
}
